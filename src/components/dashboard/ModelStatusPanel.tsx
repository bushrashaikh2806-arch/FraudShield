import { RefreshCw } from 'lucide-react';
import type { BackendState } from '../../hooks/useBackendStatus';
import type { NavPage } from '../../types/fraud';

interface ModelStatusPanelProps {
  backend: BackendState;
  onRefresh: () => void;
  onNavigate: (page: NavPage) => void;
}

export function ModelStatusPanel({
  backend,
  onRefresh,
  onNavigate,
}: ModelStatusPanelProps) {
  const isConnected = backend.status === 'connected';
  const modelLoaded = Boolean(backend.health?.model_loaded);

  return (
    <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg p-5 flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#E5E7EB]">
          <h2 className="text-[15px] font-semibold text-[#202938]">
            Model Status
          </h2>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 text-[12px] text-[#6B7280] hover:text-[#202938] transition-colors cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${
                backend.status === 'checking' ? 'animate-spin' : ''
              }`}
            />
            <span>Verify</span>
          </button>
        </div>

        <dl className="mt-3.5 space-y-2.5 text-[13px]">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-[#6B7280]">FastAPI Service</dt>
            <dd
              className={`font-medium ${
                isConnected ? 'text-[#27845B]' : 'text-[#B7791F]'
              }`}
            >
              {isConnected ? 'Connected' : 'Offline'}
            </dd>
          </div>

          <div className="flex items-center justify-between gap-4">
            <dt className="text-[#6B7280]">Active Model</dt>
            <dd className="text-[#202938] font-medium tabular-nums">
              {isConnected && modelLoaded
                ? `${backend.health?.model_name || 'Loaded'}${
                    backend.health?.selected_threshold !== undefined
                      ? ` (thr ${backend.health.selected_threshold.toFixed(2)})`
                      : ''
                  }`
                : 'Awaiting Connection'}
            </dd>
          </div>

          <div className="flex items-center justify-between gap-4">
            <dt className="text-[#6B7280]">Schema</dt>
            <dd className="text-[#202938] tabular-nums">
              13 features · binary target
            </dd>
          </div>

          <div className="flex items-center justify-between gap-4">
            <dt className="text-[#6B7280]">Dataset Split</dt>
            <dd className="text-[#202938] tabular-nums">
              8,000 train · 2,000 test
            </dd>
          </div>

          <div className="flex items-center justify-between gap-4">
            <dt className="text-[#6B7280]">Endpoint</dt>
            <dd className="font-mono text-[12px] text-[#6B7280] truncate max-w-[200px]">
              {backend.settings.baseUrl}
            </dd>
          </div>
        </dl>
      </div>

      <div className="mt-4 pt-3 border-t border-[#E5E7EB] flex items-center justify-between gap-3">
        <span className="text-[12px] text-[#6B7280]">
          {isConnected
            ? 'Ready for live inference'
            : 'Start FastAPI backend to enable inference'}
        </span>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('model')}
            className="text-[12px] font-medium text-[#315E91] hover:text-[#202938] whitespace-nowrap cursor-pointer"
          >
            Model Info
          </button>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="text-[12px] font-medium text-[#315E91] hover:text-[#202938] whitespace-nowrap cursor-pointer"
          >
            Settings
          </button>
        </div>
      </div>
    </div>
  );
}
