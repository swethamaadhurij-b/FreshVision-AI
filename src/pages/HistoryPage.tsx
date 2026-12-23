import { useMemo, useState } from 'react';
import { Search, Trash2, X } from 'lucide-react';
import { GradCamCanvas } from '../components/GradCamCanvas.tsx';
import type { FreshnessStatus, InspectionRecord } from '../types.ts';
import { formatDateShort } from '../utils/reports.ts';

interface HistoryPageProps {
  records: InspectionRecord[];
  onDelete: (id: string) => void;
  onClearAll: () => void;
}

export function HistoryPage({ records, onDelete, onClearAll }: HistoryPageProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | FreshnessStatus>('All');
  const [selected, setSelected] = useState<InspectionRecord | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      if (statusFilter !== 'All' && r.prediction !== statusFilter) return false;
      if (!q) return true;
      return (
        r.produceType.toLowerCase().includes(q) ||
        r.fileName.toLowerCase().includes(q) ||
        r.summary.toLowerCase().includes(q)
      );
    });
  }, [records, search, statusFilter]);

  return (
    <div className="space-y-6 panel-enter">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[#DDE4DE]">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#111A14]">
            Inspection History
          </h1>
          <p className="text-sm text-[#4D5E52] mt-1">
            Search, filter, review visual heatmaps, or manage saved inspection records.
          </p>
        </div>
        {records.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#DDE4DE] bg-white text-xs font-medium text-[#6F8074] hover:text-[#DC2626] hover:border-[#FECACA] transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear All
          </button>
        )}
      </div>

      {/* Search & Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-[#6F8074] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search produce type or file name..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#DDE4DE] bg-white text-sm text-[#111A14] placeholder:text-[#9AA89D] focus:border-[#15803D]"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#EFF3EF] rounded-lg">
          {(['All', 'Fresh', 'Rotten', 'Unknown'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === status
                  ? 'bg-white text-[#111A14] shadow-xs'
                  : 'text-[#4D5E52] hover:text-[#111A14]'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-[#DDE4DE] rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="font-display text-base font-semibold text-[#111A14]">
              {records.length === 0 ? 'No inspections recorded yet' : 'No matching records found'}
            </p>
            <p className="text-xs text-[#6F8074]">
              {records.length === 0
                ? 'Inspect an image in the Detection workspace to populate your history log.'
                : 'Try adjusting your search query or freshness status filter.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#DDE4DE] bg-[#F6F8F6] text-xs font-semibold text-[#4D5E52]">
                  <th className="py-3 px-4">Image & File</th>
                  <th className="py-3 px-4">Produce Type</th>
                  <th className="py-3 px-4">Freshness Status</th>
                  <th className="py-3 px-4 text-right">Confidence</th>
                  <th className="py-3 px-4 text-right">Date</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFF3EF] text-sm">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-[#F6F8F6]/70">
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-3">
                        {r.thumbnailData ? (
                          <img
                            src={r.thumbnailData}
                            alt={r.fileName}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-md object-cover border border-[#DDE4DE] shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-md bg-[#EFF3EF] border border-[#DDE4DE] shrink-0" />
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[#111A14] truncate max-w-[180px]">
                            {r.fileName}
                          </p>
                          <p className="text-[11px] text-[#6F8074] capitalize">
                            {r.source}
                            {r.syncedToDb ? ' · SQLite' : ' · Local'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-[#111A14]">
                      <span className="font-medium">{r.produceType}</span>
                      <span className="text-[#6F8074]"> · {r.category}</span>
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
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setSelected(r)}
                          className="text-xs font-semibold text-[#15803D] hover:underline cursor-pointer"
                        >
                          Inspect
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (selected?.id === r.id) setSelected(null);
                            onDelete(r.id);
                          }}
                          aria-label={`Delete ${r.fileName}`}
                          className="text-[#6F8074] hover:text-[#DC2626] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Inspection Detail Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#111A14]/45 backdrop-blur-[1px]"
          onClick={() => setSelected(null)}
        >
          <div
            className="bg-white rounded-xl border border-[#DDE4DE] max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#DDE4DE]">
              <div>
                <h2 className="font-display text-xl font-bold text-[#111A14]">
                  {selected.produceType} — {selected.prediction}
                </h2>
                <p className="text-xs text-[#6F8074] mt-0.5">
                  {selected.fileName} · {selected.confidence.toFixed(1)}% confidence ·{' '}
                  {formatDateShort(selected.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close detail view"
                className="p-1.5 rounded-lg text-[#4D5E52] hover:bg-[#EFF3EF] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-[#4D5E52] leading-relaxed">{selected.summary}</p>

            {selected.thumbnailData && (
              <GradCamCanvas
                imageUrl={selected.thumbnailData}
                fileName={selected.fileName}
                prediction={selected.prediction}
                attentionRegions={selected.attentionRegions}
              />
            )}

            <div className="pt-3 border-t border-[#DDE4DE] space-y-1.5">
              <p className="text-xs font-semibold text-[#111A14]">Storage Recommendations</p>
              <ul className="text-xs text-[#4D5E52] space-y-1">
                {selected.storageRecommendations.map((tip, i) => (
                  <li key={i}>
                    {i + 1}. {tip}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
