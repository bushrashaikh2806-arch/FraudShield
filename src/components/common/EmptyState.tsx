import type { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  tone?: 'neutral' | 'error';
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  tone = 'neutral',
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center text-center px-6 py-12 bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg">
      <div
        className={`w-9 h-9 rounded-md flex items-center justify-center mb-3 border ${
          tone === 'error'
            ? 'bg-[#FDF2F2] border-[#F3D2D2] text-[#C44545]'
            : 'bg-[#F7F8FA] border-[#E5E7EB] text-[#6B7280]'
        }`}
      >
        <Icon className="w-4 h-4" />
      </div>
      <h3 className="text-[14px] font-semibold text-[#202938]">{title}</h3>
      <p className="text-[13px] text-[#6B7280] max-w-md mt-1 leading-relaxed">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 px-3.5 py-2 text-[13px] font-medium text-[#FFFFFF] bg-[#315E91] hover:bg-[#284E79] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
