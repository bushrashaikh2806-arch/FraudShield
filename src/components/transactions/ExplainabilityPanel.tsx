import { Info, TrendingDown, TrendingUp } from 'lucide-react';
import type { ExplainabilityResult } from '../../types/fraud';

interface ExplainabilityPanelProps {
  explanation?: ExplainabilityResult;
}

export function ExplainabilityPanel({ explanation }: ExplainabilityPanelProps) {
  if (!explanation) {
    return (
      <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg p-5">
        <h3 className="text-[15px] font-semibold text-[#202938]">
          Contributing Factors
        </h3>
        <p className="text-[13px] text-[#6B7280] mt-1.5 leading-relaxed">
          Per-feature attribution was not recorded for this historical record. Re-run it in Transaction Analysis to inspect live factor contributions.
        </p>
      </div>
    );
  }

  const maxAbs = Math.max(
    0.001,
    ...explanation.top_factors.map((f) => Math.abs(f.contribution))
  );

  return (
    <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#E5E7EB]">
        <div>
          <h3 className="text-[15px] font-semibold text-[#202938]">
            Important Contributing Factors
          </h3>
          <p className="text-[12px] text-[#6B7280] mt-0.5">
            {explanation.method}
          </p>
        </div>
        <span className="text-[12px] text-[#6B7280] tabular-nums shrink-0">
          Base log-odds: {explanation.base_value >= 0 ? '+' : ''}
          {explanation.base_value.toFixed(3)}
        </span>
      </div>

      {/* Plain-language summary */}
      <div className="p-3 rounded-md bg-[#F7F8FA] border border-[#E5E7EB] text-[13px] text-[#202938] leading-relaxed">
        {explanation.summary}
      </div>

      {/* Factor contributions */}
      <div className="space-y-2.5">
        {explanation.top_factors.map((factor) => {
          const isRiskUp = factor.impact === 'increases_risk';
          const barPct = Math.min(
            100,
            Math.max(8, Math.round((Math.abs(factor.contribution) / maxAbs) * 100))
          );

          return (
            <div
              key={factor.feature}
              className="p-3 rounded-md border border-[#E5E7EB] space-y-1.5"
            >
              <div className="flex items-center justify-between gap-3 text-[13px]">
                <div className="flex items-center gap-2 min-w-0">
                  {isRiskUp ? (
                    <TrendingUp className="w-3.5 h-3.5 text-[#C44545] shrink-0" />
                  ) : (
                    <TrendingDown className="w-3.5 h-3.5 text-[#27845B] shrink-0" />
                  )}
                  <span className="font-medium text-[#202938] truncate">
                    {factor.label}
                  </span>
                  <span className="font-mono text-[12px] text-[#6B7280] truncate">
                    ({factor.display_value})
                  </span>
                </div>

                <span
                  className={`font-mono text-[12px] font-semibold tabular-nums shrink-0 ${
                    isRiskUp ? 'text-[#C44545]' : 'text-[#27845B]'
                  }`}
                >
                  {factor.contribution >= 0 ? '+' : ''}
                  {factor.contribution.toFixed(3)}
                </span>
              </div>

              <div className="h-1.5 w-full bg-[#F3F4F6] rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    isRiskUp ? 'bg-[#C44545]' : 'bg-[#27845B]'
                  }`}
                  style={{ width: `${barPct}%` }}
                />
              </div>

              <p className="text-[12px] text-[#6B7280] leading-relaxed">
                {factor.plain_reason}
              </p>
            </div>
          );
        })}
      </div>

      {/* Disclaimer */}
      <div className="p-3 rounded-md bg-[#F7F8FA] border border-[#E5E7EB] flex items-start gap-2 text-[12px] text-[#6B7280] leading-relaxed">
        <Info className="w-4 h-4 text-[#315E91] shrink-0 mt-0.5" />
        <span>{explanation.disclaimer}</span>
      </div>
    </div>
  );
}
