import { ArrowUpRight } from 'lucide-react';
import type { NavPage, TransactionRecord } from '../../types/fraud';
import { RiskIndicator } from '../common/RiskIndicator';

interface RecentAlertsListProps {
  alerts: TransactionRecord[];
  highRiskCount?: number;
  onInspect: (record: TransactionRecord) => void;
  onNavigate: (page: NavPage) => void;
}

export function RecentAlertsList({
  alerts,
  highRiskCount,
  onInspect,
  onNavigate,
}: RecentAlertsListProps) {
  return (
    <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg p-5 flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#E5E7EB]">
          <div>
            <h2 className="text-[15px] font-semibold text-[#202938]">
              High-Risk Alerts
            </h2>
            {highRiskCount !== undefined && (
              <p className="text-[12px] text-[#6B7280] mt-0.5 tabular-nums">
                {highRiskCount.toLocaleString()} High or Critical transactions
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="inline-flex items-center gap-1 text-[12px] font-medium text-[#315E91] hover:text-[#202938] cursor-pointer"
          >
            <span>View All</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {alerts.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-[13px] text-[#6B7280]">
              No high-risk alerts recorded in this window.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#E5E7EB] mt-1">
            {alerts.map((item) => (
              <button
                key={item.transaction_id}
                type="button"
                onClick={() => onInspect(item)}
                className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F7F8FA] -mx-2 px-2 rounded transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-[13px]">
                    <span className="font-mono font-medium text-[#202938] truncate">
                      {item.transaction_id}
                    </span>
                    <span className="text-[#D1D5DB]" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-[#6B7280] truncate">
                      {item.transaction_type}
                    </span>
                  </div>
                  <div className="text-[12px] text-[#6B7280] mt-0.5 tabular-nums">
                    ${item.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })} ·{' '}
                    {(item.fraud_probability * 100).toFixed(1)}% probability
                  </div>
                </div>
                <div className="shrink-0">
                  <RiskIndicator level={item.risk_level} />
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
