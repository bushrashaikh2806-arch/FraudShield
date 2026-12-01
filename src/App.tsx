import { useCallback, useState } from 'react';
import { Sidebar } from './components/layout/Sidebar';
import { TopNav } from './components/layout/TopNav';
import { TransactionDetailDrawer } from './components/transactions/TransactionDetailDrawer';
import { useBackendStatus } from './hooks/useBackendStatus';
import { useLiveTransactions } from './hooks/useLiveTransactions';
import { BulkDetection } from './pages/BulkDetection';
import { Dashboard } from './pages/Dashboard';
import { ModelInfo } from './pages/ModelInfo';
import { Reports } from './pages/Reports';
import { Settings } from './pages/Settings';
import { TransactionAnalysis } from './pages/TransactionAnalysis';
import { TransactionHistory } from './pages/TransactionHistory';
import type {
  AppNotification,
  NavPage,
  TransactionFeatures,
  TransactionRecord,
} from './types/fraud';

export default function App() {
  const [activePage, setActivePage] = useState<NavPage>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [inspectedTx, setInspectedTx] = useState<TransactionRecord | null>(null);
  const [prefillFeatures, setPrefillFeatures] =
    useState<TransactionFeatures | null>(null);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const backend = useBackendStatus();
  const {
    liveTransactions,
    isSyncing,
    addLiveTransaction,
    syncFromBackend,
    clearLiveTransactions,
  } = useLiveTransactions(backend.status === 'connected');

  const handleRecordLivePrediction = useCallback(
    (record: TransactionRecord) => {
      addLiveTransaction(record);
      if (record.prediction === 1 || record.risk_level === 'High' || record.risk_level === 'Critical') {
        setNotifications((prev) => [
          {
            id: `live-${Date.now()}`,
            title:
              record.prediction === 1
                ? `Fraud Flagged: ${record.transaction_id}`
                : `High-Risk Signal: ${record.transaction_id}`,
            detail: `$${record.amount.toFixed(2)} (${record.transaction_type}) · ${(
              record.fraud_probability * 100
            ).toFixed(1)}% probability.`,
            severity: record.prediction === 1 ? 'critical' : 'warning',
            timestamp: record.timestamp,
            read: false,
            source: 'live_api',
          },
          ...prev.slice(0, 19),
        ]);
      }
    },
    [addLiveTransaction]
  );

  const handleBatchCompleted = useCallback(() => {
    void syncFromBackend();
    setNotifications((prev) => [
      {
        id: `batch-${Date.now()}`,
        title: 'Batch CSV Inference Completed',
        detail: 'Processed CSV rows synced to Transaction History and Overview.',
        severity: 'info',
        timestamp: new Date().toISOString(),
        read: false,
        source: 'live_api',
      },
      ...prev.slice(0, 19),
    ]);
  }, [syncFromBackend]);

  const handleMarkAllRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const handleAnalyzeInForm = useCallback((features: TransactionFeatures) => {
    setPrefillFeatures(features);
    setActivePage('analysis');
  }, []);

  const handleClearPrefill = useCallback(() => {
    setPrefillFeatures(null);
  }, []);

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#202938] flex">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopNav
          activePage={activePage}
          backend={backend}
          onRefreshBackend={() => void backend.refreshHealth()}
          onNavigate={setActivePage}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          notifications={notifications}
          onMarkAllRead={handleMarkAllRead}
        />

        <main className="flex-1 p-5 sm:p-7 max-w-[1360px] w-full mx-auto">
          {activePage === 'overview' && (
            <Dashboard
              backend={backend}
              liveTransactions={liveTransactions}
              onRefreshBackend={() => void backend.refreshHealth()}
              onNavigate={setActivePage}
              onInspectTransaction={setInspectedTx}
            />
          )}

          {activePage === 'analysis' && (
            <TransactionAnalysis
              backend={backend}
              prefillFeatures={prefillFeatures}
              onClearPrefill={handleClearPrefill}
              onRecordLivePrediction={handleRecordLivePrediction}
              onNavigate={setActivePage}
            />
          )}

          {activePage === 'bulk' && (
            <BulkDetection
              backend={backend}
              onNavigate={setActivePage}
              onBatchCompleted={handleBatchCompleted}
            />
          )}

          {activePage === 'history' && (
            <TransactionHistory
              backend={backend}
              liveTransactions={liveTransactions}
              isSyncing={isSyncing}
              onSyncBackend={() => void syncFromBackend()}
              onClearLive={() => void clearLiveTransactions()}
              onInspectTransaction={setInspectedTx}
            />
          )}

          {activePage === 'reports' && (
            <Reports backend={backend} onNavigate={setActivePage} />
          )}

          {activePage === 'model' && (
            <ModelInfo backend={backend} onNavigate={setActivePage} />
          )}

          {activePage === 'settings' && (
            <Settings
              backend={backend}
              onSaveSettings={backend.updateSettings}
              onTestHealth={backend.refreshHealth}
            />
          )}
        </main>
      </div>

      <TransactionDetailDrawer
        record={inspectedTx}
        onClose={() => setInspectedTx(null)}
        onAnalyzeInForm={handleAnalyzeInForm}
      />
    </div>
  );
}
