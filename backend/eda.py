from __future__ import annotations

import json
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import seaborn as sns

from backend.config import (
    ARTIFACTS_DIR,
    CATEGORICAL_FEATURES,
    ID_COLUMN,
    NUMERIC_FEATURES,
    TARGET_COLUMN,
    TRAIN_CSV_PATH,
    ensure_directories,
)

sns.set_theme(style="darkgrid")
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


def run_eda(train_path: Path = TRAIN_CSV_PATH, output_dir: Path = ARTIFACTS_DIR) -> dict:
    ensure_directories()
    output_dir.mkdir(parents=True, exist_ok=True)

    if not train_path.exists():
        raise FileNotFoundError(
            f"Training dataset not found at {train_path}. Place train.csv in the data/ directory."
        )

    df = pd.read_csv(train_path)
    n_rows, n_cols = df.shape
    duplicate_rows = int(df.duplicated().sum())
    unique_ids = int(df[ID_COLUMN].nunique()) if ID_COLUMN in df.columns else 0

    target_counts = df[TARGET_COLUMN].value_counts().sort_index()
    legit_count = int(target_counts.get(0, 0))
    fraud_count = int(target_counts.get(1, 0))
    fraud_rate = float(fraud_count / n_rows) if n_rows else 0.0

    missing_series = df.isna().sum()
    missing_info = {
        col: {
            "missing_count": int(cnt),
            "missing_pct": round(float(cnt / n_rows * 100), 3),
        }
        for col, cnt in missing_series.items()
        if cnt > 0
    }

    numeric_stats = {}
    for col in NUMERIC_FEATURES:
        s = df[col].dropna()
        numeric_stats[col] = {
            "count": int(s.count()),
            "missing": int(df[col].isna().sum()),
            "mean": round(float(s.mean()), 4),
            "std": round(float(s.std()), 4),
            "min": round(float(s.min()), 4),
            "q25": round(float(s.quantile(0.25)), 4),
            "median": round(float(s.median()), 4),
            "q75": round(float(s.quantile(0.75)), 4),
            "max": round(float(s.max()), 4),
            "skew": round(float(s.skew()), 4),
        }

    categorical_stats = {}
    for col in CATEGORICAL_FEATURES:
        filled = df[col].fillna("MISSING")
        grouped = (
            df.assign(_cat=filled)
            .groupby("_cat", dropna=False)[TARGET_COLUMN]
            .agg(["count", "sum", "mean"])
            .sort_values("count", ascending=False)
        )
        categorical_stats[col] = {
            str(idx): {
                "count": int(row["count"]),
                "fraud_count": int(row["sum"]),
                "fraud_rate_pct": round(float(row["mean"] * 100), 2),
            }
            for idx, row in grouped.iterrows()
        }

    corr_cols = NUMERIC_FEATURES + [TARGET_COLUMN]
    corr_matrix = df[corr_cols].corr(numeric_only=True)
    target_corr = (
        corr_matrix[TARGET_COLUMN]
        .drop(TARGET_COLUMN)
        .sort_values(key=lambda s: s.abs(), ascending=False)
    )
    correlations_with_target = {
        col: round(float(val), 4) for col, val in target_corr.items()
    }

    # Patterns across key risk drivers
    fraud_patterns = {}
    for flag_col in ("new_device", "international_transaction", "failed_attempts"):
        grp = df.groupby(flag_col)[TARGET_COLUMN].agg(["count", "sum", "mean"])
        fraud_patterns[flag_col] = {
            str(idx): {
                "count": int(row["count"]),
                "fraud_count": int(row["sum"]),
                "fraud_rate_pct": round(float(row["mean"] * 100), 2),
            }
            for idx, row in grp.iterrows()
        }

    # Mean comparison by class for continuous risk drivers
    class_means = {}
    for col in (
        "amount",
        "location_risk",
        "merchant_risk",
        "account_age_days",
        "previous_transactions",
        "average_transaction_amount",
        "transactions_last_1h",
        "transaction_hour",
    ):
        g = df.groupby(TARGET_COLUMN)[col].agg(["mean", "median"])
        class_means[col] = {
            "legitimate_mean": round(float(g.loc[0, "mean"]), 3),
            "legitimate_median": round(float(g.loc[0, "median"]), 3),
            "fraud_mean": round(float(g.loc[1, "mean"]), 3),
            "fraud_median": round(float(g.loc[1, "median"]), 3),
        }

    # Plot 1: Class Distribution
    fig, ax = plt.subplots(figsize=(7, 4.5))
    labels = ["Legitimate (0)", "Fraud (1)"]
    counts = [legit_count, fraud_count]
    colors = ["#10B981", "#EF4444"]
    bars = ax.bar(labels, counts, color=colors, width=0.5)
    for bar, cnt in zip(bars, counts):
        pct = cnt / n_rows * 100
        ax.text(
            bar.get_x() + bar.get_width() / 2,
            bar.get_height() + n_rows * 0.015,
            f"{cnt:,}\n({pct:.2f}%)",
            ha="center",
            va="bottom",
            fontsize=10,
            color="#F8FAFC",
            fontweight="bold",
        )
    ax.set_title("Target Class Distribution (train.csv)", fontsize=13, pad=12)
    ax.set_ylabel("Transaction Count")
    ax.set_ylim(0, max(counts) * 1.18)
    plt.tight_layout()
    plt.savefig(output_dir / "eda_class_distribution.png", dpi=150)
    plt.close(fig)

    # Plot 2: Missing Values
    fig, ax = plt.subplots(figsize=(8, 4.5))
    miss_nz = missing_series[missing_series > 0].sort_values(ascending=True)
    if len(miss_nz) > 0:
        bars = ax.barh(miss_nz.index, miss_nz.values, color="#38BDF8")
        for bar, cnt in zip(bars, miss_nz.values):
            ax.text(
                bar.get_width() + 2,
                bar.get_y() + bar.get_height() / 2,
                f"{int(cnt)} ({cnt / n_rows * 100:.2f}%)",
                va="center",
                fontsize=9,
                color="#E2E8F0",
            )
        ax.set_xlim(0, max(miss_nz.values) * 1.25)
    ax.set_title("Missing Values per Column", fontsize=13, pad=12)
    ax.set_xlabel("Missing Row Count")
    plt.tight_layout()
    plt.savefig(output_dir / "eda_missing_values.png", dpi=150)
    plt.close(fig)

    # Plot 3: Correlation Heatmap
    fig, ax = plt.subplots(figsize=(10, 8))
    sns.heatmap(
        corr_matrix,
        annot=True,
        fmt=".2f",
        cmap="coolwarm",
        center=0,
        linewidths=0.4,
        linecolor="#1E293B",
        annot_kws={"size": 7.5},
        ax=ax,
    )
    ax.set_title("Numeric Feature & Target Correlation Matrix", fontsize=13, pad=12)
    plt.xticks(rotation=40, ha="right", fontsize=8)
    plt.yticks(fontsize=8)
    plt.tight_layout()
    plt.savefig(output_dir / "eda_correlation_heatmap.png", dpi=150)
    plt.close(fig)

    # Plot 4: Key Fraud Patterns (4-panel)
    fig, axes = plt.subplots(2, 2, figsize=(12, 9))

    # Panel A: Fraud Rate by failed_attempts
    fa = df.groupby("failed_attempts")[TARGET_COLUMN].mean() * 100
    axes[0, 0].bar(fa.index.astype(str), fa.values, color="#F59E0B")
    axes[0, 0].set_title("Fraud Rate (%) by Failed Attempts")
    axes[0, 0].set_xlabel("failed_attempts")
    axes[0, 0].set_ylabel("Fraud Rate (%)")

    # Panel B: Fraud Rate by new_device & international_transaction
    flags_df = pd.DataFrame({
        "Condition": [
            "Known Device",
            "New Device",
            "Domestic",
            "International",
        ],
        "Fraud Rate (%)": [
            df[df["new_device"] == 0][TARGET_COLUMN].mean() * 100,
            df[df["new_device"] == 1][TARGET_COLUMN].mean() * 100,
            df[df["international_transaction"] == 0][TARGET_COLUMN].mean() * 100,
            df[df["international_transaction"] == 1][TARGET_COLUMN].mean() * 100,
        ],
    })
    axes[0, 1].bar(
        flags_df["Condition"],
        flags_df["Fraud Rate (%)"],
        color=["#3B82F6", "#EF4444", "#3B82F6", "#EF4444"],
    )
    axes[0, 1].set_title("Fraud Rate (%) by Device & Cross-Border Flags")
    axes[0, 1].tick_params(axis="x", rotation=15)

    # Panel C: Fraud Rate by transaction_type
    tt = (df.groupby("transaction_type")[TARGET_COLUMN].mean() * 100).sort_values(ascending=False)
    axes[1, 0].bar(tt.index, tt.values, color="#06B6D4")
    axes[1, 0].set_title("Fraud Rate (%) by Transaction Type")
    axes[1, 0].set_ylabel("Fraud Rate (%)")

    # Panel D: location_risk vs fraud boxplot
    legit_loc = df[df[TARGET_COLUMN] == 0]["location_risk"].dropna()
    fraud_loc = df[df[TARGET_COLUMN] == 1]["location_risk"].dropna()
    bp = axes[1, 1].boxplot(
        [legit_loc, fraud_loc],
        tick_labels=["Legitimate (0)", "Fraud (1)"],
        patch_artist=True,
    )
    for patch, color in zip(bp["boxes"], ["#10B981", "#EF4444"]):
        patch.set_facecolor(color)
        patch.set_alpha(0.7)
    axes[1, 1].set_title("Location Risk Distribution by Class")
    axes[1, 1].set_ylabel("location_risk (0-100)")

    plt.tight_layout()
    plt.savefig(output_dir / "eda_fraud_patterns.png", dpi=150)
    plt.close(fig)

    summary = {
        "dataset_path": str(train_path),
        "shape": {"rows": n_rows, "columns": n_cols},
        "duplicate_rows": duplicate_rows,
        "unique_transaction_ids": unique_ids,
        "target_distribution": {
            "legitimate_0": legit_count,
            "fraud_1": fraud_count,
            "fraud_rate_pct": round(fraud_rate * 100, 3),
            "imbalance_ratio_0_to_1": round(legit_count / max(1, fraud_count), 2),
        },
        "missing_values": missing_info,
        "numeric_distributions": numeric_stats,
        "categorical_distributions": categorical_stats,
        "correlations_with_fraud": correlations_with_target,
        "fraud_patterns": fraud_patterns,
        "class_means": class_means,
        "plots_saved": [
            "eda_class_distribution.png",
            "eda_missing_values.png",
            "eda_correlation_heatmap.png",
            "eda_fraud_patterns.png",
        ],
    }

    with open(output_dir / "eda_summary.json", "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2)

    # Concise Markdown EDA report
    lines = [
        "# FraudShield AI — Exploratory Data Analysis Report",
        "",
        f"- **Dataset**: `{train_path}`",
        f"- **Shape**: {n_rows:,} rows x {n_cols} columns (Duplicate rows: {duplicate_rows}, Unique `transaction_id`: {unique_ids:,})",
        f"- **Target Balance**: Legitimate (`0`) = {legit_count:,} ({100 - fraud_rate * 100:.2f}%), Fraud (`1`) = {fraud_count:,} ({fraud_rate * 100:.2f}%), Ratio = {legit_count / max(1, fraud_count):.2f}:1",
        "",
        "## Missing Values",
        "| Column | Missing Count | Missing % |",
        "|---|---:|---:|",
    ]
    for col, info in missing_info.items():
        lines.append(f"| `{col}` | {info['missing_count']} | {info['missing_pct']:.2f}% |")

    lines.extend([
        "",
        "## Top Correlations with `fraud`",
        "| Feature | Pearson Correlation |",
        "|---|---:|",
    ])
    for col, corr in correlations_with_target.items():
        lines.append(f"| `{col}` | {corr:+.4f} |")

    lines.extend([
        "",
        "## Categorical Distributions & Fraud Rates",
    ])
    for col, cats in categorical_stats.items():
        lines.append(f"### `{col}`")
        lines.append("| Value | Count | Fraud Count | Fraud Rate |")
        lines.append("|---|---:|---:|---:|")
        for val, stats in cats.items():
            lines.append(
                f"| `{val}` | {stats['count']:,} | {stats['fraud_count']:,} | {stats['fraud_rate_pct']:.2f}% |"
            )
        lines.append("")

    lines.extend([
        "## Key Numeric Differences (Legitimate vs Fraud)",
        "| Feature | Legit Mean (Median) | Fraud Mean (Median) |",
        "|---|---:|---:|",
    ])
    for col, stats in class_means.items():
        lines.append(
            f"| `{col}` | {stats['legitimate_mean']:.2f} ({stats['legitimate_median']:.2f}) | {stats['fraud_mean']:.2f} ({stats['fraud_median']:.2f}) |"
        )

    lines.extend([
        "",
        "## Saved Plots (`backend/artifacts/`)",
        "- `eda_class_distribution.png`",
        "- `eda_missing_values.png`",
        "- `eda_correlation_heatmap.png`",
        "- `eda_fraud_patterns.png`",
    ])

    with open(output_dir / "eda_report.md", "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")

    return summary


if __name__ == "__main__":
    report = run_eda()
    print("=== EDA Complete ===")
    print(f"Shape: {report['shape']['rows']} rows x {report['shape']['columns']} columns")
    print(
        f"Target: 0={report['target_distribution']['legitimate_0']} | "
        f"1={report['target_distribution']['fraud_1']} "
        f"({report['target_distribution']['fraud_rate_pct']}%)"
    )
    print("Missing columns:", list(report["missing_values"].keys()))
    print("Top correlations with fraud:", list(report["correlations_with_fraud"].items())[:6])
    print(f"Report & plots saved to: {ARTIFACTS_DIR}")
