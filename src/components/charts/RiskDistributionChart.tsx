import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { RiskLevel } from '../../types/fraud';

interface RiskBucket {
  bucket: RiskLevel;
  count: number;
  percentage: number;
}

interface RiskDistributionChartProps {
  data: RiskBucket[];
  sourceLabel?: string;
}

const BUCKET_COLORS: Record<RiskLevel, string> = {
  Low: '#27845B',
  Medium: '#315E91',
  High: '#B7791F',
  Critical: '#C44545',
};

export function RiskDistributionChart({ data }: RiskDistributionChartProps) {
  return (
    <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg p-5">
      <div className="mb-4">
        <h2 className="text-[15px] font-semibold text-[#202938]">
          Risk Tier Distribution
        </h2>
        <p className="text-[12px] text-[#6B7280] mt-0.5">
          Transactions grouped by probability risk tier
        </p>
      </div>

      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
            <XAxis
              dataKey="bucket"
              stroke="#E5E7EB"
              tick={{ fill: '#6B7280', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              stroke="#E5E7EB"
              tick={{ fill: '#6B7280', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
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
            <Bar dataKey="count" name="Transactions" radius={[4, 4, 0, 0]} maxBarSize={44}>
              {data.map((entry) => (
                <Cell key={entry.bucket} fill={BUCKET_COLORS[entry.bucket]} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
