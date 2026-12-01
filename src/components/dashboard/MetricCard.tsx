import type { LucideIcon } from 'lucide-react';

interface MetricCardProps {
  label: string;
  value: string;
  caption?: string;
  icon?: LucideIcon;
  tone?: 'default' | 'danger' | 'success' | 'warning';
}

export function MetricCard({
  label,
  value,
  caption,
  icon: Icon,
  tone = 'default',
}: MetricCardProps) {
  const valueTone =
    tone === 'danger'
      ? 'text-[#C44545]'
      : tone === 'success'
        ? 'text-[#27845B]'
        : tone === 'warning'
          ? 'text-[#B7791F]'
          : 'text-[#202938]';

  return (
    <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg px-4 py-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium text-[#6B7280] truncate">
          {label}
        </span>
        {Icon && <Icon className="w-3.5 h-3.5 text-[#6B7280] shrink-0" />}
      </div>
      <div
        className={`mt-2 text-[22px] leading-tight font-semibold tracking-tight tabular-nums ${valueTone}`}
      >
        {value}
      </div>
      {caption && (
        <p className="mt-1 text-[12px] text-[#6B7280] truncate">{caption}</p>
      )}
    </div>
  );
}
