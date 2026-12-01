from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import joblib
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import sklearn
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import (
    ExtraTreesClassifier,
    HistGradientBoostingClassifier,
    RandomForestClassifier,
)
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    average_precision_score,
    confusion_matrix,
    f1_score,
    precision_recall_curve,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)
from sklearn.model_selection import StratifiedKFold, cross_val_predict, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from backend.config import (
    ARTIFACTS_DIR,
    CATEGORICAL_FEATURES,
    FEATURE_COLUMNS,
    METADATA_PATH,
    MODEL_NUMERIC_FEATURES,
    MODEL_PATH,
    NUMERIC_FEATURES,
    RANDOM_STATE,
    RISK_THRESHOLDS,
    TARGET_COLUMN,
    TRAIN_CSV_PATH,
    add_domain_features,
    ensure_directories,
)


def build_preprocessor() -> ColumnTransformer:
    numeric_transformer = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
        ]
    )
    categorical_transformer = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="constant", fill_value="MISSING")),
            ("onehot", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
        ]
    )
    return ColumnTransformer(
        transformers=[
            ("num", numeric_transformer, MODEL_NUMERIC_FEATURES),
            ("cat", categorical_transformer, CATEGORICAL_FEATURES),
        ],
        remainder="drop",
    )


def get_candidate_models(scale_pos_weight: float) -> dict[str, object]:
    models: dict[str, object] = {
        "LogisticRegression": LogisticRegression(
            class_weight="balanced",
            max_iter=1500,
            C=0.1,
            random_state=RANDOM_STATE,
        ),
        "RandomForest": RandomForestClassifier(
            n_estimators=350,
            max_depth=6,
            min_samples_leaf=10,
            class_weight="balanced_subsample",
            random_state=RANDOM_STATE,
            n_jobs=-1,
        ),
        "ExtraTrees": ExtraTreesClassifier(
            n_estimators=350,
            max_depth=8,
            min_samples_leaf=10,
            class_weight="balanced_subsample",
            random_state=RANDOM_STATE,
            n_jobs=-1,
        ),
        "HistGradientBoosting": HistGradientBoostingClassifier(
            max_iter=150,
            max_depth=2,
            learning_rate=0.05,
            min_samples_leaf=50,
            l2_regularization=5.0,
            class_weight="balanced",
            random_state=RANDOM_STATE,
        ),
    }

    # Optional boosting libraries — never assumed to be installed
    try:
        from xgboost import XGBClassifier  # type: ignore

        models["XGBoost"] = XGBClassifier(
            n_estimators=150,
            learning_rate=0.05,
            max_depth=2,
            min_child_weight=20,
            subsample=0.85,
            colsample_bytree=0.85,
            reg_lambda=5.0,
            scale_pos_weight=scale_pos_weight,
            eval_metric="logloss",
            random_state=RANDOM_STATE,
            n_jobs=-1,
        )
    except Exception:
        pass

    try:
        from lightgbm import LGBMClassifier  # type: ignore

        models["LightGBM"] = LGBMClassifier(
            n_estimators=150,
            learning_rate=0.05,
            max_depth=2,
            num_leaves=4,
            min_child_samples=40,
            subsample=0.85,
            colsample_bytree=0.85,
            reg_lambda=5.0,
            class_weight="balanced",
            random_state=RANDOM_STATE,
            n_jobs=-1,
            verbose=-1,
        )
    except Exception:
        pass

    try:
        from catboost import CatBoostClassifier  # type: ignore

        models["CatBoost"] = CatBoostClassifier(
            iterations=250,
            learning_rate=0.04,
            depth=4,
            l2_leaf_reg=5.0,
            auto_class_weights="Balanced",
            random_seed=RANDOM_STATE,
            verbose=0,
        )
    except Exception:
        pass

    return models


def find_best_threshold_f1(y_true: np.ndarray, y_prob: np.ndarray) -> tuple[float, float]:
    """Tune classification threshold on probabilities to maximize F1."""
    thresholds = np.linspace(0.05, 0.95, 181)
    best_thr = 0.50
    best_f1 = -1.0
    for thr in thresholds:
        preds = (y_prob >= thr).astype(int)
        score = float(f1_score(y_true, preds, zero_division=0))
        if score > best_f1 + 1e-12:
            best_f1 = score
            best_thr = float(thr)
    return round(best_thr, 4), round(best_f1, 4)


def compute_metrics_at_threshold(
    y_true: np.ndarray, y_prob: np.ndarray, threshold: float
) -> dict:
    preds = (y_prob >= threshold).astype(int)
    cm = confusion_matrix(y_true, preds, labels=[0, 1])
    tn, fp, fn, tp = (int(cm[0, 0]), int(cm[0, 1]), int(cm[1, 0]), int(cm[1, 1]))
    return {
        "threshold": round(float(threshold), 4),
        "f1": round(float(f1_score(y_true, preds, zero_division=0)), 4),
        "precision": round(float(precision_score(y_true, preds, zero_division=0)), 4),
        "recall": round(float(recall_score(y_true, preds, zero_division=0)), 4),
        "confusion_matrix": [[tn, fp], [fn, tp]],
        "tn": tn,
        "fp": fp,
        "fn": fn,
        "tp": tp,
    }


def train_and_evaluate(train_path: Path = TRAIN_CSV_PATH) -> dict:
    ensure_directories()

    if not train_path.exists():
        raise FileNotFoundError(
            f"Training dataset not found at {train_path}. Place train.csv in the data/ directory."
        )

    df = pd.read_csv(train_path)
    # Explicitly exclude transaction_id and target from features (zero target leakage)
    X = add_domain_features(df[FEATURE_COLUMNS])
    y = df[TARGET_COLUMN].astype(int).to_numpy()

    X_train, X_val, y_train, y_val = train_test_split(
        X, y, test_size=0.20, stratify=y, random_state=RANDOM_STATE
    )

    neg_count = int((y_train == 0).sum())
    pos_count = int((y_train == 1).sum())
    scale_pos_weight = float(neg_count / max(1, pos_count))

    candidates = get_candidate_models(scale_pos_weight=scale_pos_weight)
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE)

    results: list[dict] = []
    val_probs_by_model: dict[str, np.ndarray] = {}
    fitted_val_pipelines: dict[str, Pipeline] = {}

    for name, estimator in candidates.items():
        pipe = Pipeline(
            steps=[
                ("preprocessor", build_preprocessor()),
                ("classifier", estimator),
            ]
        )

        # Out-of-fold CV on X_train ONLY for leak-free threshold selection
        oof_probs = cross_val_predict(
            pipe, X_train, y_train, cv=cv, method="predict_proba", n_jobs=1
        )[:, 1]
        cv_tuned_threshold, cv_best_f1 = find_best_threshold_f1(y_train, oof_probs)
        cv_roc_auc = float(roc_auc_score(y_train, oof_probs))
        cv_pr_auc = float(average_precision_score(y_train, oof_probs))

        # Fit on full X_train, evaluate on untouched X_val
        pipe.fit(X_train, y_train)
        val_probs = pipe.predict_proba(X_val)[:, 1]
        val_probs_by_model[name] = val_probs
        fitted_val_pipelines[name] = pipe

        val_roc_auc = float(roc_auc_score(y_val, val_probs))
        val_pr_auc = float(average_precision_score(y_val, val_probs))

        metrics_default = compute_metrics_at_threshold(y_val, val_probs, 0.50)
        metrics_cv_tuned = compute_metrics_at_threshold(
            y_val, val_probs, cv_tuned_threshold
        )

        # Also record best oracle threshold on val for comparison diagnostics only
        val_opt_thr, val_opt_f1 = find_best_threshold_f1(y_val, val_probs)

        row = {
            "model_name": name,
            "cv_roc_auc": round(cv_roc_auc, 4),
            "cv_pr_auc": round(cv_pr_auc, 4),
            "cv_tuned_threshold": cv_tuned_threshold,
            "cv_oof_f1": cv_best_f1,
            "val_roc_auc": round(val_roc_auc, 4),
            "val_pr_auc": round(val_pr_auc, 4),
            "val_f1_at_0_5": metrics_default["f1"],
            "val_precision_at_0_5": metrics_default["precision"],
            "val_recall_at_0_5": metrics_default["recall"],
            "selected_threshold": cv_tuned_threshold,
            "val_f1": metrics_cv_tuned["f1"],
            "val_precision": metrics_cv_tuned["precision"],
            "val_recall": metrics_cv_tuned["recall"],
            "val_confusion_matrix": metrics_cv_tuned["confusion_matrix"],
            "val_tn": metrics_cv_tuned["tn"],
            "val_fp": metrics_cv_tuned["fp"],
            "val_fn": metrics_cv_tuned["fn"],
            "val_tp": metrics_cv_tuned["tp"],
            "val_oracle_threshold": val_opt_thr,
            "val_oracle_f1": val_opt_f1,
        }
        results.append(row)
        print(
            f"[{name}] Val F1={row['val_f1']:.4f} (thr={row['selected_threshold']:.3f}) | "
            f"Val F1@0.5={row['val_f1_at_0_5']:.4f} | "
            f"P={row['val_precision']:.4f} R={row['val_recall']:.4f} | "
            f"ROC-AUC={row['val_roc_auc']:.4f} PR-AUC={row['val_pr_auc']:.4f} | "
            f"CV OOF F1={row['cv_oof_f1']:.4f}"
        )

    # Sort primarily by validation F1 (evaluated at CV-tuned threshold), tie-break by PR-AUC & ROC-AUC
    results.sort(
        key=lambda r: (r["val_f1"], r["val_pr_auc"], r["val_roc_auc"]),
        reverse=True,
    )
    best_result = results[0]
    best_name = best_result["model_name"]
    selected_threshold = float(best_result["selected_threshold"])

    # Refit final selected model architecture on ALL 8,000 rows of train.csv for deployment/test.csv inference
    final_candidates = get_candidate_models(scale_pos_weight=float((y == 0).sum() / max(1, (y == 1).sum())))
    final_pipeline = Pipeline(
        steps=[
            ("preprocessor", build_preprocessor()),
            ("classifier", final_candidates[best_name]),
        ]
    )
    final_pipeline.fit(X, y)

    # Save serialized pipeline (includes preprocessing + classifier)
    joblib.dump(final_pipeline, MODEL_PATH)

    # Save comparison CSV
    comparison_df = pd.DataFrame(results).drop(columns=["val_confusion_matrix"])
    comparison_df.to_csv(ARTIFACTS_DIR / "model_comparison.csv", index=False)

    # Save comparison & selected model curves plots
    _save_training_plots(results, val_probs_by_model, y_val, best_name, selected_threshold)

    metadata = {
        "model_name": best_name,
        "model_version": f"{best_name}-v1.0",
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "scikit_learn_version": sklearn.__version__,
        "python_version": sys.version.split()[0],
        "random_state": RANDOM_STATE,
        "dataset_rows": int(len(df)),
        "train_split_rows": int(len(X_train)),
        "val_split_rows": int(len(X_val)),
        "features": FEATURE_COLUMNS,
        "numeric_features": NUMERIC_FEATURES,
        "categorical_features": CATEGORICAL_FEATURES,
        "excluded_columns": ["transaction_id", "fraud"],
        "selected_threshold": selected_threshold,
        "risk_thresholds": RISK_THRESHOLDS,
        "validation_metrics": {
            "f1": best_result["val_f1"],
            "precision": best_result["val_precision"],
            "recall": best_result["val_recall"],
            "roc_auc": best_result["val_roc_auc"],
            "pr_auc": best_result["val_pr_auc"],
            "confusion_matrix": best_result["val_confusion_matrix"],
            "f1_at_default_0_5": best_result["val_f1_at_0_5"],
            "cv_oof_f1": best_result["cv_oof_f1"],
            "cv_roc_auc": best_result["cv_roc_auc"],
            "cv_pr_auc": best_result["cv_pr_auc"],
        },
        "model_comparison": results,
    }

    with open(METADATA_PATH, "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2)

    _write_evaluation_report(metadata)
    return metadata


def _save_training_plots(
    results: list[dict],
    val_probs_by_model: dict[str, np.ndarray],
    y_val: np.ndarray,
    best_name: str,
    selected_threshold: float,
) -> None:
    plt.rcParams.update({
        "figure.facecolor": "#0B1120",
        "axes.facecolor": "#0F172A",
        "axes.edgecolor": "#334155",
        "axes.labelcolor": "#E2E8F0",
        "text.color": "#E2E8F0",
        "xtick.color": "#94A3B8",
        "ytick.color": "#94A3B8",
        "grid.color": "#1E293B",
    })

    # Plot 1: Model comparison bar chart
    names = [r["model_name"] for r in results]
    f1s = [r["val_f1"] for r in results]
    roc_aucs = [r["val_roc_auc"] for r in results]
    pr_aucs = [r["val_pr_auc"] for r in results]

    x = np.arange(len(names))
    w = 0.25
    fig, ax = plt.subplots(figsize=(10, 5))
    ax.bar(x - w, f1s, width=w, label="Validation F1 (Tuned)", color="#3B82F6")
    ax.bar(x, pr_aucs, width=w, label="Validation PR-AUC", color="#06B6D4")
    ax.bar(x + w, roc_aucs, width=w, label="Validation ROC-AUC", color="#10B981")
    ax.set_xticks(x)
    ax.set_xticklabels(names, rotation=15, ha="right")
    ax.set_ylim(0, 1.08)
    ax.set_ylabel("Score")
    ax.set_title("Model Comparison on Stratified Validation Split (20%)")
    ax.legend()
    plt.tight_layout()
    plt.savefig(ARTIFACTS_DIR / "model_comparison.png", dpi=150)
    plt.close(fig)

    # Plot 2: Selected model ROC, PR, and Confusion Matrix
    best_probs = val_probs_by_model[best_name]
    best_preds = (best_probs >= selected_threshold).astype(int)
    cm = confusion_matrix(y_val, best_preds, labels=[0, 1])

    fig, axes = plt.subplots(1, 3, figsize=(15, 4.5))

    fpr, tpr, _ = roc_curve(y_val, best_probs)
    axes[0].plot(fpr, tpr, color="#3B82F6", lw=2, label=f"AUC={roc_auc_score(y_val, best_probs):.4f}")
    axes[0].plot([0, 1], [0, 1], "--", color="#475569", lw=1)
    axes[0].set_title(f"{best_name} ROC Curve")
    axes[0].set_xlabel("False Positive Rate")
    axes[0].set_ylabel("True Positive Rate")
    axes[0].legend(loc="lower right")

    prec, rec, _ = precision_recall_curve(y_val, best_probs)
    axes[1].plot(rec, prec, color="#06B6D4", lw=2, label=f"AP={average_precision_score(y_val, best_probs):.4f}")
    axes[1].set_title(f"{best_name} Precision-Recall Curve")
    axes[1].set_xlabel("Recall")
    axes[1].set_ylabel("Precision")
    axes[1].legend(loc="lower left")

    im = axes[2].imshow(cm, cmap="Blues")
    axes[2].set_title(f"Confusion Matrix (thr={selected_threshold:.3f})")
    axes[2].set_xticks([0, 1])
    axes[2].set_yticks([0, 1])
    axes[2].set_xticklabels(["Pred 0", "Pred 1"])
    axes[2].set_yticklabels(["Actual 0", "Actual 1"])
    for i in range(2):
        for j in range(2):
            axes[2].text(
                j,
                i,
                f"{cm[i, j]}",
                ha="center",
                va="center",
                color="#F8FAFC" if cm[i, j] > cm.max() / 2 else "#94A3B8",
                fontsize=12,
                fontweight="bold",
            )
    fig.colorbar(im, ax=axes[2], fraction=0.046, pad=0.04)

    plt.tight_layout()
    plt.savefig(ARTIFACTS_DIR / "selected_model_curves.png", dpi=150)
    plt.close(fig)


def _write_evaluation_report(metadata: dict) -> None:
    lines = [
        "# FraudShield AI — Model Training & Evaluation Report",
        "",
        f"- **Selected Model**: `{metadata['model_name']}` (`{metadata['model_version']}`)",
        f"- **Selected Decision Threshold**: `{metadata['selected_threshold']:.4f}` (tuned via 5-fold Stratified CV on the 80% training split to prevent validation-set overfitting)",
        f"- **Split**: Stratified 80/20 (`{metadata['train_split_rows']:,}` train / `{metadata['val_split_rows']:,}` validation, `random_state={metadata['random_state']}`)",
        f"- **Final Artifact**: Refit `{metadata['model_name']}` pipeline on all `{metadata['dataset_rows']:,}` rows and saved to `backend/models/fraud_model.joblib`",
        "- **Leakage Safeguards**: `transaction_id` and `fraud` excluded from input features; imputation and scaling fitted strictly inside `ColumnTransformer` per fold/split.",
        "",
        "## Validation Model Comparison (Evaluated on Held-Out 20% Validation Split)",
        "| Model | Threshold | Val F1 | Val Precision | Val Recall | ROC-AUC | PR-AUC | Val F1 @ 0.50 | Confusion Matrix [[TN, FP], [FN, TP]] |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---|",
    ]
    for r in metadata["model_comparison"]:
        lines.append(
            f"| `{r['model_name']}` | {r['selected_threshold']:.4f} | **{r['val_f1']:.4f}** | "
            f"{r['val_precision']:.4f} | {r['val_recall']:.4f} | {r['val_roc_auc']:.4f} | "
            f"{r['val_pr_auc']:.4f} | {r['val_f1_at_0_5']:.4f} | `{r['val_confusion_matrix']}` |"
        )

    lines.extend([
        "",
        "## Visual Risk Classification Tiers (Separate from Binary Decision Threshold)",
        f"- **Low**: `< {metadata['risk_thresholds']['low_max']:.2f}`",
        f"- **Medium**: `{metadata['risk_thresholds']['low_max']:.2f} – {metadata['risk_thresholds']['medium_max']:.2f}`",
        f"- **High**: `{metadata['risk_thresholds']['medium_max']:.2f} – {metadata['risk_thresholds']['high_max']:.2f}`",
        f"- **Critical**: `>= {metadata['risk_thresholds']['high_max']:.2f}`",
    ])

    with open(ARTIFACTS_DIR / "model_evaluation_report.md", "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")


if __name__ == "__main__":
    meta = train_and_evaluate()
    print("\n=== Training Complete ===")
    print(f"Selected Model: {meta['model_name']}")
    print(f"Selected Threshold: {meta['selected_threshold']}")
    print("Validation Metrics:", meta["validation_metrics"])
