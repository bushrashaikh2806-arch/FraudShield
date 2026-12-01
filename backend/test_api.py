from __future__ import annotations

import io
import unittest
from datetime import datetime, timezone

from fastapi.testclient import TestClient

from backend.main import app


class FraudShieldApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.client = TestClient(app)

    def tearDown(self) -> None:
        # Clean up test records from live transaction store
        self.client.delete("/api/transactions")

    def test_health(self) -> None:
        resp = self.client.get("/api/health")
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data["status"], "ok")
        self.assertTrue(data["model_loaded"])
        self.assertIn("selected_threshold", data)

    def test_model_metrics_sanitized(self) -> None:
        resp = self.client.get("/api/model/metrics")
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data["model_name"], "LightGBM")
        self.assertEqual(data["dataset_rows"], 8000)
        self.assertIn("validation_metrics", data)
        self.assertIn("f1", data["validation_metrics"])
        self.assertIn("roc_auc", data["validation_metrics"])
        self.assertIn("pr_auc", data["validation_metrics"])
        self.assertNotIn("model_path", data)
        self.assertNotIn("artifact_path", data)

    def test_predict_single_explainability_and_analytics_filters(self) -> None:
        low_payload = {
            "transaction_id": "TEST-LOW-001",
            "amount": 58.68,
            "transaction_hour": 13,
            "transaction_type": "UPI",
            "device_type": "Android",
            "new_device": 0,
            "failed_attempts": 0,
            "location_risk": 15.0,
            "merchant_risk": 12.0,
            "account_age_days": 2151,
            "previous_transactions": 421,
            "average_transaction_amount": 86.18,
            "transactions_last_1h": 1,
            "international_transaction": 0,
        }
        resp = self.client.post("/api/predict", json=low_payload)
        self.assertEqual(resp.status_code, 200)
        low_data = resp.json()
        self.assertEqual(low_data["transaction_id"], "TEST-LOW-001")
        self.assertIn(low_data["prediction"], (0, 1))
        self.assertGreaterEqual(low_data["fraud_probability"], 0.0)
        self.assertLessEqual(low_data["fraud_probability"], 1.0)

        # Verify Explainable AI fields
        expl = low_data["explanation"]
        self.assertIn("TreeSHAP", expl["method"])
        self.assertTrue(len(expl["top_factors"]) > 0)
        self.assertIn("statistical", expl["disclaimer"].lower())
        self.assertTrue(len(expl["summary"]) > 10)

        high_payload = {
            "transaction_id": "TEST-HIGH-002",
            "amount": 8900.0,
            "transaction_hour": 2,
            "transaction_type": "NetBanking",
            "device_type": "Windows",
            "new_device": 1,
            "failed_attempts": 4,
            "location_risk": 95.0,
            "merchant_risk": 92.0,
            "account_age_days": 7,
            "previous_transactions": 1,
            "average_transaction_amount": 110.0,
            "transactions_last_1h": 7,
            "international_transaction": 1,
        }
        resp_high = self.client.post("/api/predict", json=high_payload)
        self.assertEqual(resp_high.status_code, 200)
        high_data = resp_high.json()
        self.assertGreater(high_data["fraud_probability"], low_data["fraud_probability"])

        # Missing optional numeric & categorical values should impute cleanly
        null_payload = {
            **low_payload,
            "transaction_id": "TEST-NULL-003",
            "device_type": None,
            "location_risk": None,
            "merchant_risk": None,
            "average_transaction_amount": None,
        }
        resp_null = self.client.post("/api/predict", json=null_payload)
        self.assertEqual(resp_null.status_code, 200)

        # Transactions & analytics should reflect the 3 live predictions with explanations
        tx_resp = self.client.get("/api/transactions")
        self.assertEqual(tx_resp.status_code, 200)
        tx_list = tx_resp.json()
        self.assertEqual(len(tx_list), 3)
        self.assertIsNotNone(tx_list[0]["explanation"])

        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        an_resp = self.client.get(f"/api/analytics?days=7&end_date={today}")
        self.assertEqual(an_resp.status_code, 200)
        an_data = an_resp.json()
        self.assertEqual(an_data["total_transactions"], 3)
        self.assertIn("high_risk_transactions", an_data)
        self.assertIn("recent_suspicious_transactions", an_data)
        self.assertIn("latest_activity", an_data)

        # Out-of-range future filter should cleanly yield 0 rows
        future_resp = self.client.get("/api/analytics?start_date=2099-01-01&end_date=2099-01-02")
        self.assertEqual(future_resp.status_code, 200)
        self.assertEqual(future_resp.json()["total_transactions"], 0)

        # Invalid date format should return 400
        bad_date_resp = self.client.get("/api/analytics?start_date=invalid-date")
        self.assertEqual(bad_date_resp.status_code, 400)

    def test_predict_validation_rejects_bad_input(self) -> None:
        bad_payload = {
            "amount": 100.0,
            "transaction_hour": 29,
            "transaction_type": "InvalidChannel",
            "device_type": "Android",
            "new_device": 0,
            "failed_attempts": 0,
            "location_risk": 20.0,
            "merchant_risk": 20.0,
            "account_age_days": 100,
            "previous_transactions": 10,
            "average_transaction_amount": 80.0,
            "transactions_last_1h": 1,
            "international_transaction": 0,
        }
        resp = self.client.post("/api/predict", json=bad_payload)
        self.assertEqual(resp.status_code, 422)

    def test_batch_predict_preserves_order_and_persists_and_exports_csv(self) -> None:
        csv_content = (
            "transaction_id,amount,transaction_hour,transaction_type,device_type,new_device,"
            "failed_attempts,location_risk,merchant_risk,account_age_days,previous_transactions,"
            "average_transaction_amount,transactions_last_1h,international_transaction\n"
            "ZD90001,64.0,14,UPI,Android,0,0,12.0,15.0,800,150,75.0,1,0\n"
            "ZD90002,6500.0,2,NetBanking,,1,4,,91.0,10,2,,6,1\n"
            "ZD90003,220.0,18,Card,iOS,0,1,30.0,25.0,300,60,180.0,2,0\n"
        )
        files = {"file": ("batch_test.csv", io.BytesIO(csv_content.encode("utf-8")), "text/csv")}
        resp = self.client.post("/api/predict/batch", files=files)
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data["total_rows"], 3)
        self.assertIn("high_risk_count", data)
        self.assertEqual(
            [row["transaction_id"] for row in data["predictions"]],
            ["ZD90001", "ZD90002", "ZD90003"],
        )
        for row in data["predictions"]:
            self.assertIn(row["fraud"], (0, 1))

        # Batch rows should now be persisted for explorer & analytics
        tx_resp = self.client.get("/api/transactions")
        self.assertEqual(tx_resp.status_code, 200)
        self.assertEqual(len(tx_resp.json()), 3)

        files_csv = {"file": ("batch_test.csv", io.BytesIO(csv_content.encode("utf-8")), "text/csv")}
        csv_resp = self.client.post("/api/predict/batch/csv", files=files_csv)
        self.assertEqual(csv_resp.status_code, 200)
        lines = [line.strip() for line in csv_resp.text.splitlines() if line.strip()]
        self.assertEqual(lines[0], "transaction_id,fraud")
        self.assertEqual(len(lines), 4)
        self.assertTrue(lines[1].startswith("ZD90001,"))
        self.assertTrue(lines[2].startswith("ZD90002,"))
        self.assertTrue(lines[3].startswith("ZD90003,"))


if __name__ == "__main__":
    unittest.main()
