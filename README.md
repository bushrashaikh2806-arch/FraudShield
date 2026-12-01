# FraudShield AI — Financial Transaction Fraud Detection Platform

Built for **ZERO DAY — QUANTUM HACK 2026**.

FraudShield AI combines a dark-fintech React + TypeScript dashboard with a Python FastAPI + scikit-learn machine learning engine for real-time single-transaction risk scoring and bulk CSV fraud detection.

---

## Project Structure

```text
├── data/                         # Dataset directory (place train.csv, test.csv, sample_submission.csv here)
│   └── train.csv                 # 8,000-row training dataset (copied from attached CSV)
├── backend/
│   ├── config.py                 # Paths, 13-feature schema, and configurable risk tier thresholds
│   ├── eda.py                    # Exploratory Data Analysis script + artifact plots
│   ├── train.py                  # Stratified training, 5-fold CV threshold tuning & model selection
│   ├── predict.py                # Inference service & CLI predictions.csv generator
│   ├── schemas.py                # Pydantic request/response contracts
│   ├── main.py                   # FastAPI REST API server
│   ├── test_api.py               # Automated API & inference unit tests
│   ├── requirements.txt          # Python backend dependencies
│   ├── models/                   # Saved joblib pipeline & model_metadata.json
│   └── artifacts/                # EDA plots, model comparison CSV, evaluation reports
├── predictions/                  # Output directory for predictions.csv
└── src/                          # React + Vite + TypeScript + Tailwind CSS frontend
```

---

## Dataset Placement

Place the hackathon CSV files inside `data/`:

- `data/train.csv` — Already placed (8,000 rows, 13 features + `transaction_id` + `fraud` target)
- `data/test.csv` — Place here when available (2,000 rows, `fraud` column omitted)
- `data/sample_submission.csv` — Place here when available

---

## Backend Setup & Run (Windows PowerShell)

```powershell
# 1. Create and activate Python virtual environment
python -m venv backend\.venv
.\backend\.venv\Scripts\Activate.ps1

# 2. Install dependencies
pip install -r backend\requirements.txt

# 3. Run Exploratory Data Analysis (saves plots & report to backend/artifacts/)
python -m backend.eda

# 4. Train, compare models, tune F1 threshold, and save the best model
python -m backend.train

# 5. Start the FastAPI backend server on port 8000
uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
```

### Generate `predictions.csv` from `data/test.csv`

Once `data/test.csv` is placed in `data/`:

```powershell
python -m backend.predict --input data\test.csv --output predictions\predictions.csv
```

This writes strict `transaction_id,fraud` (`0` or `1`) predictions preserving the exact input order to `predictions/predictions.csv` and `predictions.csv`.

---

## Frontend Setup & Run (Windows PowerShell)

```powershell
# 1. Install Node dependencies
npm install

# 2. Optional: configure backend URL if not running on http://localhost:8000
# Copy .env.example to .env and set VITE_API_BASE_URL

# 3. Start Vite dev server on port 3000
npm run dev
```

Open `http://localhost:3000` in your browser.

---

## FastAPI Endpoints

- `GET /api/health` — Backend liveness, model load status, selected threshold, and scikit-learn version
- `GET /api/model/metrics` — Model comparison & validation metrics metadata
- `POST /api/predict` — Single transaction inference (`13` features -> `prediction`, `fraud_probability`, `risk_level`)
- `POST /api/predict/batch` — Bulk `.csv` upload inference returning JSON summary + row predictions
- `POST /api/predict/batch/csv` — Bulk `.csv` upload returning downloadable `predictions.csv` (`transaction_id,fraud`)
- `GET /api/transactions` — Live analyzed transactions stored by the backend
- `GET /api/analytics` — Real-time aggregate analytics computed from live analyzed transactions
