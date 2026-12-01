import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Cpu, RefreshCw, ServerOff } from 'lucide-react';
import { EmptyState } from '../components/common/EmptyState';
import { MetricSkeletonGrid, TableSkeleton } from '../components/common/SkeletonLoader';
import type { BackendState } from '../hooks/useBackendStatus';
import { fraudShieldApi } from '../services/api';
import type { ModelMetricsResponse, NavPage } from '../types/fraud';

interface ModelInfoProps {
  backend: BackendState;
  onNavigate: (page: NavPage) => void;
}

export function ModelInfo({ backend, onNavigate }: ModelInfoProps) {
  const [metrics, setMetrics] = useState<ModelMetricsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadMetrics = useCallback(async () => {
    if (backend.status !== 'connected') {
      setMetrics(null);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await fraudShieldApi.getModelMetrics();
      setMetrics(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load model metrics from backend.'
      );
    } finally {
      setLoading(false);
    }
  }, [backend.status]);

  useEffect(() => {
    void loadMetrics();
  }, [loadMetrics]);

  if (backend.status !== 'connected') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.015em] text-[#202938]">
            Model Information
          </h1>
          <p className="text-[13px] text-[#6B7280] mt-1">
            Trained artifact specifications, validation benchmarks, and threshold settings.
          </p>
        </div>
        <EmptyState
          icon={ServerOff}
          tone="error"
          title="FastAPI Backend Disconnected"
          description="Model metrics are loaded directly from saved backend training artifacts without placeholder values."
          actionLabel="Open Settings"
          onAction={() => onNavigate('settings')}
        />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.015em] text-[#202938]">
            Model Information
          </h1>
          <p className="text-[13px] text-[#6B7280] mt-1">
            Trained artifact specifications, validation benchmarks, and threshold settings.
          </p>
        </div>
        <MetricSkeletonGrid count={4} />
        <TableSkeleton rows={6} />
      </div>
    );
  }

  if (error || !metrics) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.015em] text-[#202938]">
            Model Information
          </h1>
        </div>
        <EmptyState
          icon={Cpu}
          tone="error"
          title="Model Metrics Unavailable"
          description={error || 'No saved model metadata artifact was returned by /api/model/metrics.'}
          actionLabel="Retry"
          onAction={() => void loadMetrics()}
        />
      </div>
    );
  }

  const cm = metrics.validation_metrics.confusion_matrix;
  const tn = cm?.[0]?.[0] ?? 0;
  const fp = cm?.[0]?.[1] ?? 0;
  const fn = cm?.[1]?.[0] ?? 0;
  const tp = cm?.[1]?.[1] ?? 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.015em] text-[#202938]">
            Model Information
          </h1>
          <p className="text-[13px] text-[#6B7280] mt-1">
            Active artifact {metrics.model_name} ({metrics.model_version}) · Trained{' '}
            {new Date(metrics.trained_at).toLocaleString()}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadMetrics()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium text-[#202938] bg-[#FFFFFF] hover:bg-[#F7F8FA] border border-[#E5E7EB] rounded-md shrink-0 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5 text-[#6B7280]" />
          <span>Refresh</span>
        </button>
      </div>

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg px-4 py-4">
          <div className="text-[12px] font-medium text-[#6B7280]">Selected Model</div>
          <div className="mt-2 text-[20px] font-semibold text-[#202938]">
            {metrics.model_name}
          </div>
          <div className="mt-1 text-[12px] text-[#6B7280]">
            {metrics.model_version} · scikit-learn {metrics.scikit_learn_version}
          </div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg px-4 py-4">
          <div className="text-[12px] font-medium text-[#6B7280]">Dataset Size</div>
          <div className="mt-2 text-[20px] font-semibold text-[#202938] tabular-nums">
            {metrics.dataset_rows.toLocaleString()} rows
          </div>
          <div className="mt-1 text-[12px] text-[#6B7280] tabular-nums">
            {metrics.train_split_rows.toLocaleString()} train ·{' '}
            {metrics.val_split_rows.toLocaleString()} val
          </div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg px-4 py-4">
          <div className="text-[12px] font-medium text-[#6B7280]">Decision Threshold</div>
          <div className="mt-2 text-[20px] font-semibold text-[#315E91] tabular-nums">
            {metrics.selected_threshold.toFixed(4)}
          </div>
          <div className="mt-1 text-[12px] text-[#6B7280]">
            5-fold CV out-of-fold F1 tuned
          </div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg px-4 py-4">
          <div className="text-[12px] font-medium text-[#6B7280]">Environment</div>
          <div className="mt-2 text-[15px] font-semibold text-[#202938] tabular-nums">
            Python {metrics.python_version}
          </div>
          <div className="mt-1 text-[12px] text-[#6B7280] tabular-nums">
            Random seed {metrics.random_state}
          </div>
        </div>
      </div>

      {/* Holdout Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {[
          { label: 'Validation F1', val: metrics.validation_metrics.f1, accent: 'text-[#315E91]' },
          { label: 'Precision', val: metrics.validation_metrics.precision, accent: 'text-[#202938]' },
          { label: 'Recall', val: metrics.validation_metrics.recall, accent: 'text-[#27845B]' },
          { label: 'ROC-AUC', val: metrics.validation_metrics.roc_auc, accent: 'text-[#202938]' },
          { label: 'PR-AUC', val: metrics.validation_metrics.pr_auc, accent: 'text-[#202938]' },
        ].map((item) => (
          <div
            key={item.label}
            className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg p-4"
          >
            <div className="text-[12px] text-[#6B7280]">{item.label}</div>
            <div
              className={`mt-1.5 text-[20px] font-semibold tabular-nums ${item.accent}`}
            >
              {item.val.toFixed(4)}
            </div>
          </div>
        ))}
      </div>

      {/* Confusion Matrix & Schema */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
            <h2 className="text-[15px] font-semibold text-[#202938]">
              Holdout Confusion Matrix ({metrics.val_split_rows} rows)
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="p-4 rounded-md bg-[#F1F8F5] border border-[#CBE6D9]">
              <div className="text-[12px] text-[#6B7280]">True Negative (0 → 0)</div>
              <div className="mt-1 text-[20px] font-semibold text-[#27845B] tabular-nums">
                {tn.toLocaleString()}
              </div>
            </div>
            <div className="p-4 rounded-md bg-[#FEF9EE] border border-[#F3E2BA]">
              <div className="text-[12px] text-[#6B7280]">False Positive (0 → 1)</div>
              <div className="mt-1 text-[20px] font-semibold text-[#B7791F] tabular-nums">
                {fp.toLocaleString()}
              </div>
            </div>
            <div className="p-4 rounded-md bg-[#FDF2F2] border border-[#F3D2D2]">
              <div className="text-[12px] text-[#6B7280]">False Negative (1 → 0)</div>
              <div className="mt-1 text-[20px] font-semibold text-[#C44545] tabular-nums">
                {fn.toLocaleString()}
              </div>
            </div>
            <div className="p-4 rounded-md bg-[#EEF3F8] border border-[#D2DFEC]">
              <div className="text-[12px] text-[#6B7280]">True Positive (1 → 1)</div>
              <div className="mt-1 text-[20px] font-semibold text-[#315E91] tabular-nums">
                {tp.toLocaleString()}
              </div>
            </div>
          </div>

          <div className="text-[12px] text-[#6B7280] flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E5E7EB] tabular-nums">
            <span>CV OOF F1: {metrics.validation_metrics.cv_oof_f1.toFixed(4)}</span>
            <span>CV ROC-AUC: {metrics.validation_metrics.cv_roc_auc.toFixed(4)}</span>
            <span>CV PR-AUC: {metrics.validation_metrics.cv_pr_auc.toFixed(4)}</span>
          </div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg p-5 space-y-4">
          <div className="border-b border-[#E5E7EB] pb-3">
            <h2 className="text-[15px] font-semibold text-[#202938]">
              Feature Schema &amp; Risk Thresholds
            </h2>
          </div>

          <div className="space-y-4 text-[13px]">
            <div>
              <div className="text-[12px] text-[#6B7280] mb-2">
                Probability Risk Tiers
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[12px]">
                <div className="p-2.5 rounded-md bg-[#F7F8FA] border border-[#E5E7EB]">
                  <span className="font-medium text-[#27845B]">Low</span>
                  <div className="text-[#6B7280] mt-0.5 tabular-nums">
                    &lt; {metrics.risk_thresholds.low_max}
                  </div>
                </div>
                <div className="p-2.5 rounded-md bg-[#F7F8FA] border border-[#E5E7EB]">
                  <span className="font-medium text-[#315E91]">Medium</span>
                  <div className="text-[#6B7280] mt-0.5 tabular-nums">
                    &lt; {metrics.risk_thresholds.medium_max}
                  </div>
                </div>
                <div className="p-2.5 rounded-md bg-[#F7F8FA] border border-[#E5E7EB]">
                  <span className="font-medium text-[#B7791F]">High</span>
                  <div className="text-[#6B7280] mt-0.5 tabular-nums">
                    &lt; {metrics.risk_thresholds.high_max}
                  </div>
                </div>
                <div className="p-2.5 rounded-md bg-[#F7F8FA] border border-[#E5E7EB]">
                  <span className="font-medium text-[#C44545]">Critical</span>
                  <div className="text-[#6B7280] mt-0.5 tabular-nums">
                    &ge; {metrics.risk_thresholds.high_max}
                  </div>
                </div>
              </div>
            </div>

            <div>
              <div className="text-[12px] text-[#6B7280] mb-2">
                Input Features ({metrics.features.length} columns · Excluded:{' '}
                {metrics.excluded_columns.join(', ')})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {metrics.features.map((feat) => (
                  <span
                    key={feat}
                    className="px-2 py-1 rounded bg-[#F7F8FA] border border-[#E5E7EB] font-mono text-[11px] text-[#202938]"
                  >
                    {feat}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Candidate Comparison Table */}
      <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E7EB]">
          <h2 className="text-[15px] font-semibold text-[#202938]">
            Evaluated Candidate Models
          </h2>
          <p className="text-[12px] text-[#6B7280] mt-0.5">
            Holdout validation metrics with thresholds tuned via 5-fold CV out-of-fold F1.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E5E7EB] text-[12px] font-medium text-[#6B7280] bg-[#F7F8FA]">
                <th className="py-2.5 px-4">Model</th>
                <th className="py-2.5 px-4 text-right">Threshold</th>
                <th className="py-2.5 px-4 text-right">Val F1</th>
                <th className="py-2.5 px-4 text-right">Precision</th>
                <th className="py-2.5 px-4 text-right">Recall</th>
                <th className="py-2.5 px-4 text-right">ROC-AUC</th>
                <th className="py-2.5 px-4 text-right">PR-AUC</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] text-[13px]">
              {metrics.model_comparison.map((row) => {
                const isSelected = row.model_name === metrics.model_name;
                return (
                  <tr
                    key={row.model_name}
                    className={isSelected ? 'bg-[#EEF3F8]/60' : 'hover:bg-[#F7F8FA]'}
                  >
                    <td className="py-2.5 px-4 text-[#202938] whitespace-nowrap">
                      <span className="inline-flex items-center gap-2">
                        {isSelected && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#315E91] shrink-0" />
                        )}
                        <span className={isSelected ? 'font-semibold text-[#315E91]' : ''}>
                          {row.model_name}
                        </span>
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right text-[#6B7280] tabular-nums">
                      {row.selected_threshold.toFixed(3)}
                    </td>
                    <td className="py-2.5 px-4 text-right text-[#202938] font-semibold tabular-nums">
                      {row.val_f1.toFixed(4)}
                    </td>
                    <td className="py-2.5 px-4 text-right text-[#6B7280] tabular-nums">
                      {row.val_precision.toFixed(4)}
                    </td>
                    <td className="py-2.5 px-4 text-right text-[#6B7280] tabular-nums">
                      {row.val_recall.toFixed(4)}
                    </td>
                    <td className="py-2.5 px-4 text-right text-[#6B7280] tabular-nums">
                      {row.val_roc_auc.toFixed(4)}
                    </td>
                    <td className="py-2.5 px-4 text-right text-[#6B7280] tabular-nums">
                      {row.val_pr_auc.toFixed(4)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
