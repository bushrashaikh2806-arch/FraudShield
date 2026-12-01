import { useCallback, useEffect, useState } from 'react';
import {
  BackendConnectionError,
  fraudShieldApi,
  loadApiSettings,
  saveApiSettings,
} from '../services/api';
import type { ApiSettings, HealthResponse } from '../types/fraud';

export interface BackendState {
  settings: ApiSettings;
  status: 'checking' | 'connected' | 'offline';
  health: HealthResponse | null;
  latencyMs: number | null;
  lastError: string | null;
  lastCheckedAt: string | null;
}

export function useBackendStatus() {
  const [state, setState] = useState<BackendState>(() => ({
    settings: loadApiSettings(),
    status: 'checking',
    health: null,
    latencyMs: null,
    lastError: null,
    lastCheckedAt: null,
  }));

  const refreshHealth = useCallback(async (override?: ApiSettings) => {
    const activeSettings = override ?? loadApiSettings();
    setState((prev) => ({
      ...prev,
      settings: activeSettings,
      status: 'checking',
      lastError: null,
    }));

    try {
      const { health, latencyMs } = await fraudShieldApi.checkHealth(activeSettings);
      setState({
        settings: activeSettings,
        status: 'connected',
        health,
        latencyMs,
        lastError: null,
        lastCheckedAt: new Date().toISOString(),
      });
      return { ok: true as const, health, latencyMs };
    } catch (err) {
      // If an old cached baseUrl (e.g. http://localhost:8000) failed, auto-recover via same-origin proxy
      const sameOrigin =
        typeof window !== 'undefined' && window.location?.origin
          ? window.location.origin.replace(/\/+$/, '')
          : null;

      if (!override && sameOrigin && activeSettings.baseUrl !== sameOrigin) {
        try {
          const fallbackSettings: ApiSettings = {
            ...activeSettings,
            baseUrl: sameOrigin,
          };
          const { health, latencyMs } = await fraudShieldApi.checkHealth(fallbackSettings);
          const saved = saveApiSettings(fallbackSettings);
          setState({
            settings: saved,
            status: 'connected',
            health,
            latencyMs,
            lastError: null,
            lastCheckedAt: new Date().toISOString(),
          });
          return { ok: true as const, health, latencyMs };
        } catch {
          // Fall through to offline error state
        }
      }

      const message =
        err instanceof BackendConnectionError
          ? err.message
          : 'Unable to reach FastAPI backend.';
      setState({
        settings: activeSettings,
        status: 'offline',
        health: null,
        latencyMs: null,
        lastError: message,
        lastCheckedAt: new Date().toISOString(),
      });
      return { ok: false as const, error: message };
    }
  }, []);

  const updateSettings = useCallback(
    async (next: ApiSettings) => {
      const saved = saveApiSettings(next);
      return refreshHealth(saved);
    },
    [refreshHealth]
  );

  useEffect(() => {
    void refreshHealth();
  }, [refreshHealth]);

  return {
    ...state,
    refreshHealth,
    updateSettings,
  };
}
