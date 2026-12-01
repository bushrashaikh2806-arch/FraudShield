from __future__ import annotations

import argparse
import csv
import json
import math
import time
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd

from backend.config import (
    FEATURE_COLUMNS,
    ID_COLUMN,
    METADATA_PATH,
    MODEL_PATH,
    PREDICTIONS_CSV_PATH,
    ROOT_PREDICTIONS_CSV_PATH,
    TARGET_COLUMN,
    TEST_CSV_PATH,
    add_domain_features,
    classify_risk_level,
    ensure_directories,
)

EXPLAINABILITY_DISCLAIMER = (
    "Feature contributions measure how each input shifted the model's statistical risk score "
    "for this transaction. They indicate statistical risk signals, not definitive proof of fraud."
)

FEATURE_LABELS = {
    "amount": "Transaction Amount",
    "amount_to_avg_ratio": "Amount vs. Account Average",
    "transaction_hour": "Transaction Hour",
    "transaction_type": "Payment Channel",
    "device_type": "Device Platform",
    "new_device": "New / Unrecognized Device",
    "failed_attempts": "Prior Failed Attempts",
    "location_risk": "Location Risk Score",
    "merchant_risk": "Merchant Risk Score",
    "combined_risk": "Combined Location & Merchant Risk",
    "risk_product": "Location × Merchant Risk Interaction",
    "account_age_days": "Account Age",
    "previous_transactions": "Historical Transaction Count",
    "average_transaction_amount": "Account Average Amount",
    "transactions_last_1h": "1-Hour Velocity",
    "international_transaction": "Cross-Border Flag",
}


def _sanitize_csv_cell(value: Any) -> str:
    """Prevent CSV formula injection on string IDs when exporting CSV."""
    s = str(value)
    if s and s[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{s}"
    return s


def _safe_float(val: Any, default: float = 0.0) -> float:
    try:
        f = float(val)
        return f if math.isfinite(f) else default
    except Exception:
        return default


def _safe_int(val: Any, default: int = 0) -> int:
    try:
        f = float(val)
        return int(round(f)) if math.isfinite(f) else default
    except Exception:
        return default


def _format_feature_value(group_key: str, raw: dict[str, Any], df_fe: pd.DataFrame) -> str:
    if group_key == "amount":
        return f"${_safe_float(raw.get('amount')):,.2f}"
    if group_key == "average_transaction_amount":
        v = raw.get("average_transaction_amount")
        return "Missing (imputed)" if v is None or pd.isna(v) else f"${_safe_float(v):,.2f}"
    if group_key == "amount_to_avg_ratio":
        ratio = df_fe.iloc[0]["amount_to_avg_ratio"]
        return "N/A (imputed)" if pd.isna(ratio) else f"{float(ratio):.2f}x avg"
    if group_key == "transaction_hour":
        return f"{_safe_int(raw.get('transaction_hour')):02d}:00 UTC"
    if group_key == "new_device":
        return "1 (New device)" if _safe_int(raw.get("new_device")) == 1 else "0 (Known device)"
    if group_key == "international_transaction":
        return "1 (International)" if _safe_int(raw.get("international_transaction")) == 1 else "0 (Domestic)"
    if group_key == "failed_attempts":
        return f"{_safe_int(raw.get('failed_attempts'))} attempt(s)"
    if group_key == "location_risk":
        v = raw.get("location_risk")
        return "Missing (imputed)" if v is None or pd.isna(v) else f"{_safe_float(v):.1f} / 100"
    if group_key == "merchant_risk":
        v = raw.get("merchant_risk")
        return "Missing (imputed)" if v is None or pd.isna(v) else f"{_safe_float(v):.1f} / 100"
    if group_key == "combined_risk":
        v = df_fe.iloc[0]["combined_risk"]
        return "Missing (imputed)" if pd.isna(v) else f"{float(v):.1f} / 200"
    if group_key == "risk_product":
        v = df_fe.iloc[0]["risk_product"]
        return "Missing (imputed)" if pd.isna(v) else f"{float(v):.1f}"
    if group_key == "account_age_days":
        return f"{_safe_int(raw.get('account_age_days')):,} days"
    if group_key == "previous_transactions":
        return f"{_safe_int(raw.get('previous_transactions')):,} txns"
    if group_key == "transactions_last_1h":
        return f"{_safe_int(raw.get('transactions_last_1h'))} in 1h"
    if group_key == "transaction_type":
        return str(raw.get("transaction_type") or "Unknown")
    if group_key == "device_type":
        v = raw.get("device_type")
        return str(v) if v else "Missing (imputed)"
    return str(raw.get(group_key, "N/A"))


def _build_plain_reason(
    group_key: str,
    display_value: str,
    contribution: float,
) -> str:
    direction = "increased" if contribution >= 0 else "reduced"
    sign = "+" if contribution >= 0 else ""

    if group_key == "new_device":
        if display_value.startswith("1"):
            return f"Unrecognized/new device flag ({display_value}) {direction} risk ({sign}{contribution:.3f})."
        return f"Known/recognized device ({display_value}) {direction} risk ({sign}{contribution:.3f})."
    if group_key == "international_transaction":
        if display_value.startswith("1"):
            return f"Cross-border transaction ({display_value}) {direction} risk ({sign}{contribution:.3f})."
        return f"Domestic transaction ({display_value}) {direction} risk ({sign}{contribution:.3f})."
    if group_key == "amount_to_avg_ratio":
        return f"Transaction size relative to account average ({display_value}) {direction} risk ({sign}{contribution:.3f})."
    if group_key == "failed_attempts":
        return f"Recent failed authentication count ({display_value}) {direction} risk ({sign}{contribution:.3f})."
    if group_key in ("location_risk", "merchant_risk", "combined_risk", "risk_product"):
        return f"{FEATURE_LABELS.get(group_key, group_key)} ({display_value}) {direction} risk ({sign}{contribution:.3f})."
    if group_key == "account_age_days":
        return f"Account tenure ({display_value}) {direction} risk ({sign}{contribution:.3f})."
    if group_key == "transactions_last_1h":
        return f"Short-term activity velocity ({display_value}) {direction} risk ({sign}{contribution:.3f})."

    label = FEATURE_LABELS.get(group_key, group_key)
    return f"{label} ({display_value}) {direction} predicted risk ({sign}{contribution:.3f})."


class FraudModelService:
    def __init__(
        self,
        model_path: Path = MODEL_PATH,
        metadata_path: Path = METADATA_PATH,
    ) -> None:
        self.model_path = model_path
        self.metadata_path = metadata_path
        self.pipeline = None
        self.metadata: dict[str, Any] = {}
        self.threshold: float = 0.50
        self.loaded: bool = False
        self.load()

    def load(self) -> bool:
        if not self.model_path.exists():
            self.loaded = False
            return False

        self.pipeline = joblib.load(self.model_path)
        if self.metadata_path.exists():
            with open(self.metadata_path, "r", encoding="utf-8") as f:
                self.metadata = json.load(f)
            self.threshold = float(self.metadata.get("selected_threshold", 0.50))
        else:
            self.metadata = {"model_name": "sklearn_pipeline", "model_version": "v1.0"}
            self.threshold = 0.50
        self.loaded = True
        return True

    def _prepare_dataframe(self, df: pd.DataFrame) -> pd.DataFrame:
        missing_cols = [c for c in FEATURE_COLUMNS if c not in df.columns]
        if missing_cols:
            raise ValueError(f"Missing required feature column(s): {', '.join(missing_cols)}")

        # Strictly select only the 13 input features (never target or transaction_id)
        X = df[FEATURE_COLUMNS].copy()
        for col in ("transaction_type", "device_type"):
            X[col] = X[col].replace({"": np.nan, "None": np.nan, "null": np.nan})
        return add_domain_features(X)

    def _compute_single_explanation(
        self, df_fe: pd.DataFrame, raw_features: dict[str, Any], prob: float, prediction: int
    ) -> dict[str, Any]:
        preprocessor = self.pipeline.named_steps["preprocessor"]
        classifier = self.pipeline.named_steps["classifier"]
        X_trans = preprocessor.transform(df_fe)
        feature_names = preprocessor.get_feature_names_out()

        method = "Model Feature Attribution"
        base_value = 0.0
        raw_contribs: np.ndarray

        if hasattr(classifier, "booster_"):
            # Exact TreeSHAP values via LightGBM native pred_contrib
            shap_matrix = classifier.booster_.predict(X_trans, pred_contrib=True)
            raw_contribs = np.asarray(shap_matrix[0][:-1], dtype=float)
            base_value = float(shap_matrix[0][-1])
            method = "LightGBM TreeSHAP (Exact Shapley Values)"
        elif hasattr(classifier, "coef_"):
            # Exact linear log-odds contributions
            coefs = np.asarray(classifier.coef_[0], dtype=float)
            raw_contribs = coefs * np.asarray(X_trans[0], dtype=float)
            base_value = float(classifier.intercept_[0])
            method = "Linear Log-Odds Contributions"
        else:
            # Generic perturbation attribution fallback
            base_prob = float(classifier.predict_proba(X_trans)[0, 1])
            raw_contribs = np.zeros(len(feature_names), dtype=float)
            for idx in range(len(feature_names)):
                perturbed = X_trans.copy()
                perturbed[0, idx] = 0.0
                new_prob = float(classifier.predict_proba(perturbed)[0, 1])
                raw_contribs[idx] = base_prob - new_prob
            base_value = base_prob
            method = "Feature Perturbation Attribution"

        # Aggregate transformed feature contributions back to interpretable concepts
        grouped: dict[str, float] = defaultdict(float)
        for name, val in zip(feature_names, raw_contribs):
            clean = str(name)
            if clean.startswith("num__"):
                key = clean[len("num__"):]
                if key == "log_amount":
                    key = "amount"
                elif key == "is_night_hour":
                    key = "transaction_hour"
                grouped[key] += float(val)
            elif clean.startswith("cat__transaction_type_"):
                grouped["transaction_type"] += float(val)
            elif clean.startswith("cat__device_type_"):
                grouped["device_type"] += float(val)
            else:
                grouped[clean] += float(val)

        ranked = sorted(grouped.items(), key=lambda kv: abs(kv[1]), reverse=True)[:6]
        top_factors: list[dict[str, Any]] = []
        for feat_key, contrib in ranked:
            display_val = _format_feature_value(feat_key, raw_features, df_fe)
            rounded_c = round(float(contrib), 4)
            impact = "increases_risk" if contrib >= 0 else "decreases_risk"
            top_factors.append({
                "feature": feat_key,
                "label": FEATURE_LABELS.get(feat_key, feat_key),
                "display_value": display_val,
                "contribution": rounded_c,
                "impact": impact,
                "plain_reason": _build_plain_reason(feat_key, display_val, rounded_c),
            })

        risk_up = [f["label"] for f in top_factors if f["impact"] == "increases_risk"][:2]
        risk_down = [f["label"] for f in top_factors if f["impact"] == "decreases_risk"][:2]

        pct = prob * 100.0
        if prediction == 1:
            drivers = ", ".join(risk_up) if risk_up else top_factors[0]["label"]
            summary = (
                f"Flagged as Fraud (1) with a {pct:.1f}% risk probability (above the "
                f"{self.threshold * 100:.1f}% decision threshold). Primary risk-increasing drivers: {drivers}."
            )
            if risk_down:
                summary += f" Partially offset by lower-risk signals from {', '.join(risk_down)}."
        else:
            protectors = ", ".join(risk_down) if risk_down else top_factors[0]["label"]
            summary = (
                f"Cleared as Legitimate (0) with a {pct:.1f}% risk probability (below the "
                f"{self.threshold * 100:.1f}% decision threshold). Strongest risk-reducing factors: {protectors}."
            )
            if risk_up:
                summary += f" Moderate upward pressure came from {', '.join(risk_up)}."

        return {
            "method": method,
            "base_value": round(base_value, 4),
            "summary": summary,
            "disclaimer": EXPLAINABILITY_DISCLAIMER,
            "top_factors": top_factors,
        }

    def predict_single(
        self, features: dict[str, Any], transaction_id: str | None = None
    ) -> dict[str, Any]:
        if not self.loaded or self.pipeline is None:
            raise RuntimeError("Trained fraud detection model is not loaded.")

        started = time.perf_counter()
        row = {col: features.get(col) for col in FEATURE_COLUMNS}
        df_fe = self._prepare_dataframe(pd.DataFrame([row]))
        prob = float(self.pipeline.predict_proba(df_fe)[0, 1])
        pred = 1 if prob >= self.threshold else 0
        explanation = self._compute_single_explanation(df_fe, row, prob, pred)
        elapsed_ms = round((time.perf_counter() - started) * 1000.0, 2)

        tx_id = (transaction_id or "").strip() or f"LIVE-{int(time.time() * 1000)}"
        return {
            "transaction_id": tx_id,
            "prediction": pred,
            "fraud_probability": round(prob, 6),
            "risk_level": classify_risk_level(prob),
            "model_version": self.metadata.get("model_version", "v1.0"),
            "inference_time_ms": elapsed_ms,
            "analyzed_at": datetime.now(timezone.utc).isoformat(),
            "explanation": explanation,
        }

    def predict_batch_dataframe(
        self, df: pd.DataFrame
    ) -> tuple[list[dict[str, Any]], pd.DataFrame, list[dict[str, Any]]]:
        if not self.loaded or self.pipeline is None:
            raise RuntimeError("Trained fraud detection model is not loaded.")

        if ID_COLUMN not in df.columns:
            raise ValueError(f"Missing required identifier column: {ID_COLUMN}")
        if df.empty:
            raise ValueError("Uploaded CSV contains no transaction rows.")

        # Preserve exact row order and original transaction_id strings
        tx_ids = df[ID_COLUMN].astype(str).tolist()
        X_fe = self._prepare_dataframe(df)
        probs = self.pipeline.predict_proba(X_fe)[:, 1]
        preds = (probs >= self.threshold).astype(int)
        now_iso = datetime.now(timezone.utc).isoformat()

        preview_rows: list[dict[str, Any]] = []
        stored_records: list[dict[str, Any]] = []

        for idx in range(len(df)):
            prob = float(probs[idx])
            pred = int(preds[idx])
            risk_level = classify_risk_level(prob)
            row_series = X_fe.iloc[idx]

            raw_amount = row_series["amount"]
            raw_loc = row_series["location_risk"]
            raw_merch = row_series["merchant_risk"]
            raw_avg = row_series["average_transaction_amount"]
            raw_tt = row_series["transaction_type"]
            raw_dt = row_series["device_type"]

            clean_amount = None if pd.isna(raw_amount) or not math.isfinite(float(raw_amount)) else round(float(raw_amount), 2)
            clean_loc = None if pd.isna(raw_loc) else round(float(raw_loc), 2)
            clean_merch = None if pd.isna(raw_merch) else round(float(raw_merch), 2)
            clean_tt = "Unknown" if pd.isna(raw_tt) else str(raw_tt)
            clean_dt = "Other" if pd.isna(raw_dt) else str(raw_dt)

            preview_rows.append({
                "transaction_id": tx_ids[idx],
                "amount": clean_amount,
                "transaction_type": None if pd.isna(raw_tt) else str(raw_tt),
                "device_type": None if pd.isna(raw_dt) else str(raw_dt),
                "location_risk": clean_loc,
                "merchant_risk": clean_merch,
                "fraud": pred,
                "fraud_probability": round(prob, 6),
                "risk_level": risk_level,
            })

            stored_records.append({
                "transaction_id": tx_ids[idx],
                "amount": clean_amount if clean_amount is not None else 0.0,
                "transaction_hour": _safe_int(row_series["transaction_hour"], 0),
                "transaction_type": clean_tt,
                "device_type": clean_dt,
                "new_device": 1 if _safe_int(row_series["new_device"], 0) == 1 else 0,
                "failed_attempts": _safe_int(row_series["failed_attempts"], 0),
                "location_risk": clean_loc if clean_loc is not None else 0.0,
                "merchant_risk": clean_merch if clean_merch is not None else 0.0,
                "account_age_days": _safe_int(row_series["account_age_days"], 0),
                "previous_transactions": _safe_int(row_series["previous_transactions"], 0),
                "average_transaction_amount": 0.0 if pd.isna(raw_avg) else round(float(raw_avg), 2),
                "transactions_last_1h": _safe_int(row_series["transactions_last_1h"], 0),
                "international_transaction": 1 if _safe_int(row_series["international_transaction"], 0) == 1 else 0,
                "prediction": pred,
                "fraud_probability": round(prob, 6),
                "risk_level": risk_level,
                "timestamp": now_iso,
                "source": "live_api",
            })

        submission_df = pd.DataFrame({
            "transaction_id": tx_ids,
            "fraud": preds.astype(int),
        })
        return preview_rows, submission_df, stored_records


def generate_predictions_file(
    input_path: Path = TEST_CSV_PATH,
    output_path: Path = PREDICTIONS_CSV_PATH,
    mirror_root_path: Path | None = ROOT_PREDICTIONS_CSV_PATH,
) -> Path:
    ensure_directories()

    if not input_path.exists():
        raise FileNotFoundError(
            f"Test dataset not found at {input_path}. "
            f"Please place test.csv in {input_path.parent} before generating predictions.csv."
        )

    service = FraudModelService()
    if not service.loaded:
        raise RuntimeError("Model artifact not found. Run `python -m backend.train` first.")

    df = pd.read_csv(input_path)
    if TARGET_COLUMN in df.columns:
        df = df.drop(columns=[TARGET_COLUMN])

    _, submission_df, _ = service.predict_batch_dataframe(df)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    submission_df.to_csv(output_path, index=False, quoting=csv.QUOTE_MINIMAL)

    if mirror_root_path is not None:
        submission_df.to_csv(mirror_root_path, index=False, quoting=csv.QUOTE_MINIMAL)

    return output_path


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Generate predictions.csv (transaction_id,fraud) from test.csv."
    )
    parser.add_argument(
        "--input",
        type=Path,
        default=TEST_CSV_PATH,
        help="Path to test.csv (default: data/test.csv)",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=PREDICTIONS_CSV_PATH,
        help="Output CSV path (default: predictions/predictions.csv)",
    )
    args = parser.parse_args()

    out = generate_predictions_file(input_path=args.input, output_path=args.output)
    df_out = pd.read_csv(out)
    fraud_count = int((df_out["fraud"] == 1).sum())
    print(f"Saved {len(df_out)} predictions to {out} (and {ROOT_PREDICTIONS_CSV_PATH})")
    print(f"Predicted fraud (1): {fraud_count} | Legitimate (0): {len(df_out) - fraud_count}")


if __name__ == "__main__":
    main()
