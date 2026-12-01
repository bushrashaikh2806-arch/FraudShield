import type {
  AnalyticsFilters,
  AnalyticsSummary,
  ApiSettings,
  BatchPredictResponse,
  HealthResponse,
  ModelMetricsResponse,
  PredictRequest,
  PredictResponse,
  TransactionRecord,
} from '../types/fraud';

const STORAGE_KEY = 'fraudshield_api_settings';

function isLocalhostUrl(url: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(url.trim());
}

function isBrowserOnLocalhost(): boolean {
  if (typeof window === 'undefined' || !window.location?.hostname) return true;
  return (
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1'
  );
}

function getDefaultApiBaseUrl(): string {
  const envUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim();
  if (envUrl) {
    const cleanEnv = envUrl.replace(/\/+$/, '');
    // Ignore localhost VITE_API_BASE_URL when running in a hosted browser origin
    if (!isLocalhostUrl(cleanEnv) || isBrowserOnLocalhost()) {
      return cleanEnv;
    }
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, '');
  }
  return 'http://localhost:3000';
}

export const DEFAULT_API_BASE_URL = getDefaultApiBaseUrl();

export const DEFAULT_API_SETTINGS: ApiSettings = {
  baseUrl: DEFAULT_API_BASE_URL,
  timeoutMs: 15000,
};

export function loadApiSettings(): ApiSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_API_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ApiSettings>;
    let baseUrl = (parsed.baseUrl || DEFAULT_API_BASE_URL).replace(/\/+$/, '');

    // If running in hosted preview (non-localhost), never retain a cached localhost URL
    if (!isBrowserOnLocalhost() && isLocalhostUrl(baseUrl)) {
      baseUrl =
        typeof window !== 'undefined' && window.location?.origin
          ? window.location.origin.replace(/\/+$/, '')
          : DEFAULT_API_BASE_URL;
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          baseUrl,
          timeoutMs:
            typeof parsed.timeoutMs === 'number' && parsed.timeoutMs >= 1000
              ? parsed.timeoutMs
              : DEFAULT_API_SETTINGS.timeoutMs,
        })
      );
    }

    return {
      baseUrl,
      timeoutMs:
        typeof parsed.timeoutMs === 'number' && parsed.timeoutMs >= 1000
          ? parsed.timeoutMs
          : DEFAULT_API_SETTINGS.timeoutMs,
    };
  } catch {
    return DEFAULT_API_SETTINGS;
  }
}

export function saveApiSettings(settings: ApiSettings): ApiSettings {
  const sanitized: ApiSettings = {
    baseUrl: settings.baseUrl.trim().replace(/\/+$/, '') || DEFAULT_API_BASE_URL,
    timeoutMs: Math.max(1000, Math.min(120000, Number(settings.timeoutMs) || 15000)),
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
  return sanitized;
}

export class BackendConnectionError extends Error {
  public readonly endpoint: string;
  public readonly statusCode?: number;
  public readonly isNetworkError: boolean;

  constructor(
    message: string,
    endpoint: string,
    options?: { statusCode?: number; isNetworkError?: boolean }
  ) {
    super(message);
    this.name = 'BackendConnectionError';
    this.endpoint = endpoint;
    this.statusCode = options?.statusCode;
    this.isNetworkError = Boolean(options?.isNetworkError);
  }
}

async function requestJson<T>(
  path: string,
  init: RequestInit = {},
  overrideSettings?: ApiSettings
): Promise<T> {
  const settings = overrideSettings ?? loadApiSettings();
  const url = `${settings.baseUrl}${path}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), settings.timeoutMs);

  try {
    const response = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        ...(init.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
        ...(init.headers || {}),
      },
    });

    if (!response.ok) {
      let detail = `Server returned HTTP ${response.status}`;
      try {
        const errBody = (await response.json()) as { detail?: string; message?: string };
        detail = errBody.detail || errBody.message || detail;
      } catch {
        // Ignore JSON parse errors on error bodies
      }
      throw new BackendConnectionError(detail, url, {
        statusCode: response.status,
        isNetworkError: false,
      });
    }

    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof BackendConnectionError) {
      throw error;
    }
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new BackendConnectionError(
        `Request timed out after ${settings.timeoutMs}ms while connecting to ${url}.`,
        url,
        { isNetworkError: true }
      );
    }
    throw new BackendConnectionError(
      `FastAPI backend is unreachable at ${url}. Start the Python FastAPI server or verify the URL in Settings.`,
      url,
      { isNetworkError: true }
    );
  } finally {
    clearTimeout(timeout);
  }
}

export const fraudShieldApi = {
  /**
   * GET /api/health
   * Checks FastAPI backend availability and scikit-learn model load state.
   */
  async checkHealth(overrideSettings?: ApiSettings): Promise<{
    health: HealthResponse;
    latencyMs: number;
  }> {
    const started = performance.now();
    const health = await requestJson<HealthResponse>(
      '/api/health',
      { method: 'GET' },
      overrideSettings
    );
    const latencyMs = Math.round(performance.now() - started);
    return { health, latencyMs };
  },

  /**
   * POST /api/predict
   * Submits a single transaction payload with all 13 dataset features to FastAPI.
   */
  async predictTransaction(payload: PredictRequest): Promise<PredictResponse> {
    return requestJson<PredictResponse>('/api/predict', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  /**
   * POST /api/predict/batch
   * Uploads a CSV file for batch fraud inference returning transaction_id + fraud (0/1).
   */
  async predictBatch(
    file: File,
    onProgress?: (percent: number) => void
  ): Promise<BatchPredictResponse> {
    const settings = loadApiSettings();
    const url = `${settings.baseUrl}/api/predict/batch`;

    return new Promise<BatchPredictResponse>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const formData = new FormData();
      formData.append('file', file);

      xhr.timeout = settings.timeoutMs;

      xhr.upload.addEventListener('progress', (event) => {
        if (event.lengthComputable && onProgress) {
          const pct = Math.min(95, Math.round((event.loaded / event.total) * 100));
          onProgress(pct);
        }
      });

      xhr.addEventListener('load', () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          if (onProgress) onProgress(100);
          try {
            const parsed = JSON.parse(xhr.responseText) as BatchPredictResponse;
            resolve(parsed);
          } catch {
            reject(
              new BackendConnectionError(
                'Received invalid JSON from batch prediction endpoint.',
                url,
                { statusCode: xhr.status }
              )
            );
          }
        } else {
          let detail = `Batch inference failed with HTTP ${xhr.status}`;
          try {
            const err = JSON.parse(xhr.responseText) as { detail?: string };
            if (err.detail) detail = err.detail;
          } catch {
            // ignore
          }
          reject(new BackendConnectionError(detail, url, { statusCode: xhr.status }));
        }
      });

      xhr.addEventListener('error', () => {
        reject(
          new BackendConnectionError(
            `FastAPI backend is unreachable at ${url}. Batch CSV inference requires the Python FastAPI service.`,
            url,
            { isNetworkError: true }
          )
        );
      });

      xhr.addEventListener('timeout', () => {
        reject(
          new BackendConnectionError(
            `Batch upload timed out after ${settings.timeoutMs}ms.`,
            url,
            { isNetworkError: true }
          )
        );
      });

      xhr.open('POST', url);
      xhr.send(formData);
    });
  },

  /**
   * GET /api/transactions
   * Retrieves persisted transactions analyzed by the backend model.
   */
  async getTransactions(limit = 500): Promise<TransactionRecord[]> {
    return requestJson<TransactionRecord[]>(`/api/transactions?limit=${limit}`, {
      method: 'GET',
    });
  },

  /**
   * DELETE /api/transactions
   * Clears stored analyzed transactions on the backend.
   */
  async clearTransactions(): Promise<void> {
    await requestJson<{ cleared: boolean }>('/api/transactions', {
      method: 'DELETE',
    });
  },

  /**
   * GET /api/analytics
   * Retrieves real aggregate analytics computed by the backend service with optional date filters.
   */
  async getAnalytics(filters?: AnalyticsFilters): Promise<AnalyticsSummary> {
    const params = new URLSearchParams();
    if (filters?.days) params.set('days', String(filters.days));
    if (filters?.start_date) params.set('start_date', filters.start_date);
    if (filters?.end_date) params.set('end_date', filters.end_date);
    const qs = params.toString();
    const path = qs ? `/api/analytics?${qs}` : '/api/analytics';
    return requestJson<AnalyticsSummary>(path, {
      method: 'GET',
    });
  },

  /**
   * GET /api/model/metrics
   * Retrieves measured validation metrics and model comparison artifacts from the backend.
   */
  async getModelMetrics(): Promise<ModelMetricsResponse> {
    return requestJson<ModelMetricsResponse>('/api/model/metrics', {
      method: 'GET',
    });
  },
};
