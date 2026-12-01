# FraudShield AI — Model Training & Evaluation Report

- **Selected Model**: `LightGBM` (`LightGBM-v1.0`)
- **Selected Decision Threshold**: `0.6250` (tuned via 5-fold Stratified CV on the 80% training split to prevent validation-set overfitting)
- **Split**: Stratified 80/20 (`6,400` train / `1,600` validation, `random_state=42`)
- **Final Artifact**: Refit `LightGBM` pipeline on all `8,000` rows and saved to `backend/models/fraud_model.joblib`
- **Leakage Safeguards**: `transaction_id` and `fraud` excluded from input features; imputation and scaling fitted strictly inside `ColumnTransformer` per fold/split.

## Validation Model Comparison (Evaluated on Held-Out 20% Validation Split)
| Model | Threshold | Val F1 | Val Precision | Val Recall | ROC-AUC | PR-AUC | Val F1 @ 0.50 | Confusion Matrix [[TN, FP], [FN, TP]] |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| `LightGBM` | 0.6250 | **0.3708** | 0.3128 | 0.4551 | 0.7731 | 0.3332 | 0.3119 | `[[1288, 156], [85, 71]]` |
| `LogisticRegression` | 0.6450 | **0.3632** | 0.2967 | 0.4679 | 0.7815 | 0.3174 | 0.3174 | `[[1271, 173], [83, 73]]` |
| `HistGradientBoosting` | 0.5700 | **0.3482** | 0.2544 | 0.5513 | 0.7717 | 0.3299 | 0.3065 | `[[1192, 252], [70, 86]]` |
| `XGBoost` | 0.5700 | **0.3448** | 0.2522 | 0.5449 | 0.7722 | 0.3337 | 0.3096 | `[[1192, 252], [71, 85]]` |
| `ExtraTrees` | 0.6000 | **0.3303** | 0.3158 | 0.3462 | 0.7620 | 0.2939 | 0.3170 | `[[1327, 117], [102, 54]]` |
| `RandomForest` | 0.5300 | **0.3087** | 0.2336 | 0.4551 | 0.7588 | 0.2850 | 0.3133 | `[[1211, 233], [85, 71]]` |

## Visual Risk Classification Tiers (Separate from Binary Decision Threshold)
- **Low**: `< 0.25`
- **Medium**: `0.25 – 0.50`
- **High**: `0.50 – 0.80`
- **Critical**: `>= 0.80`
