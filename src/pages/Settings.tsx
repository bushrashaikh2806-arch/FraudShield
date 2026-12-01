import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Loader2,
  RotateCcw,
  Save,
  Server,
  ServerOff,
} from 'lucide-react';
import type { BackendState } from '../hooks/useBackendStatus';
import { DEFAULT_API_SETTINGS } from '../services/api';
import type { ApiSettings } from '../types/fraud';

interface SettingsProps {
  backend: BackendState;
  onSaveSettings: (
    next: ApiSettings
  ) => Promise<{ ok: boolean; error?: string; latencyMs?: number }>;
  onTestHealth: () => Promise<{ ok: boolean; error?: string; latencyMs?: number }>;
}

const API_ENDPOINTS = [
  {
    method: 'POST',
    path: '/api/predict',
    purpose: 'Single transaction inference across 13 dataset features',
  },
  {
    method: 'POST',
    path: '/api/predict/batch',
    purpose: 'Multipart CSV upload returning transaction_id + fraud (0/1)',
  },
  {
    method: 'GET',
    path: '/api/health',
    purpose: 'FastAPI liveness and model load verification',
  },
  {
    method: 'GET',
    path: '/api/transactions',
    purpose: 'Fetch persisted predictions analyzed by the backend model',
  },
  {
    method: 'GET',
    path: '/api/analytics',
    purpose: 'Retrieve volume, fraud rate, and risk distribution summaries',
  },
];

export function Settings({
  backend,
  onSaveSettings,
  onTestHealth,
}: SettingsProps) {
  const [baseUrl, setBaseUrl] = useState(backend.settings.baseUrl);
  const [timeoutMs, setTimeoutMs] = useState(backend.settings.timeoutMs);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'warning';
    message: string;
  } | null>(null);

  useEffect(() => {
    setBaseUrl(backend.settings.baseUrl);
    setTimeoutMs(backend.settings.timeoutMs);
  }, [backend.settings.baseUrl, backend.settings.timeoutMs]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);

    const result = await onSaveSettings({
      baseUrl,
      timeoutMs: Number(timeoutMs) || 15000,
    });

    setSaving(false);
    if (result.ok) {
      setFeedback({
        type: 'success',
        message: `Settings saved and FastAPI /api/health responded in ${result.latencyMs}ms.`,
      });
    } else {
      setFeedback({
        type: 'warning',
        message: `Settings saved. FastAPI is currently unreachable (${result.error}).`,
      });
    }
  };

  const handleReset = () => {
    setBaseUrl(DEFAULT_API_SETTINGS.baseUrl);
    setTimeoutMs(DEFAULT_API_SETTINGS.timeoutMs);
    setFeedback(null);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.015em] text-[#202938]">
          Settings
        </h1>
        <p className="text-[13px] text-[#6B7280] mt-1">
          Configure the FastAPI backend connection and inspect API endpoints.
        </p>
      </div>

      {/* Backend Configuration Form */}
      <form
        onSubmit={handleSave}
        className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg p-5 space-y-5"
      >
        <div className="pb-3 border-b border-[#E5E7EB] flex items-center justify-between gap-4">
          <div>
            <h2 className="text-[15px] font-semibold text-[#202938]">
              FastAPI Backend Configuration
            </h2>
            <p className="text-[12px] text-[#6B7280] mt-0.5">
              Defaults to same-origin <span className="font-mono text-[#202938]">/api</span> proxy and persists overrides locally.
            </p>
          </div>
          <div
            className={`inline-flex items-center gap-1.5 text-[12px] font-medium ${
              backend.status === 'connected' ? 'text-[#27845B]' : 'text-[#B7791F]'
            }`}
          >
            {backend.status === 'connected' ? (
              <>
                <Server className="w-4 h-4" />
                <span>Connected</span>
              </>
            ) : (
              <>
                <ServerOff className="w-4 h-4" />
                <span>Offline</span>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label
              htmlFor="api-base-url"
              className="block text-[12px] font-medium text-[#202938] mb-1.5"
            >
              Backend Base URL
            </label>
            <input
              id="api-base-url"
              type="text"
              required
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder={DEFAULT_API_SETTINGS.baseUrl}
              className="w-full px-3 py-2 bg-[#FFFFFF] border border-[#E5E7EB] focus:border-[#315E91] rounded-md text-[14px] font-mono text-[#202938] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="api-timeout"
              className="block text-[12px] font-medium text-[#202938] mb-1.5"
            >
              Timeout (ms)
            </label>
            <input
              id="api-timeout"
              type="number"
              min="1000"
              max="120000"
              step="500"
              required
              value={timeoutMs}
              onChange={(e) => setTimeoutMs(Number(e.target.value))}
              className="w-full px-3 py-2 bg-[#FFFFFF] border border-[#E5E7EB] focus:border-[#315E91] rounded-md text-[14px] text-[#202938] tabular-nums focus:outline-none"
            />
          </div>
        </div>

        {feedback && (
          <div
            className={`px-3.5 py-2.5 rounded-md border text-[12px] flex items-center gap-2 ${
              feedback.type === 'success'
                ? 'bg-[#F1F8F5] border-[#CBE6D9] text-[#27845B]'
                : 'bg-[#FEF9EE] border-[#F3E2BA] text-[#B7791F]'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback.message}</span>
          </div>
        )}

        <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-[12px] text-[#6B7280] hover:text-[#202938] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Default</span>
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => void onTestHealth()}
              className="px-3.5 py-2 text-[13px] font-medium text-[#202938] bg-[#FFFFFF] hover:bg-[#F7F8FA] border border-[#E5E7EB] rounded-md transition-colors cursor-pointer"
            >
              Test /api/health
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 text-[13px] font-medium text-[#FFFFFF] bg-[#315E91] hover:bg-[#284E79] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>Save &amp; Verify</span>
            </button>
          </div>
        </div>
      </form>

      {/* Endpoint Reference */}
      <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E7EB]">
          <h2 className="text-[15px] font-semibold text-[#202938]">
            API Endpoints
          </h2>
          <p className="text-[12px] text-[#6B7280] mt-0.5">
            Service endpoints consumed by the frontend client
          </p>
        </div>

        <div className="divide-y divide-[#E5E7EB]">
          {API_ENDPOINTS.map((ep) => (
            <div
              key={ep.path}
              className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[13px]"
            >
              <div className="flex items-center gap-3">
                <span className="font-mono text-[12px] font-semibold w-11 shrink-0 text-[#315E91]">
                  {ep.method}
                </span>
                <span className="font-mono text-[12px] text-[#202938]">
                  {ep.path}
                </span>
              </div>
              <span className="text-[12px] text-[#6B7280]">{ep.purpose}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Dataset Specification */}
      <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg p-5">
        <h2 className="text-[15px] font-semibold text-[#202938] mb-3">
          Dataset &amp; Submission Schema
        </h2>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13px]">
          <div className="pt-2.5 border-t border-[#E5E7EB]">
            <dt className="text-[12px] text-[#6B7280]">Training Dataset (train.csv)</dt>
            <dd className="mt-1 text-[#202938] tabular-nums">
              8,000 rows · 13 features + fraud (0 / 1)
            </dd>
          </div>
          <div className="pt-2.5 border-t border-[#E5E7EB]">
            <dt className="text-[12px] text-[#6B7280]">Evaluation Dataset (test.csv)</dt>
            <dd className="mt-1 text-[#202938] tabular-nums">
              2,000 rows · target fraud omitted
            </dd>
          </div>
          <div className="pt-2.5 border-t border-[#E5E7EB]">
            <dt className="text-[12px] text-[#6B7280]">Submission File</dt>
            <dd className="mt-1 font-mono text-[12px] text-[#315E91]">
              predictions.csv · columns: transaction_id,fraud
            </dd>
          </div>
          <div className="pt-2.5 border-t border-[#E5E7EB]">
            <dt className="text-[12px] text-[#6B7280]">Target Encoding</dt>
            <dd className="mt-1 text-[#202938]">0 = legitimate · 1 = fraud</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
