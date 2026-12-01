import { useEffect } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Cpu,
  FileSpreadsheet,
  FileText,
  History,
  LayoutDashboard,
  ScanSearch,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { NavPage } from '../../types/fraud';

interface SidebarProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: NavPage;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'analysis', label: 'Transaction Analysis', icon: ScanSearch },
  { id: 'bulk', label: 'Bulk Detection', icon: FileSpreadsheet },
  { id: 'history', label: 'Transaction History', icon: History },
  { id: 'reports', label: 'Reports', icon: FileText },
  { id: 'model', label: 'Model Information', icon: Cpu },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Sidebar({
  activePage,
  onNavigate,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const handleSelect = (page: NavPage) => {
    onNavigate(page);
    onCloseMobile();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#202938]/30 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col bg-[#FFFFFF] border-r border-[#E5E7EB] transition-[width,transform] duration-150 ease-out lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        } ${collapsed ? 'lg:w-[64px]' : 'lg:w-[232px]'} w-[232px] shrink-0`}
      >
        {/* Brand */}
        <div className="h-14 flex items-center justify-between px-4 border-b border-[#E5E7EB] shrink-0">
          <button
            type="button"
            onClick={() => handleSelect('overview')}
            className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#315E91] rounded"
          >
            <div className="w-7 h-7 rounded-md bg-[#EEF3F8] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4 text-[#315E91]" />
            </div>
            {!collapsed && (
              <span className="font-semibold text-[15px] tracking-tight text-[#202938] whitespace-nowrap truncate">
                FraudShield AI
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            className="p-1.5 text-[#6B7280] hover:text-[#202938] rounded lg:hidden cursor-pointer"
            aria-label="Close navigation menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-2.5 py-3 space-y-0.5 overflow-y-auto" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                title={collapsed ? item.label : undefined}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-[13px] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#315E91] ${
                  isActive
                    ? 'bg-[#EEF3F8] text-[#315E91] font-medium'
                    : 'text-[#6B7280] hover:text-[#202938] hover:bg-[#F7F8FA] font-normal'
                } ${collapsed ? 'lg:justify-center lg:px-0' : ''}`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-[#315E91]' : 'text-[#6B7280]'
                  }`}
                />
                <span
                  className={`whitespace-nowrap truncate ${
                    collapsed ? 'lg:hidden' : ''
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Collapse Toggle */}
        <div className="p-2.5 border-t border-[#E5E7EB] shrink-0">
          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden lg:flex w-full items-center justify-center gap-2 px-2.5 py-1.5 rounded-md text-[12px] font-medium text-[#6B7280] hover:text-[#202938] hover:bg-[#F7F8FA] transition-colors cursor-pointer"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <>
                <ChevronLeft className="w-4 h-4" />
                <span>Collapse</span>
              </>
            )}
          </button>
        </div>
      </aside>
    </>
  );
}
