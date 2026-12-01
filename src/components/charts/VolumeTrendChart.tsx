import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

interface VolumePoint {
  period: string;
  total: number;
  fraud: number;
  legitimate: number;
}

interface VolumeTrendChartProps {
  data: VolumePoint[];
  sourceLabel?: string;
}

export function VolumeTrendChart({ data }: VolumeTrendChartProps) {
  return (
    <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
        <div>
          <h2 className="text-[15px] font-semibold text-[#202938]">
            Transaction Activity
          </h2>
          <p className="text-[12px] text-[#6B7280] mt-0.5">
            Total analyzed volume vs flagged fraud over time
          </p>
        </div>
        <div className="flex items-center gap-4 text-[12px] text-[#6B7280] shrink-0">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#315E91]" />
            <span>Total</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#C44545]" />
            <span>Fraud</span>
          </span>
        </div>
      </div>

      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
            <XAxis
              dataKey="period"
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
            <Area
              type="monotone"
              dataKey="total"
              name="Total Transactions"
              stroke="#315E91"
              strokeWidth={2}
              fill="#315E91"
              fillOpacity={0.08}
            />
            <Area
              type="monotone"
              dataKey="fraud"
              name="Flagged Fraud"
              stroke="#C44545"
              strokeWidth={2}
              fill="#C44545"
              fillOpacity={0.08}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
