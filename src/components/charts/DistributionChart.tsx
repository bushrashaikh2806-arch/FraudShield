import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';

interface DistributionChartProps {
  fraudCount: number;
  legitimateCount: number;
  sourceLabel?: string;
}

export function DistributionChart({
  fraudCount,
  legitimateCount,
}: DistributionChartProps) {
  const total = fraudCount + legitimateCount;
  const fraudPct = total > 0 ? ((fraudCount / total) * 100).toFixed(2) : '0.00';
  const legitPct = total > 0 ? ((legitimateCount / total) * 100).toFixed(2) : '0.00';

  const data = [
    { name: 'Legitimate', value: legitimateCount, color: '#27845B' },
    { name: 'Fraud', value: fraudCount, color: '#C44545' },
  ];

  return (
    <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg p-5 flex flex-col justify-between">
      <div>
        <h2 className="text-[15px] font-semibold text-[#202938]">
          Fraud Distribution
        </h2>
        <p className="text-[12px] text-[#6B7280] mt-0.5">
          Share of legitimate vs flagged transactions
        </p>
      </div>

      <div className="h-48 w-full my-2 relative">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius={56}
              outerRadius={76}
              paddingAngle={2}
              dataKey="value"
              stroke="none"
            >
              {data.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                backgroundColor: '#FFFFFF',
                border: '1px solid #E5E7EB',
                borderRadius: '6px',
                fontSize: '12px',
                color: '#202938',
                boxShadow: '0 1px 3px rgba(0, 0, 0, 0.06)',
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-[18px] font-semibold text-[#202938] tabular-nums">
            {fraudPct}%
          </span>
          <span className="text-[11px] text-[#6B7280]">Fraud Rate</span>
        </div>
      </div>

      <div className="space-y-2 pt-3 border-t border-[#E5E7EB] text-[12px]">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-[#6B7280]">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#27845B]" />
            <span>Legitimate</span>
          </span>
          <span className="text-[#202938] font-medium tabular-nums">
            {legitimateCount.toLocaleString()} ({legitPct}%)
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-[#6B7280]">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#C44545]" />
            <span>Fraud</span>
          </span>
          <span className="text-[#C44545] font-medium tabular-nums">
            {fraudCount.toLocaleString()} ({fraudPct}%)
          </span>
        </div>
      </div>
    </div>
  );
}
