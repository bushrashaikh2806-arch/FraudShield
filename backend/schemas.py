from __future__ import annotations

import re
from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator

from backend.config import RiskLevel, VALID_DEVICE_TYPES, VALID_TRANSACTION_TYPES

SAFE_ID_PATTERN = re.compile(r"^[A-Za-z0-9_.\-]{1,64}$")


class PredictRequest(BaseModel):
    transaction_id: Optional[str] = Field(default=None, max_length=64)
    amount: float = Field(ge=0.0, le=10_000_000.0)
    transaction_hour: int = Field(ge=0, le=23)
    transaction_type: str = Field(min_length=1, max_length=64)
    device_type: Optional[str] = Field(default=None, max_length=64)
    new_device: Literal[0, 1]
    failed_attempts: int = Field(ge=0, le=50)
    location_risk: Optional[float] = Field(default=None, ge=0.0, le=100.0)
    merchant_risk: Optional[float] = Field(default=None, ge=0.0, le=100.0)
    account_age_days: int = Field(ge=0, le=50_000)
    previous_transactions: int = Field(ge=0, le=1_000_000)
    average_transaction_amount: Optional[float] = Field(default=None, ge=0.0, le=10_000_000.0)
    transactions_last_1h: int = Field(ge=0, le=10_000)
    international_transaction: Literal[0, 1]

    @field_validator("transaction_id")
    @classmethod
    def validate_transaction_id(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        stripped = v.strip()
        if not stripped:
            return None
        if not SAFE_ID_PATTERN.match(stripped):
            raise ValueError(
                "transaction_id may only contain alphanumeric characters, '_', '.', or '-'."
            )
        return stripped

    @field_validator("transaction_type")
    @classmethod
    def validate_transaction_type(cls, v: str) -> str:
        stripped = v.strip()
        if stripped not in VALID_TRANSACTION_TYPES:
            raise ValueError(
                f"transaction_type must be one of: {', '.join(VALID_TRANSACTION_TYPES)}"
            )
        return stripped

    @field_validator("device_type")
    @classmethod
    def validate_device_type(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        stripped = v.strip()
        if not stripped:
            return None
        if stripped not in VALID_DEVICE_TYPES:
            raise ValueError(
                f"device_type must be one of: {', '.join(VALID_DEVICE_TYPES)} (or null)"
            )
        return stripped


class ContributingFactor(BaseModel):
    feature: str
    label: str
    display_value: str
    contribution: float
    impact: Literal["increases_risk", "decreases_risk"]
    plain_reason: str


class ExplainabilityResult(BaseModel):
    method: str
    base_value: float
    summary: str
    disclaimer: str
    top_factors: list[ContributingFactor]


class PredictResponse(BaseModel):
    transaction_id: str
    prediction: Literal[0, 1]
    fraud_probability: float
    risk_level: RiskLevel
    model_version: str
    inference_time_ms: float
    analyzed_at: str
    explanation: ExplainabilityResult


class BatchPredictionRow(BaseModel):
    transaction_id: str
    amount: Optional[float] = None
    transaction_type: Optional[str] = None
    device_type: Optional[str] = None
    location_risk: Optional[float] = None
    merchant_risk: Optional[float] = None
    fraud: Literal[0, 1]
    fraud_probability: float
    risk_level: RiskLevel


class BatchPredictResponse(BaseModel):
    total_rows: int
    fraud_count: int
    legitimate_count: int
    fraud_rate: float
    high_risk_count: int
    model_version: str
    processed_at: str
    predictions: list[BatchPredictionRow]


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    model_loaded: bool
    model_name: Optional[str] = None
    model_version: Optional[str] = None
    selected_threshold: Optional[float] = None
    scikit_learn_version: Optional[str] = None
    uptime_seconds: float
    checked_at: str


class TransactionRecordOut(BaseModel):
    transaction_id: str
    amount: float
    transaction_hour: int
    transaction_type: str
    device_type: str
    new_device: Literal[0, 1]
    failed_attempts: int
    location_risk: float
    merchant_risk: float
    account_age_days: int
    previous_transactions: int
    average_transaction_amount: float
    transactions_last_1h: int
    international_transaction: Literal[0, 1]
    prediction: Literal[0, 1]
    fraud_probability: float
    risk_level: RiskLevel
    timestamp: str
    source: Literal["live_api"] = "live_api"
    explanation: Optional[ExplainabilityResult] = None
