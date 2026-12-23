import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight } from 'lucide-react';
import type { AppPage, InspectionRecord } from '../types.ts';

interface AnalyticsPageProps {
  records: InspectionRecord[];
  onNavigate: (page: AppPage) => void;
}

function getIsoWeekLabel(date: Date): string {
  const tmp = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((tmp.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `W${weekNo} ${tmp.getUTCFullYear()}`;
}

export function AnalyticsPage({ records, onNavigate }: AnalyticsPageProps) {
  const [timeframe, setTimeframe] = useState<'daily' | 'weekly'>('daily');

  const stats = useMemo(() => {
    const fresh = records.filter((r) => r.prediction === 'Fresh').length;
    const rotten = records.filter((r) => r.prediction === 'Rotten').length;
    const unknown = records.filter((r) => r.prediction === 'Unknown').length;
    const avgConf =
      records.length > 0
        ? records.reduce((s, r) => s + r.confidence, 0) / records.length
        : 0;
    const avgFreshnessScore =
      records.length > 0
        ? records.reduce((s, r) => s + r.freshnessScore, 0) / records.length
        : 0;
    return { fresh, rotten, unknown, avgConf, avgFreshnessScore };
  }, [records]);

  const trendData = useMemo(() => {
    const buckets = new Map<string, { label: string; Fresh: number; Rotten: number; Unknown: number }>();
    const sorted = [...records].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
    sorted.forEach((r) => {
      const d = new Date(r.createdAt);
      const key =
        timeframe === 'daily'
          ? d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
          : getIsoWeekLabel(d);
      const entry = buckets.get(key) ?? { label: key, Fresh: 0, Rotten: 0, Unknown: 0 };
      entry[r.prediction] += 1;
      buckets.set(key, entry);
    });
    return Array.from(buckets.values());
  }, [records, timeframe]);

  const produceBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { produce: string; Fresh: number; Rotten: number; total: number; freshnessPct: number }
    >();
    records.forEach((r) => {
      if (r.prediction === 'Unknown') return;
      const entry = map.get(r.produceType) ?? {
        produce: r.produceType,
        Fresh: 0,
        Rotten: 0,
        total: 0,
        freshnessPct: 0,
      };
      if (r.prediction === 'Fresh') entry.Fresh += 1;
      else entry.Rotten += 1;
      entry.total += 1;
      entry.freshnessPct = Math.round((entry.Fresh / entry.total) * 100);
      map.set(r.produceType, entry);
    });
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [records]);

  const confidenceBuckets = useMemo(() => {
    const bins = [
      { range: '0–50%', count: 0 },
      { range: '50–70%', count: 0 },
      { range: '70–85%', count: 0 },
      { range: '85–95%', count: 0 },
      { range: '95–100%', count: 0 },
    ];
    records.forEach((r) => {
      if (r.confidence < 50) bins[0].count += 1;
      else if (r.confidence < 70) bins[1].count += 1;
      else if (r.confidence < 85) bins[2].count += 1;
      else if (r.confidence < 95) bins[3].count += 1;
      else bins[4].count += 1;
    });
    return bins;
  }, [records]);

  return (
    <div className="space-y-6 panel-enter">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[#DDE4DE]">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#111A14]">Analytics</h1>
          <p className="text-sm text-[#4D5E52] mt-1">
            Compare Fresh versus Rotten outcomes across time windows, produce types, and confidence
            bands.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#EFF3EF] rounded-lg">
          <button
            type="button"
            onClick={() => setTimeframe('daily')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              timeframe === 'daily'
                ? 'bg-white text-[#111A14] shadow-xs'
                : 'text-[#4D5E52] hover:text-[#111A14]'
            }`}
          >
            Daily
          </button>
          <button
            type="button"
            onClick={() => setTimeframe('weekly')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              timeframe === 'weekly'
                ? 'bg-white text-[#111A14] shadow-xs'
                : 'text-[#4D5E52] hover:text-[#111A14]'
            }`}
          >
            Weekly
          </button>
        </div>
      </div>

      {records.length === 0 ? (
        <div className="bg-white border border-[#DDE4DE] rounded-xl p-10 text-center space-y-4">
          <p className="font-display text-lg font-semibold text-[#111A14]">
            No analytics data available yet
          </p>
          <p className="text-sm text-[#4D5E52] max-w-md mx-auto">
            Run one or more single or batch inspections to generate real freshness trends and
            produce comparisons.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('detect')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#15803D] hover:bg-[#14532D] text-white text-sm font-semibold cursor-pointer"
          >
            Go to Detection
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#DDE4DE] rounded-xl p-5 space-y-1">
              <p className="text-xs text-[#6F8074]">Fresh vs. Rotten Ratio</p>
              <p className="font-mono text-2xl font-semibold text-[#111A14] tabular-nums">
                {stats.fresh} : {stats.rotten}
              </p>
            </div>
            <div className="bg-white border border-[#DDE4DE] rounded-xl p-5 space-y-1">
              <p className="text-xs text-[#6F8074]">Average Confidence</p>
              <p className="font-mono text-2xl font-semibold text-[#15803D] tabular-nums">
                {stats.avgConf.toFixed(1)}%
              </p>
            </div>
            <div className="bg-white border border-[#DDE4DE] rounded-xl p-5 space-y-1">
              <p className="text-xs text-[#6F8074]">Avg Freshness Score</p>
              <p className="font-mono text-2xl font-semibold text-[#111A14] tabular-nums">
                {stats.avgFreshnessScore.toFixed(0)}/100
              </p>
            </div>
            <div className="bg-white border border-[#DDE4DE] rounded-xl p-5 space-y-1">
              <p className="text-xs text-[#6F8074]">Flagged / Unknown</p>
              <p className="font-mono text-2xl font-semibold text-[#B45309] tabular-nums">
                {stats.unknown}
              </p>
            </div>
          </div>

          {/* Trend Chart */}
          <div className="bg-white border border-[#DDE4DE] rounded-xl p-5 space-y-4">
            <h2 className="font-display text-base font-semibold text-[#111A14]">
              {timeframe === 'daily' ? 'Daily' : 'Weekly'} Inspection Volume
            </h2>
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EFF3EF" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#4D5E52' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#4D5E52' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#DDE4DE',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Area
                    type="monotone"
                    dataKey="Fresh"
                    stroke="#15803D"
                    fill="#DCFCE7"
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="Rotten"
                    stroke="#DC2626"
                    fill="#FEE2E2"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Produce-Wise Stacked Comparison */}
            <div className="lg:col-span-7 bg-white border border-[#DDE4DE] rounded-xl p-5 space-y-4">
              <h2 className="font-display text-base font-semibold text-[#111A14]">
                Produce-Wise Freshness Analysis
              </h2>
              {produceBreakdown.length === 0 ? (
                <p className="text-xs text-[#6F8074] py-16 text-center">
                  No classified produce records yet.
                </p>
              ) : (
                <div className="h-[280px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={produceBreakdown}
                      layout="vertical"
                      margin={{ top: 4, right: 16, left: 24, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#EFF3EF" horizontal={false} />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: '#4D5E52' }} />
                      <YAxis
                        type="category"
                        dataKey="produce"
                        width={90}
                        tick={{ fontSize: 12, fill: '#111A14' }}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#FFFFFF',
                          borderColor: '#DDE4DE',
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar dataKey="Fresh" stackId="a" fill="#15803D" radius={[0, 0, 0, 0]} maxBarSize={26} />
                      <Bar dataKey="Rotten" stackId="a" fill="#DC2626" radius={[0, 4, 4, 0]} maxBarSize={26} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Confidence Distribution */}
            <div className="lg:col-span-5 bg-white border border-[#DDE4DE] rounded-xl p-5 space-y-4">
              <h2 className="font-display text-base font-semibold text-[#111A14]">
                Confidence Distribution
              </h2>
              <div className="h-[280px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={confidenceBuckets}
                    margin={{ top: 8, right: 8, left: -16, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#EFF3EF" vertical={false} />
                    <XAxis dataKey="range" tick={{ fontSize: 11, fill: '#4D5E52' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#4D5E52' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#DDE4DE',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" name="Inspections" fill="#0E3D22" radius={[4, 4, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
