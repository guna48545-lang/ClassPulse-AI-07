import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Download,
  Eye,
  FileText,
  Printer,
  X,
} from 'lucide-react';
import { useToast } from '../contexts/ToastContext';
import { apiRequest, downloadAuthenticatedFile } from '../services/api';
import type { Classroom, SessionReport } from '../types';

export function ReportsPage() {
  const { showToast } = useToast();

  const [reports, setReports] = useState<SessionReport[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [classroomId, setClassroomId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(true);

  const [selectedReport, setSelectedReport] = useState<SessionReport | null>(null);
  const [compareIds, setCompareIds] = useState<number[]>([]);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (classroomId) qs.set('classroomId', classroomId);
      if (dateFrom) qs.set('dateFrom', dateFrom);
      if (dateTo) qs.set('dateTo', dateTo);

      const [rRes, cRes] = await Promise.all([
        apiRequest<{ reports: SessionReport[] }>(`/api/reports?${qs.toString()}`),
        apiRequest<{ classrooms: Classroom[] }>('/api/classrooms'),
      ]);
      setReports(rRes.reports);
      setClassrooms(cRes.classrooms);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load reports', 'error');
    } finally {
      setLoading(false);
    }
  }, [classroomId, dateFrom, dateTo, showToast]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const toggleCompare = (id: number) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  };

  const compared = compareIds
    .map((id) => reports.find((r) => r.id === id))
    .filter((r): r is SessionReport => Boolean(r));

  const handleDownloadCsv = async (id: number) => {
    try {
      await downloadAuthenticatedFile(`/api/reports/${id}/export`, `classpulse-report-${id}.csv`);
      showToast('Session report exported (no biometric data included)', 'success');
    } catch {
      showToast('Export failed', 'error');
    }
  };

  const parseRecs = (json: string): string[] => {
    try {
      const parsed = JSON.parse(json);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Session Reports
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Review session attendance, engagement summaries, side-by-side comparisons, and biometric-free exports.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap self-start"
        >
          <Printer className="w-4 h-4" />
          Print Current View
        </button>
      </div>

      {/* Filters */}
      <div className="no-print flex flex-wrap items-center gap-3">
        <select
          value={classroomId}
          onChange={(e) => setClassroomId(e.target.value)}
          aria-label="Filter reports by classroom"
          className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] text-xs"
        >
          <option value="">All Classrooms</option>
          {classrooms.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} · {c.name}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          aria-label="Filter from date"
          className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] text-xs font-mono"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          aria-label="Filter to date"
          className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] text-xs font-mono"
        />
      </div>

      {/* Side-by-Side Comparison */}
      {compared.length === 2 && (
        <div className="rounded-xl border border-indigo-500/40 bg-white dark:bg-[#151D2E] p-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <ArrowLeftRight className="w-4 h-4 text-indigo-500" />
              Session Comparison
            </div>
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
            >
              Clear Comparison
            </button>
          </div>
          <div className="grid md:grid-cols-2 gap-6 text-xs">
            {compared.map((rep) => (
              <div key={rep.id} className="space-y-2">
                <div className="font-semibold text-sm text-slate-900 dark:text-white">
                  {rep.classroom_code} · {rep.title}
                </div>
                <div className="font-mono text-slate-500 dark:text-slate-400">
                  {rep.report_date} · {rep.start_time || '--'} – {rep.end_time || '--'}
                </div>
                <div className="grid grid-cols-3 gap-2 pt-2 font-mono tabular-nums">
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B1020]">
                    <div className="text-[10px] text-slate-500">Attendance</div>
                    <div className="text-sm font-bold">{rep.attendance_pct}%</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B1020]">
                    <div className="text-[10px] text-slate-500">Present</div>
                    <div className="text-sm font-bold">
                      {rep.present_count}/{rep.total_students}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B1020]">
                    <div className="text-[10px] text-slate-500">Engagement</div>
                    <div className="text-sm font-bold text-indigo-500">{rep.engagement_score}</div>
                  </div>
                </div>
                <p className="text-slate-600 dark:text-slate-400 pt-1">{rep.observations}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Reports List */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-12 rounded-lg bg-slate-100 dark:bg-slate-800/50 animate-pulse" />
            ))}
          </div>
        ) : reports.length === 0 ? (
          <div className="p-12 text-center">
            <FileText className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="mt-3 text-sm font-medium text-slate-900 dark:text-white">No reports available</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Complete a live monitoring session to generate a new report.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="no-print py-3 px-4 font-medium">Compare</th>
                  <th className="py-3 px-4 font-medium">Session ID</th>
                  <th className="py-3 px-4 font-medium">Title & Classroom</th>
                  <th className="py-3 px-4 font-medium">Date</th>
                  <th className="py-3 px-4 font-medium">Attendance</th>
                  <th className="py-3 px-4 font-medium">Engagement</th>
                  <th className="no-print py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
                {reports.map((rep) => (
                  <tr key={rep.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="no-print py-3 px-4">
                      <input
                        type="checkbox"
                        checked={compareIds.includes(rep.id)}
                        onChange={() => toggleCompare(rep.id)}
                        aria-label={`Select ${rep.title} for comparison`}
                        className="rounded border-slate-400 text-indigo-600"
                      />
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      SES-{String(rep.session_id).padStart(3, '0')}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900 dark:text-white">{rep.title}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {rep.classroom_code} · {rep.classroom_name}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {rep.report_date}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums">
                      {rep.attendance_pct}% ({rep.present_count}/{rep.total_students})
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums font-semibold text-indigo-600 dark:text-indigo-400">
                      {rep.engagement_score} / 100
                    </td>
                    <td className="no-print py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedReport(rep)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadCsv(rep.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Download className="w-3.5 h-3.5" />
                          CSV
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

      {/* Report Detail Modal */}
      {selectedReport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-6 shadow-2xl max-h-[88vh] overflow-y-auto space-y-5">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  SES-{String(selectedReport.session_id).padStart(3, '0')} · {selectedReport.classroom_code} ·{' '}
                  {selectedReport.report_date}
                </div>
                <h2 className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                  {selectedReport.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReport(null)}
                className="p-1 text-slate-400 hover:text-slate-200"
                aria-label="Close report"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums text-xs">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0B1020] border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Enrolled</div>
                <div className="text-base font-bold mt-0.5">{selectedReport.total_students}</div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0B1020] border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Present / Absent</div>
                <div className="text-base font-bold mt-0.5">
                  {selectedReport.present_count} / {selectedReport.absent_count}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0B1020] border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Attendance</div>
                <div className="text-base font-bold mt-0.5">{selectedReport.attendance_pct}%</div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0B1020] border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Observable Score</div>
                <div className="text-base font-bold text-indigo-500 mt-0.5">
                  {selectedReport.engagement_score}
                </div>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <h3 className="font-semibold text-slate-900 dark:text-white">Visual Activity Summary</h3>
                <p className="mt-1 text-slate-600 dark:text-slate-400">{selectedReport.visual_summary}</p>
              </div>
              <div>
                <h3 className="font-semibold text-slate-900 dark:text-white">Audio Activity Summary</h3>
                <p className="mt-1 text-slate-600 dark:text-slate-400">{selectedReport.audio_summary}</p>
              </div>
              <div>
                <h3 className="font-semibold text-slate-900 dark:text-white">Participation Observations</h3>
                <p className="mt-1 text-slate-600 dark:text-slate-400">{selectedReport.observations}</p>
              </div>
              <div>
                <h3 className="font-semibold text-slate-900 dark:text-white">AI Recommendations</h3>
                <ul className="mt-1.5 space-y-1 text-slate-600 dark:text-slate-400 list-disc list-inside">
                  {parseRecs(selectedReport.recommendations_json).map((rec, i) => (
                    <li key={i}>{rec}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500">
              <span>Zero personal biometric templates included in this report.</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadCsv(selectedReport.id)}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-medium"
                >
                  Download CSV
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
