import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Loader2,
  RotateCcw,
  ScanSearch,
  ServerOff,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { PredictionLabel, RiskIndicator } from '../components/common/RiskIndicator';
import { ExplainabilityPanel } from '../components/transactions/ExplainabilityPanel';
import {
  DEFAULT_TRANSACTION_INPUT,
  SAMPLE_HIGH_RISK_INPUT,
} from '../data/sampleData';
import type { BackendState } from '../hooks/useBackendStatus';
import { BackendConnectionError, fraudShieldApi } from '../services/api';
import type {
  BinaryFlag,
  DeviceType,
  NavPage,
  PredictResponse,
  TransactionFeatures,
  TransactionRecord,
  TransactionType,
} from '../types/fraud';

interface TransactionAnalysisProps {
  backend: BackendState;
  prefillFeatures: TransactionFeatures | null;
  onClearPrefill: () => void;
  onRecordLivePrediction: (record: TransactionRecord) => void;
  onNavigate: (page: NavPage) => void;
}

const TRANSACTION_TYPES: Array<{ value: TransactionType; label: string }> = [
  { value: 'UPI', label: 'UPI' },
  { value: 'Card', label: 'Card' },
  { value: 'NetBanking', label: 'NetBanking' },
  { value: 'Wallet', label: 'Wallet' },
];

const DEVICE_TYPES: Array<{ value: DeviceType; label: string }> = [
  { value: 'Android', label: 'Android' },
  { value: 'iOS', label: 'iOS' },
  { value: 'Windows', label: 'Windows' },
  { value: 'Mac', label: 'Mac' },
  { value: 'Other', label: 'Other' },
];

const INPUT_CLASS =
  'w-full px-3 py-2 bg-[#FFFFFF] border border-[#E5E7EB] focus:border-[#315E91] focus:ring-1 focus:ring-[#315E91]/20 rounded-md text-[14px] text-[#202938] tabular-nums focus:outline-none';

export function TransactionAnalysis({
  backend,
  prefillFeatures,
  onClearPrefill,
  onRecordLivePrediction,
  onNavigate,
}: TransactionAnalysisProps) {
  const [form, setForm] = useState<TransactionFeatures>(DEFAULT_TRANSACTION_INPUT);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<PredictResponse | null>(null);
  const [submittedPayload, setSubmittedPayload] = useState<TransactionFeatures | null>(
    null
  );
  const [errorState, setErrorState] = useState<{
    message: string;
    isNetworkError: boolean;
    endpoint?: string;
  } | null>(null);

  useEffect(() => {
    if (prefillFeatures) {
      setForm(prefillFeatures);
      setResult(null);
      setErrorState(null);
      onClearPrefill();
    }
  }, [prefillFeatures, onClearPrefill]);

  const updateNumber = (field: keyof TransactionFeatures, raw: string) => {
    const parsed = Number(raw);
    setForm((prev) => ({
      ...prev,
      [field]: Number.isFinite(parsed) ? parsed : 0,
    }));
  };

  const updateFlag = (field: 'new_device' | 'international_transaction', val: BinaryFlag) => {
    setForm((prev) => ({
      ...prev,
      [field]: val,
    }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorState(null);
    setResult(null);
    setSubmittedPayload(form);

    try {
      const response = await fraudShieldApi.predictTransaction(form);
      setResult(response);
      onRecordLivePrediction({
        ...form,
        transaction_id: response.transaction_id,
        prediction: response.prediction,
        fraud_probability: response.fraud_probability,
        risk_level: response.risk_level,
        timestamp: response.analyzed_at || new Date().toISOString(),
        source: 'live_api',
        explanation: response.explanation,
      });
    } catch (err) {
      if (err instanceof BackendConnectionError) {
        setErrorState({
          message: err.message,
          isNetworkError: err.isNetworkError,
          endpoint: err.endpoint,
        });
      } else {
        setErrorState({
          message: 'Unexpected error submitting transaction for analysis.',
          isNetworkError: false,
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.015em] text-[#202938]">
            Transaction Analysis
          </h1>
          <p className="text-[13px] text-[#6B7280] mt-1">
            Evaluate an individual transaction across all 13 model features and inspect factor contributions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setForm(DEFAULT_TRANSACTION_INPUT);
              setResult(null);
              setErrorState(null);
            }}
            className="px-3 py-1.5 text-[12px] font-medium text-[#202938] bg-[#FFFFFF] hover:bg-[#F7F8FA] border border-[#E5E7EB] rounded-md transition-colors cursor-pointer"
          >
            Sample Normal
          </button>
          <button
            type="button"
            onClick={() => {
              setForm(SAMPLE_HIGH_RISK_INPUT);
              setResult(null);
              setErrorState(null);
            }}
            className="px-3 py-1.5 text-[12px] font-medium text-[#B7791F] bg-[#FFFFFF] hover:bg-[#FEF9EE] border border-[#E5E7EB] rounded-md transition-colors cursor-pointer"
          >
            Sample High-Risk
          </button>
          <button
            type="button"
            onClick={() => {
              setForm(DEFAULT_TRANSACTION_INPUT);
              setResult(null);
              setErrorState(null);
              setSubmittedPayload(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium text-[#6B7280] hover:text-[#202938] rounded-md hover:bg-[#FFFFFF] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Main Split: Form + Results */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-7 bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg p-5 space-y-5"
        >
          <div className="pb-3 border-b border-[#E5E7EB] flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-[#202938]">
              Transaction Details
            </h2>
            <span className="text-[12px] text-[#6B7280]">13 input features</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* amount */}
            <div>
              <label
                htmlFor="amount"
                className="block text-[12px] font-medium text-[#202938] mb-1.5"
              >
                Amount (USD)
              </label>
              <input
                id="amount"
                type="number"
                step="0.01"
                min="0"
                required
                value={form.amount}
                onChange={(e) => updateNumber('amount', e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            {/* transaction_hour */}
            <div>
              <label
                htmlFor="transaction_hour"
                className="block text-[12px] font-medium text-[#202938] mb-1.5"
              >
                Transaction Hour (0–23)
              </label>
              <input
                id="transaction_hour"
                type="number"
                min="0"
                max="23"
                step="1"
                required
                value={form.transaction_hour}
                onChange={(e) => updateNumber('transaction_hour', e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            {/* transaction_type */}
            <div>
              <label
                htmlFor="transaction_type"
                className="block text-[12px] font-medium text-[#202938] mb-1.5"
              >
                Transaction Type
              </label>
              <select
                id="transaction_type"
                value={form.transaction_type}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    transaction_type: e.target.value as TransactionType,
                  }))
                }
                className={INPUT_CLASS}
              >
                {TRANSACTION_TYPES.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* device_type */}
            <div>
              <label
                htmlFor="device_type"
                className="block text-[12px] font-medium text-[#202938] mb-1.5"
              >
                Device Type
              </label>
              <select
                id="device_type"
                value={form.device_type}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    device_type: e.target.value as DeviceType,
                  }))
                }
                className={INPUT_CLASS}
              >
                {DEVICE_TYPES.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* new_device */}
            <div>
              <span className="block text-[12px] font-medium text-[#202938] mb-1.5">
                New Device
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#F7F8FA] border border-[#E5E7EB] rounded-md">
                {([0, 1] as BinaryFlag[]).map((flag) => (
                  <button
                    key={flag}
                    type="button"
                    onClick={() => updateFlag('new_device', flag)}
                    className={`py-1.5 text-[12px] rounded transition-colors cursor-pointer ${
                      form.new_device === flag
                        ? 'bg-[#FFFFFF] text-[#315E91] font-medium border border-[#E5E7EB]'
                        : 'text-[#6B7280] hover:text-[#202938]'
                    }`}
                  >
                    {flag === 0 ? 'Known (0)' : 'New (1)'}
                  </button>
                ))}
              </div>
            </div>

            {/* international_transaction */}
            <div>
              <span className="block text-[12px] font-medium text-[#202938] mb-1.5">
                International Transaction
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#F7F8FA] border border-[#E5E7EB] rounded-md">
                {([0, 1] as BinaryFlag[]).map((flag) => (
                  <button
                    key={flag}
                    type="button"
                    onClick={() => updateFlag('international_transaction', flag)}
                    className={`py-1.5 text-[12px] rounded transition-colors cursor-pointer ${
                      form.international_transaction === flag
                        ? 'bg-[#FFFFFF] text-[#315E91] font-medium border border-[#E5E7EB]'
                        : 'text-[#6B7280] hover:text-[#202938]'
                    }`}
                  >
                    {flag === 0 ? 'Domestic (0)' : 'International (1)'}
                  </button>
                ))}
              </div>
            </div>

            {/* failed_attempts */}
            <div>
              <label
                htmlFor="failed_attempts"
                className="block text-[12px] font-medium text-[#202938] mb-1.5"
              >
                Failed Attempts
              </label>
              <input
                id="failed_attempts"
                type="number"
                min="0"
                step="1"
                required
                value={form.failed_attempts}
                onChange={(e) => updateNumber('failed_attempts', e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            {/* transactions_last_1h */}
            <div>
              <label
                htmlFor="transactions_last_1h"
                className="block text-[12px] font-medium text-[#202938] mb-1.5"
              >
                Transactions (Last 1h)
              </label>
              <input
                id="transactions_last_1h"
                type="number"
                min="0"
                step="1"
                required
                value={form.transactions_last_1h}
                onChange={(e) => updateNumber('transactions_last_1h', e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            {/* location_risk */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="location_risk"
                  className="text-[12px] font-medium text-[#202938]"
                >
                  Location Risk (0–100)
                </label>
                <span className="text-[12px] font-medium text-[#315E91] tabular-nums">
                  {form.location_risk.toFixed(1)}
                </span>
              </div>
              <input
                id="location_risk"
                type="range"
                min="0"
                max="100"
                step="0.5"
                value={form.location_risk}
                onChange={(e) => updateNumber('location_risk', e.target.value)}
                className="w-full accent-[#315E91] cursor-pointer"
              />
            </div>

            {/* merchant_risk */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="merchant_risk"
                  className="text-[12px] font-medium text-[#202938]"
                >
                  Merchant Risk (0–100)
                </label>
                <span className="text-[12px] font-medium text-[#315E91] tabular-nums">
                  {form.merchant_risk.toFixed(1)}
                </span>
              </div>
              <input
                id="merchant_risk"
                type="range"
                min="0"
                max="100"
                step="0.5"
                value={form.merchant_risk}
                onChange={(e) => updateNumber('merchant_risk', e.target.value)}
                className="w-full accent-[#315E91] cursor-pointer"
              />
            </div>

            {/* account_age_days */}
            <div>
              <label
                htmlFor="account_age_days"
                className="block text-[12px] font-medium text-[#202938] mb-1.5"
              >
                Account Age (Days)
              </label>
              <input
                id="account_age_days"
                type="number"
                min="0"
                step="1"
                required
                value={form.account_age_days}
                onChange={(e) => updateNumber('account_age_days', e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            {/* previous_transactions */}
            <div>
              <label
                htmlFor="previous_transactions"
                className="block text-[12px] font-medium text-[#202938] mb-1.5"
              >
                Previous Transactions
              </label>
              <input
                id="previous_transactions"
                type="number"
                min="0"
                step="1"
                required
                value={form.previous_transactions}
                onChange={(e) => updateNumber('previous_transactions', e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            {/* average_transaction_amount */}
            <div className="sm:col-span-2">
              <label
                htmlFor="average_transaction_amount"
                className="block text-[12px] font-medium text-[#202938] mb-1.5"
              >
                Average Transaction Amount (USD)
              </label>
              <input
                id="average_transaction_amount"
                type="number"
                min="0"
                step="0.01"
                required
                value={form.average_transaction_amount}
                onChange={(e) =>
                  updateNumber('average_transaction_amount', e.target.value)
                }
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#E5E7EB] flex items-center justify-between gap-4">
            <span className="text-[12px] text-[#6B7280] truncate">
              POST {backend.settings.baseUrl}/api/predict
            </span>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-4 py-2 text-[13px] font-medium text-[#FFFFFF] bg-[#315E91] hover:bg-[#284E79] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Analyzing...</span>
                </>
              ) : (
                <>
                  <ScanSearch className="w-4 h-4" />
                  <span>Analyze Transaction</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Results Panel (5 cols) */}
        <div className="xl:col-span-5 space-y-5">
          <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg p-5">
            <div className="pb-3 border-b border-[#E5E7EB] flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-[#202938]">
                Analysis Result
              </h2>
              <span className="text-[12px] text-[#6B7280]">
                {result
                  ? 'Live Response'
                  : errorState
                    ? 'Unavailable'
                    : 'Ready'}
              </span>
            </div>

            {submitting && (
              <div className="py-10 flex flex-col items-center text-center">
                <Loader2 className="w-5 h-5 text-[#315E91] animate-spin mb-2.5" />
                <p className="text-[13px] font-medium text-[#202938]">
                  Running model inference...
                </p>
                <p className="text-[12px] text-[#6B7280] mt-1">
                  POST {backend.settings.baseUrl}/api/predict
                </p>
              </div>
            )}

            {!submitting && result && (
              <div className="pt-4 space-y-4">
                <div
                  className={`p-4 rounded-md border flex items-center justify-between gap-3 ${
                    result.prediction === 1
                      ? 'bg-[#FDF2F2] border-[#F3D2D2]'
                      : 'bg-[#F1F8F5] border-[#CBE6D9]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    {result.prediction === 1 ? (
                      <ShieldAlert className="w-5 h-5 text-[#C44545] shrink-0" />
                    ) : (
                      <ShieldCheck className="w-5 h-5 text-[#27845B] shrink-0" />
                    )}
                    <div>
                      <div className="text-[12px] text-[#6B7280]">Prediction</div>
                      <div className="mt-0.5">
                        <PredictionLabel prediction={result.prediction} />
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[12px] text-[#6B7280]">Fraud Probability</div>
                    <div className="text-[20px] font-semibold text-[#202938] tabular-nums">
                      {(result.fraud_probability * 100).toFixed(1)}%
                    </div>
                  </div>
                </div>

                <dl className="divide-y divide-[#E5E7EB] text-[13px]">
                  <div className="py-2.5 flex items-center justify-between">
                    <dt className="text-[#6B7280]">Risk Classification</dt>
                    <dd>
                      <RiskIndicator level={result.risk_level} />
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between">
                    <dt className="text-[#6B7280]">Transaction ID</dt>
                    <dd className="font-mono text-[12px] text-[#202938]">
                      {result.transaction_id}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between">
                    <dt className="text-[#6B7280]">Amount</dt>
                    <dd className="text-[#202938] tabular-nums">
                      ${form.amount.toFixed(2)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between">
                    <dt className="text-[#6B7280]">Channel / Device</dt>
                    <dd className="text-[#202938]">
                      {form.transaction_type} · {form.device_type}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between">
                    <dt className="text-[#6B7280]">Location / Merchant Risk</dt>
                    <dd className="text-[#202938] tabular-nums">
                      {form.location_risk.toFixed(1)} / {form.merchant_risk.toFixed(1)}
                    </dd>
                  </div>
                  {result.model_version && (
                    <div className="py-2.5 flex items-center justify-between">
                      <dt className="text-[#6B7280]">Model / Latency</dt>
                      <dd className="text-[#6B7280] tabular-nums">
                        {result.model_version}
                        {result.inference_time_ms !== undefined
                          ? ` · ${result.inference_time_ms.toFixed(1)}ms`
                          : ''}
                      </dd>
                    </div>
                  )}
                </dl>
              </div>
            )}

            {!submitting && !result && errorState && (
              <div className="pt-4 space-y-4">
                <div className="p-4 rounded-md bg-[#FEF9EE] border border-[#F3E2BA] space-y-2">
                  <div className="flex items-center gap-2 text-[13px] font-medium text-[#B7791F]">
                    {errorState.isNetworkError ? (
                      <ServerOff className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span>
                      {errorState.isNetworkError
                        ? 'FastAPI Backend Not Connected'
                        : 'Prediction Request Failed'}
                    </span>
                  </div>
                  <p className="text-[12px] text-[#202938] leading-relaxed">
                    {errorState.message}
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('settings')}
                    className="text-[12px] font-medium text-[#315E91] hover:underline cursor-pointer"
                  >
                    Configure Backend in Settings
                  </button>
                </div>

                {submittedPayload && (
                  <div>
                    <div className="text-[12px] font-medium text-[#6B7280] mb-1.5">
                      Request Payload
                    </div>
                    <pre className="p-3 rounded-md bg-[#F7F8FA] border border-[#E5E7EB] text-[12px] font-mono text-[#202938] overflow-x-auto leading-relaxed">
                      {JSON.stringify(submittedPayload, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            )}

            {!submitting && !result && !errorState && (
              <div className="py-8 text-center space-y-3">
                <p className="text-[13px] text-[#6B7280] max-w-xs mx-auto leading-relaxed">
                  Submit the form to obtain the model prediction, fraud probability, risk classification, and contributing factors.
                </p>
                <div className="pt-3 border-t border-[#E5E7EB] text-left text-[12px] text-[#6B7280] space-y-1.5">
                  <div className="flex justify-between">
                    <span>Prediction</span>
                    <span>—</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Fraud Probability</span>
                    <span>—</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Risk Classification</span>
                    <span>—</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {!submitting && result && (
            <ExplainabilityPanel explanation={result.explanation} />
          )}
        </div>
      </div>
    </div>
  );
}
