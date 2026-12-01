import type { DataSourceOrigin } from '../../types/fraud';

interface PageNoticeProps {
  source: DataSourceOrigin;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function PageNotice({
  title,
  description,
  actionLabel,
  onAction,
}: PageNoticeProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-lg bg-[#FFFFFF] border border-[#E5E7EB]">
      <div className="min-w-0">
        <div className="text-[13px] font-medium text-[#202938]">{title}</div>
        <p className="text-[12px] text-[#6B7280] mt-0.5 leading-relaxed">{description}</p>
      </div>

      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="px-3 py-1.5 text-[12px] font-medium text-[#202938] bg-[#FFFFFF] hover:bg-[#F7F8FA] border border-[#E5E7EB] rounded-md transition-colors whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
