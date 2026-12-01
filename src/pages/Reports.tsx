import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, FileText, RefreshCw, ServerOff } from 'lucide-react';
import { RiskDistributionChart } from '../components/charts/RiskDistributionChart';
import { EmptyState } from '../components/common/EmptyState';
import { TableSkeleton } from '../components/common/SkeletonLoader';
import type { BackendState } from '../hooks/useBackendStatus';
import { fraudShieldApi } from '../services/api';
import type { AnalyticsSummary, NavPage } from '../types/fraud';

interface ReportsProps {
  backend: BackendState;
  onNavigate?: (page: NavPage) => void;
}

export function Reports({ backend, onNavigate }: ReportsProps) {
  const [reportData, setReportData] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(false);

  const loadReport = useCallback(async () => {
    if (backend.status !== 'connected') {
      setReportData(null);
      return;
    }
    setLoading(true);
    try {
      const res = await fraudShieldApi.getAnalytics();
      setReportData({ ...res, source: 'live_api' });
    } catch {
      setReportData(null);
    } finally {
      setLoading(false);
    }
  }, [backend.status]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const handleExportReport = (format: 'json' | 'csv') => {
    if (!reportData) return;

    if (format === 'json') {
      const payload = {
        generated_at: new Date().toISOString(),
        data_origin: 'live_api',
        note: 'Live report retrieved from FastAPI backend.',
        summary: reportData,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'fraudshield_report_live.json';
      a.click();
      URL.revokeObjectURL(url);
      return;
    }

    const lines = [
      'section,category,total,fraud,legitimate,rate_or_avg',
      ...reportData.by_transaction_type.map(
        (row) =>
          `transaction_type,${row.type},${row.total},${row.fraud},${row.legitimate},${row.avg_amount}`
      ),
      ...reportData.by_device_type.map(
        (row) =>
          `device_type,${row.device},${row.total},${row.fraud},${row.total - row.fraud},${row.rate_percent}%`
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'fraudshield_report_live.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (backend.status !== 'connected') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.015em] text-[#202938]">
            Reports
          </h1>
          <p className="text-[13px] text-[#6B7280] mt-1">
            Channel, device, and risk-tier summaries generated from analyzed transactions.
          </p>
        </div>
        <EmptyState
          icon={ServerOff}
          tone="error"
          title="FastAPI Backend Disconnected"
          description="Connect the Python FastAPI service in Settings to generate exportable fraud intelligence reports."
          actionLabel={onNavigate ? 'Open Settings' : undefined}
          onAction={onNavigate ? () => onNavigate('settings') : undefined}
        />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.015em] text-[#202938]">
            Reports
          </h1>
          <p className="text-[13px] text-[#6B7280] mt-1">
            Channel, device, and risk-tier summaries generated from analyzed transactions.
          </p>
        </div>
        <TableSkeleton rows={6} />
      </div>
    );
  }

  if (!reportData || reportData.total_transactions === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.015em] text-[#202938]">
            Reports
          </h1>
          <p className="text-[13px] text-[#6B7280] mt-1">
            Channel, device, and risk-tier summaries generated from analyzed transactions.
          </p>
        </div>
        <EmptyState
          icon={FileText}
          title="No Analysis Data to Report"
          description="Submit transactions in Transaction Analysis or process a CSV in Bulk Detection to generate channel, device, and risk-tier reports."
          actionLabel={onNavigate ? 'Analyze Transaction' : undefined}
          onAction={onNavigate ? () => onNavigate('analysis') : undefined}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Exports */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.015em] text-[#202938]">
            Reports
          </h1>
          <p className="text-[13px] text-[#6B7280] mt-1 tabular-nums">
            {reportData.total_transactions.toLocaleString()} transactions ·{' '}
            {reportData.fraud_detected.toLocaleString()} flagged fraud ·{' '}
            {reportData.fraud_rate_percent.toFixed(2)}% detection rate
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadReport()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium text-[#202938] bg-[#FFFFFF] hover:bg-[#F7F8FA] border border-[#E5E7EB] rounded-md cursor-pointer"
            aria-label="Refresh report data"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#6B7280]" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => handleExportReport('csv')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium text-[#202938] bg-[#FFFFFF] hover:bg-[#F7F8FA] border border-[#E5E7EB] rounded-md transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#6B7280]" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => handleExportReport('json')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12px] font-medium text-[#FFFFFF] bg-[#315E91] hover:bg-[#284E79] rounded-md transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON</span>
          </button>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <RiskDistributionChart data={reportData.risk_distribution} />

        <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg p-5">
          <div className="mb-4">
            <h2 className="text-[15px] font-semibold text-[#202938]">
              Fraud by Transaction Type
            </h2>
            <p className="text-[12px] text-[#6B7280] mt-0.5">
              Flagged count across payment channels
            </p>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={reportData.by_transaction_type}
                margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                <XAxis
                  dataKey="type"
                  stroke="#E5E7EB"
                  tick={{ fill: '#6B7280', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  stroke="#E5E7EB"
                  tick={{ fill: '#6B7280', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E5E7EB',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#202938',
                    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.06)',
                  }}
                />
                <Bar
                  dataKey="fraud"
                  name="Fraud"
                  fill="#C44545"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={40}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Breakdown Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E5E7EB]">
            <h3 className="text-[15px] font-semibold text-[#202938]">
              By Transaction Type
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-[12px] font-medium text-[#6B7280] bg-[#F7F8FA]">
                  <th className="py-2.5 px-4">Type</th>
                  <th className="py-2.5 px-4 text-right">Total</th>
                  <th className="py-2.5 px-4 text-right">Fraud</th>
                  <th className="py-2.5 px-4 text-right">Avg Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] text-[13px]">
                {reportData.by_transaction_type.map((row) => (
                  <tr key={row.type}>
                    <td className="py-2.5 px-4 font-medium text-[#202938]">
                      {row.type}
                    </td>
                    <td className="py-2.5 px-4 text-right text-[#6B7280] tabular-nums">
                      {row.total.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-right text-[#C44545] tabular-nums">
                      {row.fraud.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-right text-[#202938] tabular-nums">
                      ${row.avg_amount.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E5E7EB]">
            <h3 className="text-[15px] font-semibold text-[#202938]">
              By Device Type
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-[12px] font-medium text-[#6B7280] bg-[#F7F8FA]">
                  <th className="py-2.5 px-4">Device</th>
                  <th className="py-2.5 px-4 text-right">Total</th>
                  <th className="py-2.5 px-4 text-right">Fraud</th>
                  <th className="py-2.5 px-4 text-right">Fraud Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] text-[13px]">
                {reportData.by_device_type.map((row) => (
                  <tr key={row.device}>
                    <td className="py-2.5 px-4 font-medium text-[#202938]">
                      {row.device}
                    </td>
                    <td className="py-2.5 px-4 text-right text-[#6B7280] tabular-nums">
                      {row.total.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-right text-[#C44545] tabular-nums">
                      {row.fraud.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-right text-[#315E91] tabular-nums">
                      {row.rate_percent.toFixed(2)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
