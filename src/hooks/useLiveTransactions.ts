import { useCallback, useEffect, useState } from 'react';
import { fraudShieldApi } from '../services/api';
import type { TransactionRecord } from '../types/fraud';

const LIVE_STORAGE_KEY = 'fraudshield_live_transactions';

export function useLiveTransactions(backendConnected: boolean) {
  const [liveTransactions, setLiveTransactions] = useState<TransactionRecord[]>(() => {
    try {
      const raw = localStorage.getItem(LIVE_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as TransactionRecord[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [isSyncing, setIsSyncing] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(LIVE_STORAGE_KEY, JSON.stringify(liveTransactions));
    } catch {
      // ignore storage quota errors
    }
  }, [liveTransactions]);

  const addLiveTransaction = useCallback((record: TransactionRecord) => {
    setLiveTransactions((prev) => [record, ...prev]);
  }, []);

  const syncFromBackend = useCallback(async () => {
    if (!backendConnected) return;
    setIsSyncing(true);
    try {
      const remote = await fraudShieldApi.getTransactions(500);
      if (Array.isArray(remote)) {
        setLiveTransactions(
          remote.map((item) => ({
            ...item,
            source: 'live_api',
          }))
        );
      }
    } catch {
      // Preserve current state if request fails transiently
    } finally {
      setIsSyncing(false);
    }
  }, [backendConnected]);

  useEffect(() => {
    if (backendConnected) {
      void syncFromBackend();
    }
  }, [backendConnected, syncFromBackend]);

  const clearLiveTransactions = useCallback(async () => {
    if (backendConnected) {
      try {
        await fraudShieldApi.clearTransactions();
      } catch {
        // Proceed with local cleanup even if backend request fails
      }
    }
    setLiveTransactions([]);
    localStorage.removeItem(LIVE_STORAGE_KEY);
  }, [backendConnected]);

  return {
    liveTransactions,
    isSyncing,
    addLiveTransaction,
    syncFromBackend,
    clearLiveTransactions,
  };
}
