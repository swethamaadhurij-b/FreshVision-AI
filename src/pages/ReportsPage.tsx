import { useMemo, useState } from 'react';
import { FileDown, FileSpreadsheet, FileText } from 'lucide-react';
import type { AuthUser, FreshnessStatus, InspectionRecord } from '../types.ts';
import {
  exportInspectionsCsv,
  exportInspectionsPdf,
  formatDateShort,
} from '../utils/reports.ts';

interface ReportsPageProps {
  records: InspectionRecord[];
  user: AuthUser | null;
}

export function ReportsPage({ records, user }: ReportsPageProps) {
  const [statusFilter, setStatusFilter] = useState<'All' | FreshnessStatus>('All');
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  const filtered = useMemo(() => {
    if (statusFilter === 'All') return records;
    return records.filter((r) => r.prediction === statusFilter);
  }, [records, statusFilter]);

  function handleExportPdf() {
    if (filtered.length === 0) return;
    const scopeLabel =
      statusFilter === 'All' ? 'All Inspection Results' : `${statusFilter} Items Only`;
    const dateStamp = new Date().toISOString().slice(0, 10);
    exportInspectionsPdf(filtered, user, scopeLabel, `freshvision-report-${dateStamp}.pdf`);
    setExportMessage(`Downloaded PDF report with ${filtered.length} records.`);
  }

  function handleExportCsv() {
    if (filtered.length === 0) return;
    const dateStamp = new Date().toISOString().slice(0, 10);
    exportInspectionsCsv(filtered, `freshvision-report-${dateStamp}.csv`);
    setExportMessage(`Downloaded CSV spreadsheet with ${filtered.length} records.`);
  }

  return (
    <div className="space-y-6 panel-enter">
      <div className="pb-4 border-b border-[#DDE4DE]">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#111A14]">Reports</h1>
        <p className="text-sm text-[#4D5E52] mt-1">
          Export formatted PDF summaries and CSV spreadsheets containing inspection dates, produce
          names, freshness results, and confidence scores.
        </p>
      </div>

      {/* Export Controls */}
      <div className="bg-white border border-[#DDE4DE] rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold text-[#111A14]">
              Configure Export Scope
            </h2>
            <p className="text-xs text-[#6F8074]">
              Currently selecting{' '}
              <span className="font-mono font-semibold text-[#111A14] tabular-nums">
                {filtered.length}
              </span>{' '}
              of {records.length} inspection records.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#EFF3EF] rounded-lg">
            {(['All', 'Fresh', 'Rotten', 'Unknown'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => {
                  setStatusFilter(status);
                  setExportMessage(null);
                }}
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#EFF3EF]">
          <div className="flex items-center justify-between gap-4 p-4 rounded-lg border border-[#DDE4DE] bg-[#F6F8F6]">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-white border border-[#DDE4DE] flex items-center justify-center text-[#15803D] shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#111A14]">PDF Inspection Report</p>
                <p className="text-xs text-[#6F8074]">Summary KPIs + paginated table</p>
              </div>
            </div>
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#15803D] hover:bg-[#14532D] disabled:opacity-45 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              Download PDF
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 p-4 rounded-lg border border-[#DDE4DE] bg-[#F6F8F6]">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-white border border-[#DDE4DE] flex items-center justify-center text-[#0E3D22] shrink-0">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#111A14]">CSV Data Export</p>
                <p className="text-xs text-[#6F8074]">Excel & Pandas compatible sheet</p>
              </div>
            </div>
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0E3D22] hover:bg-[#111A14] disabled:opacity-45 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              Download CSV
            </button>
          </div>
        </div>

        {exportMessage && (
          <p className="text-xs font-medium text-[#15803D]">{exportMessage}</p>
        )}
      </div>

      {/* Preview Table */}
      <div className="bg-white border border-[#DDE4DE] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#DDE4DE] flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-[#111A14]">Report Preview</h2>
          <span className="text-xs text-[#6F8074] tabular-nums">
            Showing {Math.min(filtered.length, 50)} of {filtered.length} rows
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#6F8074]">
            No inspection records match the selected scope. Inspect produce images first to export
            reports.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#DDE4DE] bg-[#F6F8F6] text-xs font-semibold text-[#4D5E52]">
                  <th className="py-2.5 px-4">Date & Time</th>
                  <th className="py-2.5 px-4">Produce Name</th>
                  <th className="py-2.5 px-4">Image File</th>
                  <th className="py-2.5 px-4">Freshness Result</th>
                  <th className="py-2.5 px-4 text-right">Confidence</th>
                  <th className="py-2.5 px-4">Shelf Life</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFF3EF] text-xs">
                {filtered.slice(0, 50).map((r) => (
                  <tr key={r.id} className="hover:bg-[#F6F8F6]/70">
                    <td className="py-2.5 px-4 text-[#6F8074] whitespace-nowrap tabular-nums">
                      {formatDateShort(r.createdAt)}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-[#111A14]">{r.produceType}</td>
                    <td className="py-2.5 px-4 text-[#4D5E52] truncate max-w-[180px]">
                      {r.fileName}
                    </td>
                    <td className="py-2.5 px-4 font-semibold">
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
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right text-[#111A14]">
                      {r.confidence.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-4 text-[#4D5E52]">{r.estimatedShelfLife}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
