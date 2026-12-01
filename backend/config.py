from __future__ import annotations

import os
from pathlib import Path
from typing import Literal

BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent

DATA_DIR = PROJECT_ROOT / "data"
TRAIN_CSV_PATH = DATA_DIR / "train.csv"
TEST_CSV_PATH = DATA_DIR / "test.csv"
SAMPLE_SUBMISSION_PATH = DATA_DIR / "sample_submission.csv"

ARTIFACTS_DIR = BASE_DIR / "artifacts"
MODELS_DIR = BASE_DIR / "models"
MODEL_PATH = MODELS_DIR / "fraud_model.joblib"
METADATA_PATH = MODELS_DIR / "model_metadata.json"
PREDICTIONS_STORE_PATH = ARTIFACTS_DIR / "analyzed_transactions.json"

PREDICTIONS_DIR = PROJECT_ROOT / "predictions"
PREDICTIONS_CSV_PATH = PREDICTIONS_DIR / "predictions.csv"
ROOT_PREDICTIONS_CSV_PATH = PROJECT_ROOT / "predictions.csv"

RANDOM_STATE = 42
TARGET_COLUMN = "fraud"
ID_COLUMN = "transaction_id"

NUMERIC_FEATURES = [
    "amount",
    "transaction_hour",
    "new_device",
    "failed_attempts",
    "location_risk",
    "merchant_risk",
    "account_age_days",
    "previous_transactions",
    "average_transaction_amount",
    "transactions_last_1h",
    "international_transaction",
]

ENGINEERED_NUMERIC_FEATURES = [
    "log_amount",
    "amount_to_avg_ratio",
    "combined_risk",
    "risk_product",
    "is_night_hour",
]

MODEL_NUMERIC_FEATURES = NUMERIC_FEATURES + ENGINEERED_NUMERIC_FEATURES

CATEGORICAL_FEATURES = [
    "transaction_type",
    "device_type",
]

FEATURE_COLUMNS = [
    "amount",
    "transaction_hour",
    "transaction_type",
    "device_type",
    "new_device",
    "failed_attempts",
    "location_risk",
    "merchant_risk",
    "account_age_days",
    "previous_transactions",
    "average_transaction_amount",
    "transactions_last_1h",
    "international_transaction",
]


def add_domain_features(df):
    """Compute leak-free, row-wise transaction domain features from the 13 raw columns."""
    import numpy as np
    import pandas as pd

    out = df.copy()
    for col in NUMERIC_FEATURES:
        out[col] = pd.to_numeric(out[col], errors="coerce")

    amount = out["amount"].clip(lower=0.0)
    avg_amt = out["average_transaction_amount"]
    loc_risk = out["location_risk"]
    merch_risk = out["merchant_risk"]
    hour = out["transaction_hour"]

    out["log_amount"] = np.log1p(amount)
    out["amount_to_avg_ratio"] = amount / (avg_amt + 1.0)
    out["combined_risk"] = loc_risk + merch_risk
    out["risk_product"] = (loc_risk * merch_risk) / 100.0
    out["is_night_hour"] = ((hour <= 5) | (hour >= 22)).astype(float)
    return out

VALID_TRANSACTION_TYPES = ("UPI", "Card", "NetBanking", "Wallet")
VALID_DEVICE_TYPES = ("Android", "iOS", "Windows", "Mac", "Other")

# Configurable visual risk classification thresholds (separate from binary F1 threshold)
RISK_THRESHOLDS = {
    "low_max": float(os.getenv("RISK_LOW_MAX", "0.25")),
    "medium_max": float(os.getenv("RISK_MEDIUM_MAX", "0.50")),
    "high_max": float(os.getenv("RISK_HIGH_MAX", "0.80")),
}

RiskLevel = Literal["Low", "Medium", "High", "Critical"]

MAX_CSV_UPLOAD_BYTES = int(os.getenv("MAX_CSV_UPLOAD_BYTES", str(15 * 1024 * 1024)))
MAX_CSV_ROWS = int(os.getenv("MAX_CSV_ROWS", "100000"))
MAX_STORED_TRANSACTIONS = 2000


def classify_risk_level(probability: float) -> RiskLevel:
    """Map fraud probability [0, 1] to configurable UI risk tier."""
    p = max(0.0, min(1.0, float(probability)))
    if p < RISK_THRESHOLDS["low_max"]:
        return "Low"
    if p < RISK_THRESHOLDS["medium_max"]:
        return "Medium"
    if p < RISK_THRESHOLDS["high_max"]:
        return "High"
    return "Critical"


def ensure_directories() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    PREDICTIONS_DIR.mkdir(parents=True, exist_ok=True)
