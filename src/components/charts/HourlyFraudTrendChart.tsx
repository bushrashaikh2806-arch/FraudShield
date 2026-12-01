import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

interface HourlyTrendPoint {
  hour: string;
  fraud_count: number;
  avg_risk_score: number;
}

interface HourlyFraudTrendChartProps {
  data: HourlyTrendPoint[];
  sourceLabel?: string;
}

export function HourlyFraudTrendChart({ data }: HourlyFraudTrendChartProps) {
  const peakPoint =
    data.length > 0
      ? data.reduce((best, cur) =>
          cur.fraud_count > best.fraud_count ? cur : best
        )
      : null;

  const peakLabel =
    peakPoint && peakPoint.fraud_count > 0
      ? `Peak: ${peakPoint.hour} (${peakPoint.fraud_count})`
      : 'No flagged fraud';

  return (
    <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
        <div>
          <h2 className="text-[15px] font-semibold text-[#202938]">
            Hourly Fraud Trend
          </h2>
          <p className="text-[12px] text-[#6B7280] mt-0.5">
            Flagged incidents grouped by hour of day
          </p>
        </div>
        <span className="text-[12px] font-medium text-[#315E91] shrink-0 tabular-nums">
          {peakLabel}
        </span>
      </div>

      {data.length === 0 ? (
        <div className="h-56 flex items-center justify-center text-[13px] text-[#6B7280] border border-dashed border-[#E5E7EB] rounded-md">
          No hourly transaction data available for the active filter.
        </div>
      ) : (
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
              <XAxis
                dataKey="hour"
                stroke="#E5E7EB"
                tick={{ fill: '#6B7280', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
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
              <Line
                type="monotone"
                dataKey="fraud_count"
                name="Flagged Incidents"
                stroke="#315E91"
                strokeWidth={2}
                dot={{ r: 3, fill: '#315E91', strokeWidth: 0 }}
                activeDot={{ r: 4, fill: '#315E91' }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
