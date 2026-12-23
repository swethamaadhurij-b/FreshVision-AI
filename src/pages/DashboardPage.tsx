import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, ScanLine } from 'lucide-react';
import type { AppPage, InspectionRecord } from '../types.ts';
import { formatDateShort } from '../utils/reports.ts';

interface DashboardPageProps {
  records: InspectionRecord[];
  onNavigate: (page: AppPage) => void;
}

export function DashboardPage({ records, onNavigate }: DashboardPageProps) {
  const total = records.length;
  const freshCount = records.filter((r) => r.prediction === 'Fresh').length;
  const rottenCount = records.filter((r) => r.prediction === 'Rotten').length;
  const unknownCount = records.filter((r) => r.prediction === 'Unknown').length;
  const classifiedTotal = freshCount + rottenCount;
  const freshnessRate = classifiedTotal > 0 ? (freshCount / classifiedTotal) * 100 : 0;

  const pieData = [
    { name: 'Fresh', value: freshCount, color: '#15803D' },
    { name: 'Rotten', value: rottenCount, color: '#DC2626' },
    { name: 'Unknown', value: unknownCount, color: '#D97706' },
  ].filter((d) => d.value > 0);

  // Produce-wise top 6 breakdown
  const produceMap = new Map<string, { produce: string; Fresh: number; Rotten: number }>();
  records.forEach((r) => {
    if (r.prediction === 'Unknown') return;
    const entry = produceMap.get(r.produceType) ?? {
      produce: r.produceType,
      Fresh: 0,
      Rotten: 0,
    };
    if (r.prediction === 'Fresh') entry.Fresh += 1;
    else entry.Rotten += 1;
    produceMap.set(r.produceType, entry);
  });
  const produceChartData = Array.from(produceMap.values())
    .sort((a, b) => b.Fresh + b.Rotten - (a.Fresh + a.Rotten))
    .slice(0, 6);

  return (
    <div className="space-y-6 panel-enter">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[#DDE4DE]">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#111A14]">Dashboard</h1>
          <p className="text-sm text-[#4D5E52] mt-1">
            Overview of produce freshness inspections, quality ratios, and recent activity.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('detect')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#15803D] hover:bg-[#14532D] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ScanLine className="w-4 h-4" />
          New Inspection
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#DDE4DE] rounded-xl p-5 space-y-1.5">
          <p className="text-xs font-medium text-[#6F8074]">Total Inspections</p>
          <p className="font-mono text-3xl font-semibold text-[#111A14] tabular-nums">{total}</p>
        </div>
        <div className="bg-white border border-[#DDE4DE] rounded-xl p-5 space-y-1.5">
          <p className="text-xs font-medium text-[#6F8074]">Fresh Items</p>
          <p className="font-mono text-3xl font-semibold text-[#15803D] tabular-nums">
            {freshCount}
          </p>
        </div>
        <div className="bg-white border border-[#DDE4DE] rounded-xl p-5 space-y-1.5">
          <p className="text-xs font-medium text-[#6F8074]">Rotten Items</p>
          <p className="font-mono text-3xl font-semibold text-[#DC2626] tabular-nums">
            {rottenCount}
          </p>
        </div>
        <div className="bg-white border border-[#DDE4DE] rounded-xl p-5 space-y-1.5">
          <p className="text-xs font-medium text-[#6F8074]">Freshness Percentage</p>
          <p className="font-mono text-3xl font-semibold text-[#111A14] tabular-nums">
            {classifiedTotal > 0 ? `${freshnessRate.toFixed(1)}%` : '—'}
          </p>
        </div>
      </div>

      {total === 0 ? (
        <div className="bg-white border border-[#DDE4DE] rounded-xl p-10 text-center space-y-4">
          <p className="font-display text-lg font-semibold text-[#111A14]">
            No inspections logged yet
          </p>
          <p className="text-sm text-[#4D5E52] max-w-md mx-auto">
            Upload a fruit or vegetable photo or click one of the built-in studio samples to start
            populating your dashboard metrics and charts.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('detect')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#15803D] hover:bg-[#14532D] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            Run First Inspection
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <>
          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white border border-[#DDE4DE] rounded-xl p-5 space-y-4">
              <h2 className="font-display text-base font-semibold text-[#111A14]">
                Classification Distribution
              </h2>
              <div className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={58}
                      outerRadius={88}
                      paddingAngle={2}
                    >
                      {pieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#DDE4DE',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-[#4D5E52]">
                {pieData.map((d) => (
                  <span key={d.name} className="inline-flex items-center gap-1.5 tabular-nums">
                    <span
                      className="w-2.5 h-2.5 rounded-sm inline-block"
                      style={{ backgroundColor: d.color }}
                    />
                    {d.name}: {d.value}
                  </span>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 bg-white border border-[#DDE4DE] rounded-xl p-5 space-y-4">
              <h2 className="font-display text-base font-semibold text-[#111A14]">
                Fresh vs. Rotten by Produce Type
              </h2>
              {produceChartData.length === 0 ? (
                <div className="h-[240px] flex items-center justify-center text-xs text-[#6F8074]">
                  No Fresh or Rotten items classified yet.
                </div>
              ) : (
                <div className="h-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={produceChartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#EFF3EF" vertical={false} />
                      <XAxis dataKey="produce" tick={{ fontSize: 12, fill: '#4D5E52' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#4D5E52' }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#FFFFFF',
                          borderColor: '#DDE4DE',
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="Fresh" fill="#15803D" radius={[4, 4, 0, 0]} maxBarSize={34} />
                      <Bar dataKey="Rotten" fill="#DC2626" radius={[4, 4, 0, 0]} maxBarSize={34} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Recent Inspection Table */}
          <div className="bg-white border border-[#DDE4DE] rounded-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#DDE4DE]">
              <h2 className="font-display text-base font-semibold text-[#111A14]">
                Recent Inspection History
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('history')}
                className="text-xs font-semibold text-[#15803D] hover:underline whitespace-nowrap cursor-pointer"
              >
                View All ({total})
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#DDE4DE] bg-[#F6F8F6] text-xs font-semibold text-[#4D5E52]">
                    <th className="py-2.5 px-4">Produce</th>
                    <th className="py-2.5 px-4">Image Name</th>
                    <th className="py-2.5 px-4">Result</th>
                    <th className="py-2.5 px-4 text-right">Confidence</th>
                    <th className="py-2.5 px-4 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFF3EF] text-sm">
                  {records.slice(0, 6).map((r) => (
                    <tr key={r.id} className="hover:bg-[#F6F8F6]/70">
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-2.5">
                          {r.thumbnailData && (
                            <img
                              src={r.thumbnailData}
                              alt={r.produceType}
                              referrerPolicy="no-referrer"
                              className="w-8 h-8 rounded object-cover border border-[#DDE4DE] shrink-0"
                            />
                          )}
                          <span className="font-medium text-[#111A14] text-xs">{r.produceType}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-[#4D5E52] truncate max-w-[180px]">
                        {r.fileName}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-semibold">
                        <span
                          className={
                            r.prediction === 'Fresh'
                              ? 'text-[#15803D]'
                              : r.prediction === 'Rotten'
                                ? 'text-[#DC2626]'
                                : 'text-[#B45309]'
                          }
                        >
                          {r.prediction}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-xs font-mono tabular-nums text-right text-[#111A14]">
                        {r.confidence.toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-4 text-xs text-[#6F8074] text-right whitespace-nowrap tabular-nums">
                        {formatDateShort(r.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
