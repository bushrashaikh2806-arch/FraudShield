import { useEffect } from 'react';
import { ArrowRight, X } from 'lucide-react';
import type { TransactionFeatures, TransactionRecord } from '../../types/fraud';
import { PredictionLabel, RiskIndicator } from '../common/RiskIndicator';
import { ExplainabilityPanel } from './ExplainabilityPanel';

interface TransactionDetailDrawerProps {
  record: TransactionRecord | null;
  onClose: () => void;
  onAnalyzeInForm: (features: TransactionFeatures) => void;
}

export function TransactionDetailDrawer({
  record,
  onClose,
  onAnalyzeInForm,
}: TransactionDetailDrawerProps) {
  useEffect(() => {
    if (!record) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [record, onClose]);

  if (!record) return null;

  const featureEntries: Array<[string, string | number]> = [
    ['amount', `$${record.amount.toFixed(2)}`],
    ['transaction_hour', `${record.transaction_hour}:00`],
    ['transaction_type', record.transaction_type],
    ['device_type', record.device_type],
    ['new_device', record.new_device],
    ['failed_attempts', record.failed_attempts],
    ['location_risk', `${record.location_risk.toFixed(1)} / 100`],
    ['merchant_risk', `${record.merchant_risk.toFixed(1)} / 100`],
    ['account_age_days', record.account_age_days],
    ['previous_transactions', record.previous_transactions],
    ['average_transaction_amount', `$${record.average_transaction_amount.toFixed(2)}`],
    ['transactions_last_1h', record.transactions_last_1h],
    ['international_transaction', record.international_transaction],
  ];

  const handleLoadIntoAnalysis = () => {
    onAnalyzeInForm({
      amount: record.amount,
      transaction_hour: record.transaction_hour,
      transaction_type: record.transaction_type,
      device_type: record.device_type,
      new_device: record.new_device,
      failed_attempts: record.failed_attempts,
      location_risk: record.location_risk,
      merchant_risk: record.merchant_risk,
      account_age_days: record.account_age_days,
      previous_transactions: record.previous_transactions,
      average_transaction_amount: record.average_transaction_amount,
      transactions_last_1h: record.transactions_last_1h,
      international_transaction: record.international_transaction,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#202938]/30"
      role="dialog"
      aria-modal="true"
      aria-label={`Transaction details for ${record.transaction_id}`}
    >
      <div className="w-full max-w-lg bg-[#FFFFFF] border-l border-[#E5E7EB] h-full flex flex-col">
        <div className="h-14 px-5 border-b border-[#E5E7EB] flex items-center justify-between shrink-0">
          <div className="min-w-0">
            <p className="text-[11px] text-[#6B7280]">Transaction Record</p>
            <h2 className="text-[14px] font-mono font-semibold text-[#202938] truncate">
              {record.transaction_id}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#6B7280] hover:text-[#202938] rounded hover:bg-[#F7F8FA] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#315E91]"
            aria-label="Close transaction details"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-[#F7F8FA]">
          <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg p-4 grid grid-cols-2 gap-4">
            <div>
              <span className="text-[12px] text-[#6B7280]">Prediction</span>
              <div className="mt-1">
                <PredictionLabel prediction={record.prediction} />
              </div>
            </div>
            <div>
              <span className="text-[12px] text-[#6B7280]">Risk Level</span>
              <div className="mt-1">
                <RiskIndicator level={record.risk_level} />
              </div>
            </div>
            <div>
              <span className="text-[12px] text-[#6B7280]">Fraud Probability</span>
              <div className="mt-1 text-[14px] font-semibold text-[#202938] tabular-nums">
                {(record.fraud_probability * 100).toFixed(1)}%
              </div>
            </div>
            <div>
              <span className="text-[12px] text-[#6B7280]">Timestamp</span>
              <div className="mt-1 text-[12px] text-[#6B7280] tabular-nums">
                {new Date(record.timestamp).toLocaleString()}
              </div>
            </div>
          </div>

          <ExplainabilityPanel explanation={record.explanation} />

          <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg p-5">
            <h3 className="text-[13px] font-semibold text-[#202938] mb-3">
              Transaction Features (13 Fields)
            </h3>
            <dl className="divide-y divide-[#E5E7EB] border-t border-[#E5E7EB]">
              {featureEntries.map(([key, value]) => (
                <div
                  key={key}
                  className="py-2 flex items-center justify-between gap-4 text-[13px]"
                >
                  <dt className="font-mono text-[12px] text-[#6B7280]">{key}</dt>
                  <dd className="font-mono text-[12px] text-[#202938] tabular-nums">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        <div className="p-4 bg-[#FFFFFF] border-t border-[#E5E7EB] shrink-0">
          <button
            type="button"
            onClick={handleLoadIntoAnalysis}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 text-[13px] font-medium text-[#FFFFFF] bg-[#315E91] hover:bg-[#284E79] rounded-md transition-colors cursor-pointer"
          >
            <span>Open in Transaction Analysis</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
