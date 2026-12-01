import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Percent,
  RefreshCw,
  ScanSearch,
  ServerOff,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { DistributionChart } from '../components/charts/DistributionChart';
import { HourlyFraudTrendChart } from '../components/charts/HourlyFraudTrendChart';
import { RiskDistributionChart } from '../components/charts/RiskDistributionChart';
import { VolumeTrendChart } from '../components/charts/VolumeTrendChart';
import { EmptyState } from '../components/common/EmptyState';
import { PredictionLabel, RiskIndicator } from '../components/common/RiskIndicator';
import { MetricSkeletonGrid } from '../components/common/SkeletonLoader';
import { MetricCard } from '../components/dashboard/MetricCard';
import { ModelStatusPanel } from '../components/dashboard/ModelStatusPanel';
import { RecentAlertsList } from '../components/dashboard/RecentAlertsList';
import type { BackendState } from '../hooks/useBackendStatus';
import { fraudShieldApi } from '../services/api';
import type {
  AnalyticsFilters,
  AnalyticsSummary,
  NavPage,
  TransactionRecord,
} from '../types/fraud';

interface DashboardProps {
  backend: BackendState;
  liveTransactions: TransactionRecord[];
  onRefreshBackend: () => void;
  onNavigate: (page: NavPage) => void;
  onInspectTransaction: (record: TransactionRecord) => void;
}

const EMPTY_ANALYTICS: AnalyticsSummary = {
  source: 'live_api',
  total_transactions: 0,
  fraud_detected: 0,
  legitimate_transactions: 0,
  high_risk_transactions: 0,
  fraud_rate_percent: 0,
  volume_over_time: [],
  hourly_fraud_trend: [],
  risk_distribution: [
    { bucket: 'Low', count: 0, percentage: 0 },
    { bucket: 'Medium', count: 0, percentage: 0 },
    { bucket: 'High', count: 0, percentage: 0 },
    { bucket: 'Critical', count: 0, percentage: 0 },
  ],
  by_transaction_type: [],
  by_device_type: [],
  recent_suspicious_transactions: [],
  latest_activity: [],
};

export function Dashboard({
  backend,
  liveTransactions,
  onRefreshBackend,
  onNavigate,
  onInspectTransaction,
}: DashboardProps) {
  const [analytics, setAnalytics] = useState<AnalyticsSummary>(EMPTY_ANALYTICS);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [presetDays, setPresetDays] = useState<number | undefined>(undefined);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const hasActiveFilter = Boolean(presetDays || startDate || endDate);

  const buildFilters = useCallback((): AnalyticsFilters => {
    const f: AnalyticsFilters = {};
    if (startDate) f.start_date = startDate;
    if (endDate) f.end_date = endDate;
    if (!startDate && !endDate && presetDays) f.days = presetDays;
    return f;
  }, [presetDays, startDate, endDate]);

  const loadDashboardAnalytics = useCallback(async () => {
    if (backend.status !== 'connected') {
      setAnalytics(EMPTY_ANALYTICS);
      setLoadError(null);
      return;
    }

    setLoading(true);
    setLoadError(null);
    try {
      const liveData = await fraudShieldApi.getAnalytics(buildFilters());
      setAnalytics({ ...liveData, source: 'live_api' });
    } catch (err) {
      setAnalytics(EMPTY_ANALYTICS);
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Failed to load live analytics from FastAPI backend.'
      );
    } finally {
      setLoading(false);
    }
  }, [backend.status, buildFilters]);

  useEffect(() => {
    void loadDashboardAnalytics();
  }, [loadDashboardAnalytics, liveTransactions.length]);

  const handleSelectPreset = (days: number | undefined) => {
    setStartDate('');
    setEndDate('');
    setPresetDays(days);
  };

  const handleClearFilters = () => {
    setPresetDays(undefined);
    setStartDate('');
    setEndDate('');
  };

  const suspiciousTransactions =
    analytics.recent_suspicious_transactions ?? [];
  const latestActivity = analytics.latest_activity ?? [];
  const highRiskCount = analytics.high_risk_transactions ?? 0;

  return (
    <div className="space-y-6">
      {/* Page Header + Filter Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.015em] text-[#202938]">
            Overview
          </h1>
          <p className="text-[13px] text-[#6B7280] mt-1">
            Transaction fraud monitoring, detection rates, and recent model activity.
          </p>
        </div>

        {/* Date Filter & Refresh */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center bg-[#FFFFFF] border border-[#E5E7EB] rounded-md p-0.5">
            {(
              [
                { label: 'All Time', days: undefined },
                { label: '24h', days: 1 },
                { label: '7d', days: 7 },
                { label: '30d', days: 30 },
              ] as const
            ).map((preset) => {
              const active =
                !startDate && !endDate && presetDays === preset.days;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => handleSelectPreset(preset.days)}
                  className={`px-2.5 py-1 text-[12px] rounded transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#EEF3F8] text-[#315E91] font-medium'
                      : 'text-[#6B7280] hover:text-[#202938]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <input
            type="date"
            aria-label="Filter start date"
            value={startDate}
            onChange={(e) => {
              setPresetDays(undefined);
              setStartDate(e.target.value);
            }}
            className="px-2.5 py-1.5 bg-[#FFFFFF] border border-[#E5E7EB] focus:border-[#315E91] rounded-md text-[12px] text-[#202938] focus:outline-none"
          />

          <input
            type="date"
            aria-label="Filter end date"
            value={endDate}
            onChange={(e) => {
              setPresetDays(undefined);
              setEndDate(e.target.value);
            }}
            className="px-2.5 py-1.5 bg-[#FFFFFF] border border-[#E5E7EB] focus:border-[#315E91] rounded-md text-[12px] text-[#202938] focus:outline-none"
          />

          {hasActiveFilter && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="px-2.5 py-1.5 text-[12px] text-[#6B7280] hover:text-[#202938] bg-[#FFFFFF] border border-[#E5E7EB] rounded-md cursor-pointer"
            >
              Clear
            </button>
          )}

          <button
            type="button"
            disabled={loading || backend.status !== 'connected'}
            onClick={() => void loadDashboardAnalytics()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium text-[#202938] bg-[#FFFFFF] hover:bg-[#F7F8FA] disabled:opacity-50 border border-[#E5E7EB] rounded-md transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#6B7280] ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {loadError && (
        <div className="px-4 py-3 rounded-lg bg-[#FEF9EE] border border-[#F3E2BA] text-[13px] text-[#B7791F] flex items-center justify-between gap-3">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => void loadDashboardAnalytics()}
            className="inline-flex items-center gap-1.5 font-medium hover:underline shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Four Compact Metric Cards */}
      {loading ? (
        <MetricSkeletonGrid count={4} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            label="Total Transactions"
            value={analytics.total_transactions.toLocaleString()}
            caption={hasActiveFilter ? 'Filtered window' : 'Analyzed by backend'}
            icon={Activity}
          />
          <MetricCard
            label="Fraud Detected"
            value={analytics.fraud_detected.toLocaleString()}
            caption="Flagged as fraud"
            icon={ShieldAlert}
            tone="danger"
          />
          <MetricCard
            label="Legitimate Transactions"
            value={analytics.legitimate_transactions.toLocaleString()}
            caption="Cleared as legitimate"
            icon={ShieldCheck}
            tone="success"
          />
          <MetricCard
            label="Detection Rate"
            value={`${analytics.fraud_rate_percent.toFixed(2)}%`}
            caption="Share of analyzed volume"
            icon={Percent}
            tone="warning"
          />
        </div>
      )}

      {/* Empty State or Analytics Content */}
      {backend.status !== 'connected' ? (
        <EmptyState
          icon={ServerOff}
          tone="error"
          title="FastAPI Backend Disconnected"
          description="Live analytics require a connected Python FastAPI service. No synthetic placeholder metrics are displayed."
          actionLabel="Open Settings"
          onAction={() => onNavigate('settings')}
        />
      ) : !loading && analytics.total_transactions === 0 ? (
        <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg p-8 text-center space-y-4">
          <div className="w-9 h-9 rounded-md bg-[#F7F8FA] border border-[#E5E7EB] flex items-center justify-center mx-auto text-[#315E91]">
            <ScanSearch className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-[15px] font-semibold text-[#202938]">
              {hasActiveFilter
                ? 'No Analyzed Transactions in Selected Date Range'
                : 'No Transaction Analyses Recorded Yet'}
            </h2>
            <p className="text-[13px] text-[#6B7280] max-w-md mx-auto mt-1 leading-relaxed">
              {hasActiveFilter
                ? 'Adjust or clear your date filter to view previously analyzed transactions.'
                : 'Analyze an individual transaction or upload a CSV in Bulk Detection to populate charts and alerts.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {hasActiveFilter && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="px-3.5 py-2 text-[13px] font-medium text-[#202938] bg-[#FFFFFF] hover:bg-[#F7F8FA] border border-[#E5E7EB] rounded-md cursor-pointer"
              >
                Clear Date Filter
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('analysis')}
              className="px-3.5 py-2 text-[13px] font-medium text-[#FFFFFF] bg-[#315E91] hover:bg-[#284E79] rounded-md cursor-pointer"
            >
              Analyze Transaction
            </button>
            <button
              type="button"
              onClick={() => onNavigate('bulk')}
              className="px-3.5 py-2 text-[13px] font-medium text-[#202938] bg-[#FFFFFF] hover:bg-[#F7F8FA] border border-[#E5E7EB] rounded-md cursor-pointer"
            >
              Upload Bulk CSV
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Primary Charts: Transaction Activity + Fraud Distribution */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
            <div className="xl:col-span-2">
              <VolumeTrendChart data={analytics.volume_over_time} />
            </div>
            <DistributionChart
              fraudCount={analytics.fraud_detected}
              legitimateCount={analytics.legitimate_transactions}
            />
          </div>

          {/* Secondary Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <HourlyFraudTrendChart data={analytics.hourly_fraud_trend} />
            <RiskDistributionChart data={analytics.risk_distribution} />
          </div>

          {/* Recent Transactions & High-Risk Alerts */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-[15px] font-semibold text-[#202938]">
                    Recent Suspicious Transactions
                  </h2>
                  <p className="text-[12px] text-[#6B7280] mt-0.5">
                    Select a row to inspect contributing factors
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('history')}
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-[#315E91] hover:text-[#202938] shrink-0 cursor-pointer"
                >
                  <span>Full History</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {suspiciousTransactions.length === 0 ? (
                <div className="py-10 text-center text-[13px] text-[#6B7280]">
                  No suspicious or high-risk transactions found in the active window.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#E5E7EB] text-[12px] font-medium text-[#6B7280] bg-[#F7F8FA]">
                        <th className="py-2.5 px-4">Transaction ID</th>
                        <th className="py-2.5 px-4 text-right">Amount</th>
                        <th className="py-2.5 px-4">Type</th>
                        <th className="py-2.5 px-4">Risk</th>
                        <th className="py-2.5 px-4">Prediction</th>
                        <th className="py-2.5 px-4 text-right">Probability</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB] text-[13px]">
                      {suspiciousTransactions.map((tx) => (
                        <tr
                          key={tx.transaction_id}
                          onClick={() => onInspectTransaction(tx)}
                          className="hover:bg-[#F7F8FA] transition-colors cursor-pointer"
                        >
                          <td className="py-2.5 px-4 font-mono text-[12px] text-[#202938] whitespace-nowrap">
                            {tx.transaction_id}
                          </td>
                          <td className="py-2.5 px-4 text-right text-[#202938] tabular-nums whitespace-nowrap">
                            ${tx.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-2.5 px-4 text-[#6B7280] whitespace-nowrap">
                            {tx.transaction_type}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <RiskIndicator level={tx.risk_level} />
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <PredictionLabel prediction={tx.prediction} />
                          </td>
                          <td className="py-2.5 px-4 text-right text-[#202938] tabular-nums whitespace-nowrap">
                            {(tx.fraud_probability * 100).toFixed(1)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <RecentAlertsList
              alerts={suspiciousTransactions.slice(0, 4)}
              highRiskCount={highRiskCount}
              onInspect={onInspectTransaction}
              onNavigate={onNavigate}
            />
          </div>
        </>
      )}

      {/* Model Status + Latest Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ModelStatusPanel
          backend={backend}
          onRefresh={onRefreshBackend}
          onNavigate={onNavigate}
        />

        <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg p-5">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#E5E7EB]">
            <h2 className="text-[15px] font-semibold text-[#202938]">
              Latest Activity
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('analysis')}
              className="text-[12px] font-medium text-[#315E91] hover:text-[#202938] cursor-pointer"
            >
              New Analysis
            </button>
          </div>

          {latestActivity.length === 0 ? (
            <div className="py-10 text-center text-[13px] text-[#6B7280]">
              No recent live activity recorded for the selected window.
            </div>
          ) : (
            <div className="divide-y divide-[#E5E7EB] mt-1">
              {latestActivity.map((item) => (
                <button
                  key={item.transaction_id}
                  type="button"
                  onClick={() => onInspectTransaction(item)}
                  className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F7F8FA] -mx-2 px-2 rounded transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-[13px]">
                      <span className="font-mono text-[12px] text-[#202938] truncate">
                        {item.transaction_id}
                      </span>
                      <span className="text-[#D1D5DB]" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-[#202938] tabular-nums">
                        ${item.amount.toFixed(2)}
                      </span>
                    </div>
                    <div className="text-[12px] text-[#6B7280] mt-0.5 tabular-nums">
                      {new Date(item.timestamp).toLocaleString()} ·{' '}
                      {(item.fraud_probability * 100).toFixed(1)}% probability
                    </div>
                  </div>
                  <div className="shrink-0">
                    <PredictionLabel prediction={item.prediction} />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
