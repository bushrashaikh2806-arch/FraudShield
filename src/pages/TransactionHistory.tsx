import { useMemo, useState } from 'react';
import { History, RefreshCw, Search, Trash2 } from 'lucide-react';
import { EmptyState } from '../components/common/EmptyState';
import { PredictionLabel, RiskIndicator } from '../components/common/RiskIndicator';
import { TableSkeleton } from '../components/common/SkeletonLoader';
import type { BackendState } from '../hooks/useBackendStatus';
import type {
  RiskLevel,
  TransactionRecord,
  TransactionType,
} from '../types/fraud';

interface TransactionHistoryProps {
  backend: BackendState;
  liveTransactions: TransactionRecord[];
  isSyncing: boolean;
  onSyncBackend: () => void;
  onClearLive: () => void;
  onInspectTransaction: (record: TransactionRecord) => void;
}

type SortOption =
  | 'newest'
  | 'amount_desc'
  | 'amount_asc'
  | 'risk_desc'
  | 'risk_asc';

const SELECT_CLASS =
  'px-2.5 py-1.5 bg-[#FFFFFF] border border-[#E5E7EB] rounded-md text-[13px] text-[#202938] focus:outline-none focus:border-[#315E91]';

export function TransactionHistory({
  backend,
  liveTransactions,
  isSyncing,
  onSyncBackend,
  onClearLive,
  onInspectTransaction,
}: TransactionHistoryProps) {
  const [search, setSearch] = useState('');
  const [predictionFilter, setPredictionFilter] = useState<'all' | '1' | '0'>('all');
  const [riskFilter, setRiskFilter] = useState<'all' | RiskLevel>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = liveTransactions.filter((item) => {
      if (predictionFilter !== 'all' && String(item.prediction) !== predictionFilter) {
        return false;
      }
      if (riskFilter !== 'all' && item.risk_level !== riskFilter) return false;
      if (typeFilter !== 'all' && item.transaction_type !== typeFilter) return false;
      if (q) {
        const hay =
          `${item.transaction_id} ${item.transaction_type} ${item.device_type} ${item.risk_level}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === 'amount_desc') {
      sorted.sort((a, b) => b.amount - a.amount);
    } else if (sortBy === 'amount_asc') {
      sorted.sort((a, b) => a.amount - b.amount);
    } else if (sortBy === 'risk_desc') {
      sorted.sort((a, b) => b.fraud_probability - a.fraud_probability);
    } else if (sortBy === 'risk_asc') {
      sorted.sort((a, b) => a.fraud_probability - b.fraud_probability);
    } else {
      sorted.sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      );
    }
    return sorted;
  }, [
    liveTransactions,
    search,
    predictionFilter,
    riskFilter,
    typeFilter,
    sortBy,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  const hasFilters = Boolean(
    search.trim() ||
      predictionFilter !== 'all' ||
      riskFilter !== 'all' ||
      typeFilter !== 'all'
  );

  const resetFilters = () => {
    setSearch('');
    setPredictionFilter('all');
    setRiskFilter('all');
    setTypeFilter('all');
    setSortBy('newest');
    setPage(1);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.015em] text-[#202938]">
            Transaction History
          </h1>
          <p className="text-[13px] text-[#6B7280] mt-1 tabular-nums">
            {liveTransactions.length.toLocaleString()} analyzed transaction(s). Select any row to inspect features and contributing factors.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {backend.status === 'connected' && (
            <button
              type="button"
              onClick={onSyncBackend}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium text-[#202938] bg-[#FFFFFF] hover:bg-[#F7F8FA] border border-[#E5E7EB] rounded-md cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#6B7280]" />
              <span>Sync</span>
            </button>
          )}
          {liveTransactions.length > 0 && (
            <button
              type="button"
              onClick={onClearLive}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium text-[#6B7280] hover:text-[#C44545] bg-[#FFFFFF] border border-[#E5E7EB] rounded-md cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear History</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg p-3.5 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-3.5 h-3.5 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by transaction ID..."
            aria-label="Search by transaction ID"
            className="w-full pl-8 pr-3 py-1.5 bg-[#FFFFFF] border border-[#E5E7EB] focus:border-[#315E91] rounded-md text-[13px] text-[#202938] placeholder:text-[#6B7280] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by prediction"
            value={predictionFilter}
            onChange={(e) => {
              setPredictionFilter(e.target.value as 'all' | '1' | '0');
              setPage(1);
            }}
            className={SELECT_CLASS}
          >
            <option value="all">All Predictions</option>
            <option value="1">Fraud</option>
            <option value="0">Legitimate</option>
          </select>

          <select
            aria-label="Filter by risk level"
            value={riskFilter}
            onChange={(e) => {
              setRiskFilter(e.target.value as 'all' | RiskLevel);
              setPage(1);
            }}
            className={SELECT_CLASS}
          >
            <option value="all">All Risk Levels</option>
            <option value="Critical">Critical</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>

          <select
            aria-label="Filter by transaction type"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value as 'all' | TransactionType);
              setPage(1);
            }}
            className={SELECT_CLASS}
          >
            <option value="all">All Types</option>
            <option value="UPI">UPI</option>
            <option value="Card">Card</option>
            <option value="NetBanking">NetBanking</option>
            <option value="Wallet">Wallet</option>
          </select>

          <select
            aria-label="Sort transactions"
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as SortOption);
              setPage(1);
            }}
            className={SELECT_CLASS}
          >
            <option value="newest">Sort: Newest</option>
            <option value="risk_desc">Sort: Risk High to Low</option>
            <option value="risk_asc">Sort: Risk Low to High</option>
            <option value="amount_desc">Sort: Amount High to Low</option>
            <option value="amount_asc">Sort: Amount Low to High</option>
          </select>
        </div>
      </div>

      {/* Table */}
      {isSyncing ? (
        <TableSkeleton rows={6} />
      ) : paginated.length === 0 ? (
        <EmptyState
          icon={History}
          title={
            liveTransactions.length === 0
              ? 'No Analyzed Transactions Yet'
              : 'No Matching Transactions'
          }
          description={
            liveTransactions.length === 0
              ? 'Analyze a single transaction or run a bulk CSV batch to populate transaction history.'
              : 'No transactions matched your active search and filter criteria.'
          }
          actionLabel={hasFilters ? 'Reset Filters' : backend.status === 'connected' ? 'Sync Backend' : undefined}
          onAction={hasFilters ? resetFilters : backend.status === 'connected' ? onSyncBackend : undefined}
        />
      ) : (
        <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-[12px] font-medium text-[#6B7280] bg-[#F7F8FA]">
                  <th className="py-2.5 px-4">Transaction ID</th>
                  <th className="py-2.5 px-4 text-right">Amount</th>
                  <th className="py-2.5 px-4">Type</th>
                  <th className="py-2.5 px-4">Device</th>
                  <th className="py-2.5 px-4 text-right">Probability</th>
                  <th className="py-2.5 px-4">Risk Level</th>
                  <th className="py-2.5 px-4">Prediction</th>
                  <th className="py-2.5 px-4">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] text-[13px]">
                {paginated.map((tx) => (
                  <tr
                    key={`${tx.transaction_id}-${tx.timestamp}`}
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
                    <td className="py-2.5 px-4 text-[#6B7280] whitespace-nowrap">
                      {tx.device_type}
                    </td>
                    <td className="py-2.5 px-4 text-right text-[#202938] tabular-nums whitespace-nowrap">
                      {(tx.fraud_probability * 100).toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <RiskIndicator level={tx.risk_level} />
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <PredictionLabel prediction={tx.prediction} />
                    </td>
                    <td className="py-2.5 px-4 text-[12px] text-[#6B7280] tabular-nums whitespace-nowrap">
                      {new Date(tx.timestamp).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-[#E5E7EB] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[12px]">
            <div className="flex items-center gap-3 text-[#6B7280]">
              <span className="tabular-nums">
                Showing {(safePage - 1) * pageSize + 1}–
                {Math.min(safePage * pageSize, filtered.length)} of {filtered.length}
              </span>
              <select
                aria-label="Rows per page"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="px-2 py-1 bg-[#FFFFFF] border border-[#E5E7EB] rounded text-[#202938]"
              >
                <option value={10}>10 / page</option>
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-md bg-[#FFFFFF] border border-[#E5E7EB] text-[#202938] hover:bg-[#F7F8FA] disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <span className="text-[#6B7280] tabular-nums px-1">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 rounded-md bg-[#FFFFFF] border border-[#E5E7EB] text-[#202938] hover:bg-[#F7F8FA] disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
