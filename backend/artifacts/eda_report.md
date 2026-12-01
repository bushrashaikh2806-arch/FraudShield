# FraudShield AI — Exploratory Data Analysis Report

- **Dataset**: `/app/applet/data/train.csv`
- **Shape**: 8,000 rows x 15 columns (Duplicate rows: 0, Unique `transaction_id`: 8,000)
- **Target Balance**: Legitimate (`0`) = 7,222 (90.28%), Fraud (`1`) = 778 (9.72%), Ratio = 9.28:1

## Missing Values
| Column | Missing Count | Missing % |
|---|---:|---:|
| `device_type` | 139 | 1.74% |
| `location_risk` | 131 | 1.64% |
| `merchant_risk` | 140 | 1.75% |
| `average_transaction_amount` | 156 | 1.95% |

## Top Correlations with `fraud`
| Feature | Pearson Correlation |
|---|---:|
| `new_device` | +0.1772 |
| `location_risk` | +0.1305 |
| `merchant_risk` | +0.1173 |
| `failed_attempts` | +0.0824 |
| `transactions_last_1h` | +0.0800 |
| `amount` | +0.0728 |
| `account_age_days` | -0.0596 |
| `international_transaction` | +0.0579 |
| `transaction_hour` | -0.0506 |
| `average_transaction_amount` | -0.0292 |
| `previous_transactions` | +0.0017 |

## Categorical Distributions & Fraud Rates
### `transaction_type`
| Value | Count | Fraud Count | Fraud Rate |
|---|---:|---:|---:|
| `UPI` | 3,924 | 376 | 9.58% |
| `Card` | 2,269 | 212 | 9.34% |
| `NetBanking` | 1,222 | 123 | 10.07% |
| `Wallet` | 585 | 67 | 11.45% |

### `device_type`
| Value | Count | Fraud Count | Fraud Rate |
|---|---:|---:|---:|
| `Android` | 3,768 | 376 | 9.98% |
| `iOS` | 2,001 | 176 | 8.80% |
| `Windows` | 1,290 | 115 | 8.91% |
| `Mac` | 569 | 67 | 11.78% |
| `Other` | 233 | 30 | 12.88% |
| `MISSING` | 139 | 14 | 10.07% |

## Key Numeric Differences (Legitimate vs Fraud)
| Feature | Legit Mean (Median) | Fraud Mean (Median) |
|---|---:|---:|
| `amount` | 746.26 (397.48) | 1047.58 (572.27) |
| `location_risk` | 48.30 (47.00) | 61.06 (66.00) |
| `merchant_risk` | 48.79 (48.00) | 60.33 (66.00) |
| `account_age_days` | 1858.37 (1876.00) | 1644.72 (1637.00) |
| `previous_transactions` | 246.64 (244.00) | 247.47 (242.50) |
| `average_transaction_amount` | 392.80 (300.52) | 360.30 (259.91) |
| `transactions_last_1h` | 1.64 (1.00) | 1.99 (2.00) |
| `transaction_hour` | 11.60 (12.00) | 10.42 (10.00) |

## Saved Plots (`backend/artifacts/`)
- `eda_class_distribution.png`
- `eda_missing_values.png`
- `eda_correlation_heatmap.png`
- `eda_fraud_patterns.png`
