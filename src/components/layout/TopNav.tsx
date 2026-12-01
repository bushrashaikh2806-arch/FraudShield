import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  CheckCheck,
  Menu,
  RefreshCw,
  Server,
  ServerOff,
  Settings,
  User,
} from 'lucide-react';
import type { BackendState } from '../../hooks/useBackendStatus';
import type { AppNotification, NavPage } from '../../types/fraud';

interface TopNavProps {
  activePage: NavPage;
  backend: BackendState;
  onRefreshBackend: () => void;
  onNavigate: (page: NavPage) => void;
  onOpenMobileMenu: () => void;
  notifications: AppNotification[];
  onMarkAllRead: () => void;
}

const PAGE_LABELS: Record<NavPage, string> = {
  overview: 'Overview',
  analysis: 'Transaction Analysis',
  bulk: 'Bulk Detection',
  history: 'Transaction History',
  reports: 'Reports',
  model: 'Model Information',
  settings: 'Settings',
};

export function TopNav({
  activePage,
  backend,
  onRefreshBackend,
  onNavigate,
  onOpenMobileMenu,
  notifications,
  onMarkAllRead,
}: TopNavProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const pageLabel = PAGE_LABELS[activePage];

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header className="h-14 bg-[#FFFFFF] border-b border-[#E5E7EB] px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
      {/* Left: Mobile toggle + Clean Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="p-1.5 -ml-1 text-[#6B7280] hover:text-[#202938] hover:bg-[#F7F8FA] rounded-md lg:hidden cursor-pointer"
          aria-label="Open navigation menu"
        >
          <Menu className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 text-[13px] min-w-0">
          <span className="text-[#6B7280] hidden sm:inline">FraudShield</span>
          <span className="text-[#D1D5DB] hidden sm:inline">/</span>
          <span className="font-medium text-[#202938] truncate">{pageLabel}</span>
        </div>
      </div>

      {/* Right: Backend Status + Notifications + Profile */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onRefreshBackend}
          title={`FastAPI endpoint: ${backend.settings.baseUrl}/api/health (Click to re-check)`}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            backend.status === 'connected'
              ? 'bg-[#FFFFFF] border-[#E5E7EB] text-[#27845B] hover:bg-[#F7F8FA]'
              : backend.status === 'checking'
                ? 'bg-[#FFFFFF] border-[#E5E7EB] text-[#6B7280]'
                : 'bg-[#FEF9EE] border-[#F3E2BA] text-[#B7791F] hover:bg-[#FDF3DC]'
          }`}
        >
          {backend.status === 'checking' ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
          ) : backend.status === 'connected' ? (
            <Server className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <ServerOff className="w-3.5 h-3.5 shrink-0" />
          )}
          <span className="hidden md:inline tabular-nums">
            {backend.status === 'connected'
              ? `API Connected${backend.latencyMs !== null ? ` · ${backend.latencyMs}ms` : ''}`
              : backend.status === 'checking'
                ? 'Checking API...'
                : 'API Offline'}
          </span>
          <span className="md:hidden">
            {backend.status === 'connected'
              ? 'Online'
              : backend.status === 'checking'
                ? 'Checking'
                : 'Offline'}
          </span>
        </button>

        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => {
              setNotifOpen((prev) => !prev);
              setProfileOpen(false);
            }}
            aria-label="Notifications"
            className="relative p-2 text-[#6B7280] hover:text-[#202938] hover:bg-[#F7F8FA] border border-[#E5E7EB] rounded-md transition-colors cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 flex items-center justify-center rounded-full bg-[#C44545] text-[10px] font-semibold text-[#FFFFFF] tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg shadow-sm z-50 overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[#E5E7EB] flex items-center justify-between">
                <span className="text-[12px] font-semibold text-[#202938]">
                  Alerts &amp; Activity
                </span>
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="inline-flex items-center gap-1 text-[12px] text-[#315E91] hover:text-[#202938] cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Mark read</span>
                </button>
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-[#E5E7EB]">
                {notifications.length === 0 ? (
                  <div className="px-4 py-6 text-center text-[12px] text-[#6B7280]">
                    No live alerts recorded yet.
                  </div>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`px-4 py-3 text-[12px] ${
                        n.read ? 'opacity-70' : 'bg-[#F7F8FA]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-medium ${
                            n.severity === 'critical'
                              ? 'text-[#C44545]'
                              : n.severity === 'warning'
                                ? 'text-[#B7791F]'
                                : 'text-[#315E91]'
                          }`}
                        >
                          {n.title}
                        </span>
                        <span className="text-[11px] text-[#6B7280] shrink-0">
                          {n.source === 'live_api' ? 'Live' : 'System'}
                        </span>
                      </div>
                      <p className="text-[#6B7280] mt-0.5 leading-relaxed">{n.detail}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Profile */}
        <div className="relative" ref={profileRef}>
          <button
            type="button"
            onClick={() => {
              setProfileOpen((prev) => !prev);
              setNotifOpen(false);
            }}
            aria-label="Analyst profile menu"
            className="flex items-center gap-2 pl-2 pr-2.5 py-1.5 rounded-md border border-[#E5E7EB] bg-[#FFFFFF] hover:bg-[#F7F8FA] transition-colors cursor-pointer"
          >
            <div className="w-5 h-5 rounded bg-[#EEF3F8] flex items-center justify-center text-[#315E91]">
              <User className="w-3.5 h-3.5" />
            </div>
            <span className="hidden sm:inline text-[12px] font-medium text-[#202938] whitespace-nowrap">
              Risk Analyst
            </span>
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-56 bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg shadow-sm z-50 overflow-hidden">
              <div className="px-3.5 py-2.5 border-b border-[#E5E7EB]">
                <p className="text-[12px] font-semibold text-[#202938]">Risk Analyst</p>
                <p className="text-[11px] text-[#6B7280] mt-0.5 truncate">
                  Fraud Risk Operations
                </p>
              </div>
              <div className="p-1">
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('settings');
                    setProfileOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 text-[12px] text-[#202938] hover:bg-[#F7F8FA] rounded cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5 text-[#6B7280]" />
                  <span>Backend Settings</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
