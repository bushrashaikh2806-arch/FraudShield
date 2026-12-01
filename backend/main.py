from __future__ import annotations

import io
import json
import os
import threading
import time
from collections import Counter, defaultdict
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

import pandas as pd
import sklearn
from fastapi import FastAPI, File, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse

from backend.config import (
    ARTIFACTS_DIR,
    MAX_CSV_ROWS,
    MAX_CSV_UPLOAD_BYTES,
    MAX_STORED_TRANSACTIONS,
    PREDICTIONS_STORE_PATH,
    ensure_directories,
)
from backend.predict import FraudModelService, _sanitize_csv_cell
from backend.schemas import (
    BatchPredictResponse,
    HealthResponse,
    PredictRequest,
    PredictResponse,
    TransactionRecordOut,
)

APP_START_TIME = time.monotonic()
STORE_LOCK = threading.Lock()
model_service = FraudModelService()


def _load_stored_transactions() -> list[dict[str, Any]]:
    if not PREDICTIONS_STORE_PATH.exists():
        return []
    try:
        with open(PREDICTIONS_STORE_PATH, "r", encoding="utf-8") as f:
            data = json.load(f)
            return data if isinstance(data, list) else []
    except Exception:
        return []


def _save_stored_transactions(records: list[dict[str, Any]]) -> None:
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    trimmed = records[:MAX_STORED_TRANSACTIONS]
    with open(PREDICTIONS_STORE_PATH, "w", encoding="utf-8") as f:
        json.dump(trimmed, f, indent=2)


def _append_transactions(new_records: list[dict[str, Any]]) -> None:
    with STORE_LOCK:
        existing = _load_stored_transactions()
        combined = new_records + existing
        _save_stored_transactions(combined)


@asynccontextmanager
async def lifespan(_: FastAPI):
    ensure_directories()
    model_service.load()
    yield


app = FastAPI(
    title="FraudShield AI Inference API",
    version="1.0.0",
    description="Real-time & batch financial transaction fraud detection engine.",
    lifespan=lifespan,
)

# Explicit CORS allowlist + regex for local dev ports and Cloud Run preview/shared URLs
_default_origins = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:8080",
    "http://127.0.0.1:8080",
]
_extra_origins = [
    origin.strip().rstrip("/")
    for origin in (
        os.getenv("APP_URL", ""),
        *os.getenv("CORS_ORIGINS", "").split(","),
    )
    if origin.strip()
]
_allowed_origins = list(dict.fromkeys([*_default_origins, *_extra_origins]))
_origin_regex = r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$|^https://[a-z0-9-]+\.(?:[a-z0-9-]+\.)?run\.app$"

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_origin_regex=_origin_regex,
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Accept"],
)


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, _exc: Exception) -> JSONResponse:
    # Never expose internal stack traces or server file paths to clients
    return JSONResponse(
        status_code=500,
        content={"detail": "An unexpected internal processing error occurred."},
    )


def _require_model() -> None:
    if not model_service.loaded:
        model_service.load()
    if not model_service.loaded:
        raise HTTPException(
            status_code=503,
            detail="Trained fraud detection model is not ready.",
        )


def _read_uploaded_csv(upload: UploadFile, raw_bytes: bytes) -> pd.DataFrame:
    filename = (upload.filename or "").lower()
    if not filename.endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only .csv files are accepted.")
    if len(raw_bytes) == 0:
        raise HTTPException(status_code=400, detail="Uploaded CSV file is empty.")
    if len(raw_bytes) > MAX_CSV_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"CSV file exceeds maximum allowed size of {MAX_CSV_UPLOAD_BYTES // (1024 * 1024)} MB.",
        )
    try:
        df = pd.read_csv(io.BytesIO(raw_bytes))
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Unable to parse CSV file.") from exc
    if df.empty:
        raise HTTPException(status_code=400, detail="CSV file contains no rows.")
    if len(df) > MAX_CSV_ROWS:
        raise HTTPException(
            status_code=413,
            detail=f"CSV exceeds maximum supported row count of {MAX_CSV_ROWS:,}.",
        )
    return df


def _parse_iso_date(date_str: str, end_of_day: bool = False) -> datetime:
    try:
        parsed = datetime.strptime(date_str.strip(), "%Y-%m-%d").replace(tzinfo=timezone.utc)
        if end_of_day:
            return parsed + timedelta(days=1) - timedelta(microseconds=1)
        return parsed
    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail="Invalid date format. Expected YYYY-MM-DD.",
        ) from exc


def _parse_record_ts(ts_val: Any) -> Optional[datetime]:
    if not ts_val:
        return None
    try:
        dt = datetime.fromisoformat(str(ts_val).replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except Exception:
        return None


@app.get("/api/health", response_model=HealthResponse)
async def health() -> HealthResponse:
    if not model_service.loaded:
        model_service.load()
    uptime = round(time.monotonic() - APP_START_TIME, 2)
    return HealthResponse(
        status="ok" if model_service.loaded else "degraded",
        model_loaded=model_service.loaded,
        model_name=model_service.metadata.get("model_name") if model_service.loaded else None,
        model_version=model_service.metadata.get("model_version") if model_service.loaded else None,
        selected_threshold=model_service.threshold if model_service.loaded else None,
        scikit_learn_version=sklearn.__version__,
        uptime_seconds=uptime,
        checked_at=datetime.now(timezone.utc).isoformat(),
    )


@app.get("/api/model/metrics")
async def model_metrics() -> dict[str, Any]:
    _require_model()
    meta = model_service.metadata
    # Expose only clean model evaluation metrics (never internal host paths)
    return {
        "model_name": meta.get("model_name"),
        "model_version": meta.get("model_version"),
        "trained_at": meta.get("trained_at"),
        "scikit_learn_version": meta.get("scikit_learn_version"),
        "python_version": meta.get("python_version"),
        "random_state": meta.get("random_state"),
        "dataset_rows": meta.get("dataset_rows"),
        "train_split_rows": meta.get("train_split_rows"),
        "val_split_rows": meta.get("val_split_rows"),
        "features": meta.get("features", []),
        "numeric_features": meta.get("numeric_features", []),
        "categorical_features": meta.get("categorical_features", []),
        "excluded_columns": meta.get("excluded_columns", []),
        "selected_threshold": meta.get("selected_threshold"),
        "risk_thresholds": meta.get("risk_thresholds", {}),
        "validation_metrics": meta.get("validation_metrics", {}),
        "model_comparison": meta.get("model_comparison", []),
    }


@app.post("/api/predict", response_model=PredictResponse)
async def predict_single(payload: PredictRequest) -> PredictResponse:
    _require_model()
    features = payload.model_dump(exclude={"transaction_id"})
    try:
        result = model_service.predict_single(
            features=features,
            transaction_id=payload.transaction_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    record = {
        "transaction_id": result["transaction_id"],
        "amount": float(payload.amount),
        "transaction_hour": int(payload.transaction_hour),
        "transaction_type": payload.transaction_type,
        "device_type": payload.device_type or "Other",
        "new_device": payload.new_device,
        "failed_attempts": int(payload.failed_attempts),
        "location_risk": float(payload.location_risk if payload.location_risk is not None else 0.0),
        "merchant_risk": float(payload.merchant_risk if payload.merchant_risk is not None else 0.0),
        "account_age_days": int(payload.account_age_days),
        "previous_transactions": int(payload.previous_transactions),
        "average_transaction_amount": float(
            payload.average_transaction_amount
            if payload.average_transaction_amount is not None
            else 0.0
        ),
        "transactions_last_1h": int(payload.transactions_last_1h),
        "international_transaction": payload.international_transaction,
        "prediction": result["prediction"],
        "fraud_probability": result["fraud_probability"],
        "risk_level": result["risk_level"],
        "timestamp": result["analyzed_at"],
        "source": "live_api",
        "explanation": result["explanation"],
    }
    _append_transactions([record])
    return PredictResponse(**result)


@app.post("/api/predict/batch", response_model=BatchPredictResponse)
async def predict_batch(file: UploadFile = File(...)) -> BatchPredictResponse:
    _require_model()
    raw_bytes = await file.read()
    df = _read_uploaded_csv(file, raw_bytes)

    try:
        rows, _, stored_records = model_service.predict_batch_dataframe(df)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    _append_transactions(stored_records)

    total_rows = len(rows)
    fraud_count = sum(1 for r in rows if r["fraud"] == 1)
    legit_count = total_rows - fraud_count
    high_risk_count = sum(1 for r in rows if r["risk_level"] in ("High", "Critical"))
    fraud_rate = round(fraud_count / total_rows, 6) if total_rows > 0 else 0.0
    processed_at = datetime.now(timezone.utc).isoformat()

    return BatchPredictResponse(
        total_rows=total_rows,
        fraud_count=fraud_count,
        legitimate_count=legit_count,
        fraud_rate=fraud_rate,
        high_risk_count=high_risk_count,
        model_version=model_service.metadata.get("model_version", "v1.0"),
        processed_at=processed_at,
        predictions=rows,
    )


@app.post("/api/predict/batch/csv")
async def predict_batch_csv(file: UploadFile = File(...)) -> StreamingResponse:
    _require_model()
    raw_bytes = await file.read()
    df = _read_uploaded_csv(file, raw_bytes)

    try:
        _, submission_df, _ = model_service.predict_batch_dataframe(df)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    submission_df = submission_df.copy()
    submission_df["transaction_id"] = submission_df["transaction_id"].map(_sanitize_csv_cell)
    csv_buf = io.StringIO()
    submission_df.to_csv(csv_buf, index=False)
    csv_buf.seek(0)

    return StreamingResponse(
        iter([csv_buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="predictions.csv"'},
    )


@app.get("/api/transactions", response_model=list[TransactionRecordOut])
async def get_transactions(
    limit: int = Query(default=500, ge=1, le=2000),
) -> list[dict[str, Any]]:
    with STORE_LOCK:
        records = _load_stored_transactions()
    return records[:limit]


@app.delete("/api/transactions")
async def clear_transactions() -> dict[str, Any]:
    with STORE_LOCK:
        _save_stored_transactions([])
    return {"cleared": True}


@app.get("/api/analytics")
async def get_analytics(
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    days: Optional[int] = Query(default=None, ge=1, le=365),
) -> dict[str, Any]:
    start_dt: Optional[datetime] = None
    end_dt: Optional[datetime] = None

    if days is not None:
        end_dt = datetime.now(timezone.utc)
        start_dt = end_dt - timedelta(days=days)
    if start_date:
        start_dt = _parse_iso_date(start_date, end_of_day=False)
    if end_date:
        end_dt = _parse_iso_date(end_date, end_of_day=True)
    if start_dt and end_dt and start_dt > end_dt:
        raise HTTPException(
            status_code=400,
            detail="start_date cannot be later than end_date.",
        )

    with STORE_LOCK:
        all_records = _load_stored_transactions()

    if start_dt or end_dt:
        records: list[dict[str, Any]] = []
        for r in all_records:
            ts = _parse_record_ts(r.get("timestamp"))
            if ts is None:
                continue
            if start_dt and ts < start_dt:
                continue
            if end_dt and ts > end_dt:
                continue
            records.append(r)
    else:
        records = all_records

    total = len(records)
    fraud_detected = sum(1 for r in records if int(r.get("prediction", 0)) == 1)
    legitimate = total - fraud_detected
    high_risk_transactions = sum(
        1 for r in records if r.get("risk_level") in ("High", "Critical")
    )
    fraud_rate_percent = round((fraud_detected / total) * 100.0, 2) if total > 0 else 0.0

    # Risk bucket distribution
    risk_counts = Counter(r.get("risk_level", "Low") for r in records)
    risk_distribution = [
        {
            "bucket": level,
            "count": int(risk_counts.get(level, 0)),
            "percentage": round((risk_counts.get(level, 0) / total) * 100.0, 2) if total > 0 else 0.0,
        }
        for level in ("Low", "Medium", "High", "Critical")
    ]

    # Hourly trend & volume over time
    hourly_buckets: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for r in records:
        hr = int(r.get("transaction_hour", 0))
        hourly_buckets[hr].append(r)

    hourly_fraud_trend = []
    volume_over_time = []
    for hr in sorted(hourly_buckets.keys()):
        bucket = hourly_buckets[hr]
        b_total = len(bucket)
        b_fraud = sum(1 for r in bucket if int(r.get("prediction", 0)) == 1)
        b_legit = b_total - b_fraud
        avg_prob = sum(float(r.get("fraud_probability", 0.0)) for r in bucket) / b_total
        hourly_fraud_trend.append({
            "hour": f"{hr:02d}h",
            "fraud_count": b_fraud,
            "avg_risk_score": round(avg_prob, 3),
        })
        volume_over_time.append({
            "period": f"{hr:02d}:00",
            "total": b_total,
            "fraud": b_fraud,
            "legitimate": b_legit,
        })

    # By transaction_type
    tt_buckets: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for r in records:
        tt_buckets[str(r.get("transaction_type", "Unknown"))].append(r)
    by_transaction_type = []
    for t_name, bucket in sorted(tt_buckets.items()):
        t_total = len(bucket)
        t_fraud = sum(1 for r in bucket if int(r.get("prediction", 0)) == 1)
        avg_amt = sum(float(r.get("amount", 0.0)) for r in bucket) / t_total
        by_transaction_type.append({
            "type": t_name,
            "total": t_total,
            "fraud": t_fraud,
            "legitimate": t_total - t_fraud,
            "avg_amount": round(avg_amt, 2),
        })

    # By device_type
    dt_buckets: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for r in records:
        dt_buckets[str(r.get("device_type", "Other"))].append(r)
    by_device_type = []
    for d_name, bucket in sorted(dt_buckets.items()):
        d_total = len(bucket)
        d_fraud = sum(1 for r in bucket if int(r.get("prediction", 0)) == 1)
        by_device_type.append({
            "device": d_name,
            "total": d_total,
            "fraud": d_fraud,
            "rate_percent": round((d_fraud / d_total) * 100.0, 2) if d_total > 0 else 0.0,
        })

    recent_suspicious = [
        r
        for r in records
        if int(r.get("prediction", 0)) == 1 or r.get("risk_level") in ("High", "Critical")
    ][:5]

    return {
        "source": "live_api",
        "total_transactions": total,
        "fraud_detected": fraud_detected,
        "legitimate_transactions": legitimate,
        "high_risk_transactions": high_risk_transactions,
        "fraud_rate_percent": fraud_rate_percent,
        "volume_over_time": volume_over_time,
        "hourly_fraud_trend": hourly_fraud_trend,
        "risk_distribution": risk_distribution,
        "by_transaction_type": by_transaction_type,
        "by_device_type": by_device_type,
        "recent_suspicious_transactions": recent_suspicious,
        "latest_activity": records[:5],
        "applied_filters": {
            "start_date": start_date,
            "end_date": end_date,
            "days": days,
        },
    }
