import type { BinaryFlag, RiskLevel } from '../../types/fraud';

export function RiskIndicator({ level }: { level: RiskLevel }) {
  const tone =
    level === 'Critical'
      ? 'text-[#C44545] bg-[#FDF2F2] border-[#F3D2D2]'
      : level === 'High'
        ? 'text-[#B7791F] bg-[#FEF9EE] border-[#F3E2BA]'
        : level === 'Medium'
          ? 'text-[#B7791F] bg-[#FEF9EE] border-[#F3E2BA]'
          : 'text-[#27845B] bg-[#F1F8F5] border-[#CBE6D9]';

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded border text-[12px] font-medium whitespace-nowrap ${tone}`}
    >
      {level}
    </span>
  );
}

export function PredictionLabel({
  prediction,
}: {
  prediction: BinaryFlag | null;
}) {
  if (prediction === null) {
    return (
      <span className="inline-flex items-center text-[12px] text-[#6B7280] whitespace-nowrap">
        Pending
      </span>
    );
  }

  const isFraud = prediction === 1;
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-[12px] font-medium whitespace-nowrap ${
        isFraud ? 'text-[#C44545]' : 'text-[#27845B]'
      }`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
          isFraud ? 'bg-[#C44545]' : 'bg-[#27845B]'
        }`}
        aria-hidden="true"
      />
      <span>{isFraud ? 'Fraud' : 'Legitimate'}</span>
    </span>
  );
}
