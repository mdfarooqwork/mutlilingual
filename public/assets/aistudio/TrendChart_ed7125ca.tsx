import React, { useState } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from "recharts";
import { TrendPoint, Aspect } from "../../types";
import { TrendingUp, Filter, ArrowUpRight, ArrowDownRight } from "lucide-react";

interface TrendChartProps {
  trends: TrendPoint[];
  aspects: Aspect[];
}

export const TrendChart: React.FC<TrendChartProps> = ({ trends, aspects }) => {
  const [selectedAspect, setSelectedAspect] = useState<string>("overall");

  // Determine available aspect keys from trend data
  const availableAspects = React.useMemo(() => {
    const names = new Set<string>();
    trends.forEach((t) => {
      if (t.aspects) {
        Object.keys(t.aspects).forEach((k) => names.add(k));
      }
    });
    // Also add names from aspects prop if available
    aspects.forEach((a) => names.add(a.name));
    return Array.from(names);
  }, [trends, aspects]);

  // Transform data based on overall vs aspect selection
  const chartData = React.useMemo(() => {
    return trends.map((point) => {
      if (selectedAspect === "overall" || !point.aspects || !point.aspects[selectedAspect]) {
        return {
          month: point.month.slice(0, 3),
          fullMonth: point.month,
          Positive: point.positive,
          Neutral: point.neutral,
          Negative: point.negative,
        };
      }

      const aspectPoint = point.aspects[selectedAspect];
      return {
        month: point.month.slice(0, 3),
        fullMonth: point.month,
        Positive: aspectPoint.positive,
        Neutral: aspectPoint.neutral,
        Negative: aspectPoint.negative,
      };
    });
  }, [trends, selectedAspect]);

  // Calculate trajectory (start vs end of window)
  const firstPoint = chartData[0];
  const lastPoint = chartData[chartData.length - 1];
  const deltaPositive = (lastPoint?.Positive || 0) - (firstPoint?.Positive || 0);

  return (
    <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-2xs sm:p-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-5 gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-xl font-bold tracking-tight text-slate-900">
              How customer sentiment is changing
            </h3>
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
              Longitudinal Analysis
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 font-medium">
            Track how customer perception has evolved over time. Select an aspect to evaluate if complaints are declining or increasing.
          </p>
        </div>

        {/* Aspect Selector Dropdown */}
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <label
            htmlFor="aspect-trend-selector"
            className="flex items-center gap-1.5 text-xs font-bold text-slate-600"
          >
            <Filter className="h-3.5 w-3.5 text-slate-400" />
            <span>Analyze aspect:</span>
          </label>
          <select
            id="aspect-trend-selector"
            value={selectedAspect}
            onChange={(e) => setSelectedAspect(e.target.value)}
            className="h-9 rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-xs font-bold text-slate-900 transition hover:border-slate-300 focus:border-indigo-600 focus:bg-white focus:outline-none shadow-2xs"
          >
            <option value="overall">Overall Product Sentiment</option>
            {availableAspects.map((name) => (
              <option key={name} value={name}>
                Aspect: {name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Trajectory pill banner */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50/70 p-3.5 border border-slate-100 text-xs">
        <div className="flex items-center gap-2">
          <span className="text-slate-500 font-medium">Active Dimension:</span>
          <span className="font-bold text-slate-900">
            {selectedAspect === "overall" ? "Overall Product" : selectedAspect}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-slate-500 font-medium">6-Month Trend:</span>
          <div
            className={`inline-flex items-center gap-1 font-bold ${
              deltaPositive >= 0 ? "text-emerald-700" : "text-rose-700"
            }`}
          >
            {deltaPositive >= 0 ? (
              <ArrowUpRight className="h-4 w-4 text-emerald-600" />
            ) : (
              <ArrowDownRight className="h-4 w-4 text-rose-600" />
            )}
            <span>
              {deltaPositive >= 0 ? `+${deltaPositive}%` : `${deltaPositive}%`} Positive shift
            </span>
          </div>
        </div>
      </div>

      {/* Chart container */}
      <div className="mt-6 h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={chartData}
            margin={{ top: 10, right: 15, left: -20, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
            <XAxis
              dataKey="month"
              tickLine={false}
              axisLine={{ stroke: "#E2E8F0" }}
              tick={{ fill: "#64748B", fontSize: 12, fontWeight: 500 }}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              domain={[0, 100]}
              tick={{ fill: "#94A3B8", fontSize: 11 }}
              tickFormatter={(v) => `${v}%`}
            />
            <Tooltip
              formatter={(val: any, name: any) => [`${val}%`, name]}
              labelFormatter={(_, payload) =>
                payload && payload[0] ? (payload[0].payload as any).fullMonth : ""
              }
              contentStyle={{
                backgroundColor: "#0F172A",
                borderRadius: "12px",
                border: "none",
                fontSize: "12px",
                color: "#FFFFFF",
                boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.2)",
              }}
            />
            <Legend
              verticalAlign="top"
              align="right"
              iconType="circle"
              wrapperStyle={{ paddingBottom: "12px", fontSize: "12px", fontWeight: 600 }}
            />
            <Line
              type="monotone"
              dataKey="Positive"
              stroke="#10B981"
              strokeWidth={3}
              dot={{ r: 4, fill: "#10B981", strokeWidth: 2, stroke: "#FFFFFF" }}
              activeDot={{ r: 6 }}
            />
            <Line
              type="monotone"
              dataKey="Neutral"
              stroke="#64748B"
              strokeWidth={2}
              strokeDasharray="4 4"
              dot={{ r: 3, fill: "#64748B" }}
            />
            <Line
              type="monotone"
              dataKey="Negative"
              stroke="#EF4444"
              strokeWidth={2.5}
              dot={{ r: 4, fill: "#EF4444", strokeWidth: 2, stroke: "#FFFFFF" }}
              activeDot={{ r: 6 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
