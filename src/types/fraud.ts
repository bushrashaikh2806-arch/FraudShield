export type NavPage =
  | 'overview'
  | 'analysis'
  | 'bulk'
  | 'history'
  | 'model'
  | 'reports'
  | 'settings';

export type TransactionType =
  | 'UPI'
  | 'Card'
  | 'NetBanking'
  | 'Wallet';

export type DeviceType =
  | 'Android'
  | 'iOS'
  | 'Windows'
  | 'Mac'
  | 'Other';

export type RiskLevel = 'Low' | 'Medium' | 'High' | 'Critical';

export type BinaryFlag = 0 | 1;

/**
 * Exact 13 dataset input features used for model inference.
 */
export interface TransactionFeatures {
  amount: number;
  transaction_hour: number;
  transaction_type: TransactionType;
  device_type: DeviceType;
  new_device: BinaryFlag;
  failed_attempts: number;
  location_risk: number;
  merchant_risk: number;
  account_age_days: number;
  previous_transactions: number;
  average_transaction_amount: number;
  transactions_last_1h: number;
  international_transaction: BinaryFlag;
}

export interface PredictRequest extends TransactionFeatures {
  transaction_id?: string;
}

export interface ContributingFactor {
  feature: string;
  label: string;
  display_value: string;
  contribution: number;
  impact: 'increases_risk' | 'decreases_risk';
  plain_reason: string;
}

export interface ExplainabilityResult {
  method: string;
  base_value: number;
  summary: string;
  disclaimer: string;
  top_factors: ContributingFactor[];
}

export interface PredictResponse {
  transaction_id: string;
  prediction: BinaryFlag; // 0 = legitimate, 1 = fraud
  fraud_probability: number; // 0.0 to 1.0
  risk_level: RiskLevel;
  model_version?: string;
  inference_time_ms?: number;
  analyzed_at: string;
  explanation?: ExplainabilityResult;
}

export interface BatchPredictionRow {
  transaction_id: string;
  amount?: number | null;
  transaction_type?: string | null;
  device_type?: string | null;
  location_risk?: number | null;
  merchant_risk?: number | null;
  fraud: BinaryFlag | null; // null when awaiting backend model inference
  fraud_probability?: number | null;
  risk_level?: RiskLevel | null;
  missing_fields?: string[];
  invalid_fields?: string[];
}

export interface BatchPredictResponse {
  total_rows: number;
  fraud_count: number;
  legitimate_count: number;
  fraud_rate: number;
  high_risk_count?: number;
  model_version?: string;
  processed_at: string;
  predictions: BatchPredictionRow[];
}

export type DataSourceOrigin = 'sample_demo' | 'live_api';

export interface TransactionRecord extends TransactionFeatures {
  transaction_id: string;
  prediction: BinaryFlag;
  fraud_probability: number;
  risk_level: RiskLevel;
  timestamp: string;
  source: DataSourceOrigin;
  explanation?: ExplainabilityResult;
}

export interface HealthResponse {
  status: 'ok' | 'degraded' | 'offline';
  model_loaded: boolean;
  model_name?: string;
  model_version?: string;
  selected_threshold?: number;
  scikit_learn_version?: string;
  uptime_seconds?: number;
  checked_at: string;
}

export interface AnalyticsFilters {
  start_date?: string;
  end_date?: string;
  days?: number;
}

export interface AnalyticsSummary {
  source: DataSourceOrigin;
  total_transactions: number;
  fraud_detected: number;
  legitimate_transactions: number;
  high_risk_transactions?: number;
  fraud_rate_percent: number;
  volume_over_time: Array<{
    period: string;
    total: number;
    fraud: number;
    legitimate: number;
  }>;
  hourly_fraud_trend: Array<{
    hour: string;
    fraud_count: number;
    avg_risk_score: number;
  }>;
  risk_distribution: Array<{
    bucket: RiskLevel;
    count: number;
    percentage: number;
  }>;
  by_transaction_type: Array<{
    type: string;
    total: number;
    fraud: number;
    legitimate: number;
    avg_amount: number;
  }>;
  by_device_type: Array<{
    device: string;
    total: number;
    fraud: number;
    rate_percent: number;
  }>;
  recent_suspicious_transactions?: TransactionRecord[];
  latest_activity?: TransactionRecord[];
}

export interface ModelComparisonRow {
  model_name: string;
  cv_roc_auc: number;
  cv_pr_auc: number;
  cv_tuned_threshold: number;
  cv_oof_f1: number;
  val_roc_auc: number;
  val_pr_auc: number;
  val_f1_at_0_5: number;
  val_precision_at_0_5: number;
  val_recall_at_0_5: number;
  selected_threshold: number;
  val_f1: number;
  val_precision: number;
  val_recall: number;
  val_confusion_matrix: [[number, number], [number, number]];
}

export interface ModelMetricsResponse {
  model_name: string;
  model_version: string;
  trained_at: string;
  scikit_learn_version: string;
  python_version: string;
  random_state: number;
  dataset_rows: number;
  train_split_rows: number;
  val_split_rows: number;
  features: string[];
  numeric_features: string[];
  categorical_features: string[];
  excluded_columns: string[];
  selected_threshold: number;
  risk_thresholds: {
    low_max: number;
    medium_max: number;
    high_max: number;
  };
  validation_metrics: {
    f1: number;
    precision: number;
    recall: number;
    roc_auc: number;
    pr_auc: number;
    confusion_matrix: [[number, number], [number, number]];
    f1_at_default_0_5: number;
    cv_oof_f1: number;
    cv_roc_auc: number;
    cv_pr_auc: number;
  };
  model_comparison: ModelComparisonRow[];
}

export interface AppNotification {
  id: string;
  title: string;
  detail: string;
  severity: 'info' | 'warning' | 'critical';
  timestamp: string;
  read: boolean;
  source: DataSourceOrigin | 'system';
}

export interface ApiSettings {
  baseUrl: string;
  timeoutMs: number;
}
