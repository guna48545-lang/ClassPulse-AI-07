import React, { useCallback, useEffect, useState } from 'react';
import {
  Download,
  Edit3,
  FileCheck2,
  Plus,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useToast } from '../contexts/ToastContext';
import { apiRequest, downloadAuthenticatedFile } from '../services/api';
import type {
  AttendanceRecord,
  AttendanceStatus,
  AuditLogItem,
  Classroom,
  Student,
} from '../types';

export function AttendancePage() {
  const { showToast } = useToast();

  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [dateFilter, setDateFilter] = useState('');
  const [classroomFilter, setClassroomFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [search, setSearch] = useState('');

  // Manual Log Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newStudentId, setNewStudentId] = useState('');
  const [newClassId, setNewClassId] = useState('');
  const [newDate, setNewDate] = useState(new Date().toISOString().slice(0, 10));
  const [newStatus, setNewStatus] = useState<AttendanceStatus>('Present');
  const [newDuration, setNewDuration] = useState('60');
  const [newNotes, setNewNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Edit / Audit Correction Modal
  const [editRecord, setEditRecord] = useState<AttendanceRecord | null>(null);
  const [editStatus, setEditStatus] = useState<AttendanceStatus>('Present');
  const [editDuration, setEditDuration] = useState('60');
  const [editNotes, setEditNotes] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (dateFilter) qs.set('date', dateFilter);
      if (classroomFilter) qs.set('classroomId', classroomFilter);
      if (statusFilter !== 'All') qs.set('status', statusFilter);
      if (search.trim()) qs.set('search', search.trim());

      const [aRes, cRes, sRes, logRes] = await Promise.all([
        apiRequest<{ records: AttendanceRecord[] }>(`/api/attendance?${qs.toString()}`),
        apiRequest<{ classrooms: Classroom[] }>('/api/classrooms'),
        apiRequest<{ students: Student[] }>('/api/students'),
        apiRequest<{ logs: AuditLogItem[] }>('/api/audit-logs'),
      ]);
      setRecords(aRes.records);
      setClassrooms(cRes.classrooms);
      setStudents(sRes.students);
      setAuditLogs(logRes.logs.filter((l) => l.entity_type === 'attendance').slice(0, 6));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load attendance', 'error');
    } finally {
      setLoading(false);
    }
  }, [dateFilter, classroomFilter, statusFilter, search, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleExportCsv = async () => {
    try {
      const qs = new URLSearchParams();
      if (dateFilter) qs.set('date', dateFilter);
      if (classroomFilter) qs.set('classroomId', classroomFilter);
      await downloadAuthenticatedFile(
        `/api/attendance/export?${qs.toString()}`,
        'classpulse-attendance.csv',
      );
      showToast('Attendance CSV exported without biometric PII', 'success');
    } catch {
      showToast('Failed to export CSV', 'error');
    }
  };

  const openCreateModal = () => {
    setNewStudentId(students[0] ? String(students[0].id) : '');
    setNewClassId(classrooms[0] ? String(classrooms[0].id) : '');
    setNewDate(new Date().toISOString().slice(0, 10));
    setNewStatus('Present');
    setNewDuration('75');
    setNewNotes('Manual instructor check-in');
    setCreateOpen(true);
  };

  const handleCreateRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStudentId || !newClassId) {
      showToast('Please select a student and classroom', 'error');
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/api/attendance', {
        method: 'POST',
        body: JSON.stringify({
          student_id: Number(newStudentId),
          classroom_id: Number(newClassId),
          attendance_date: newDate,
          presence_duration_min: Number(newDuration) || 0,
          status: newStatus,
          source: 'manual',
          notes: newNotes,
        }),
      });
      showToast('Attendance record logged', 'success');
      setCreateOpen(false);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to log attendance', 'error');
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = (rec: AttendanceRecord) => {
    setEditRecord(rec);
    setEditStatus(rec.status);
    setEditDuration(String(rec.presence_duration_min));
    setEditNotes(rec.notes || '');
  };

  const handleUpdateRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editRecord) return;
    setSaving(true);
    try {
      await apiRequest(`/api/attendance/${editRecord.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          status: editStatus,
          presence_duration_min: Number(editDuration) || 0,
          notes: editNotes,
        }),
      });
      showToast('Attendance record updated and logged to audit trail', 'success');
      setEditRecord(null);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const presentCount = records.filter((r) => r.status === 'Present').length;
  const lateCount = records.filter((r) => r.status === 'Late').length;
  const absentCount = records.filter((r) => r.status === 'Absent').length;
  const excusedCount = records.filter((r) => r.status === 'Excused').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Attendance Intelligence
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Review automated & manual attendance logs, make audited corrections, and export biometric-free CSV reports.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Manual Check-In
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Present', count: presentCount, color: 'text-emerald-600 dark:text-emerald-400' },
          { label: 'Late', count: lateCount, color: 'text-amber-600 dark:text-amber-400' },
          { label: 'Absent', count: absentCount, color: 'text-red-600 dark:text-red-400' },
          { label: 'Excused', count: excusedCount, color: 'text-sky-600 dark:text-sky-400' },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-4"
          >
            <div className="text-xs text-slate-500 dark:text-slate-400">{item.label}</div>
            <div className={`mt-1 text-2xl font-bold font-mono tabular-nums ${item.color}`}>
              {item.count}
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-60">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student or ID..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] text-xs text-slate-900 dark:text-slate-100"
            />
          </div>
          <select
            value={classroomFilter}
            onChange={(e) => setClassroomFilter(e.target.value)}
            aria-label="Filter attendance by classroom"
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] text-xs text-slate-900 dark:text-slate-100"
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
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label="Filter attendance by date"
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] text-xs font-mono text-slate-900 dark:text-slate-100"
          />
          {dateFilter && (
            <button
              type="button"
              onClick={() => setDateFilter('')}
              className="text-xs text-indigo-500 hover:underline"
            >
              Clear date
            </button>
          )}
        </div>

        {/* Segmented status buttons */}
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#111827] border border-slate-200 dark:border-slate-800 self-start">
          {(['All', 'Present', 'Late', 'Absent', 'Excused'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Attendance Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-10 rounded-lg bg-slate-100 dark:bg-slate-800/50 animate-pulse" />
            ))}
          </div>
        ) : records.length === 0 ? (
          <div className="p-12 text-center">
            <FileCheck2 className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="mt-3 text-sm font-medium text-slate-900 dark:text-white">
              No attendance records match your filters
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Start a live monitoring session or log manual attendance.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 font-medium">Student ID</th>
                  <th className="py-3 px-4 font-medium">Student Name</th>
                  <th className="py-3 px-4 font-medium">Classroom</th>
                  <th className="py-3 px-4 font-medium">Date</th>
                  <th className="py-3 px-4 font-medium">Check-in Time</th>
                  <th className="py-3 px-4 font-medium">Presence Duration</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
                {records.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {rec.student_code}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">
                      {rec.student_name}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                      {rec.classroom_code}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {rec.attendance_date}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {rec.check_in_time || '--'}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {rec.presence_duration_min} min
                    </td>
                    <td className="py-3 px-4 font-medium">
                      <span
                        className={
                          rec.status === 'Present'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : rec.status === 'Late'
                              ? 'text-amber-600 dark:text-amber-400'
                              : rec.status === 'Excused'
                                ? 'text-sky-600 dark:text-sky-400'
                                : 'text-red-600 dark:text-red-400'
                        }
                      >
                        {rec.status}
                      </span>
                      <span className="text-slate-400 font-normal"> · {rec.source}</span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openEditModal(rec)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Correct
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Audit Log Panel */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-5">
        <div className="flex items-center gap-2 mb-3">
          <ShieldAlert className="w-4 h-4 text-indigo-500" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Recent Attendance Audit Trail
          </h2>
        </div>
        {auditLogs.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No manual attendance corrections recorded yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
            {auditLogs.map((log) => (
              <div key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <div className="text-slate-700 dark:text-slate-300">
                  <span className="font-mono text-indigo-600 dark:text-indigo-400">{log.action}</span>{' '}
                  · {log.details}
                </div>
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  {log.user_email} · {log.created_at}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Manual Create Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">Manual Attendance Check-In</h2>
              <button type="button" onClick={() => setCreateOpen(false)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateRecord} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Student</label>
                <select
                  value={newStudentId}
                  onChange={(e) => setNewStudentId(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-sm"
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.student_code} · {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Classroom</label>
                <select
                  value={newClassId}
                  onChange={(e) => setNewClassId(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-sm"
                >
                  {classrooms.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} · {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Date</label>
                  <input
                    type="date"
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Status</label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as AttendanceStatus)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-sm"
                  >
                    <option value="Present">Present</option>
                    <option value="Late">Late</option>
                    <option value="Absent">Absent</option>
                    <option value="Excused">Excused</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Presence Duration (minutes)
                </label>
                <input
                  type="number"
                  min={0}
                  max={600}
                  value={newDuration}
                  onChange={(e) => setNewDuration(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Audit Note</label>
                <input
                  type="text"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-sm"
                />
              </div>
              <div className="pt-3 flex justify-end gap-3 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-medium">
                  {saving ? 'Saving...' : 'Save Check-In'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit / Audit Correction Modal */}
      {editRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Correct Attendance · {editRecord.student_name}
              </h2>
              <button type="button" onClick={() => setEditRecord(null)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleUpdateRecord} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Status</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as AttendanceStatus)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-sm"
                >
                  <option value="Present">Present</option>
                  <option value="Late">Late</option>
                  <option value="Absent">Absent</option>
                  <option value="Excused">Excused</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Presence Duration (minutes)
                </label>
                <input
                  type="number"
                  min={0}
                  max={600}
                  value={editDuration}
                  onChange={(e) => setEditDuration(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Correction Reason (logged to audit trail)
                </label>
                <input
                  type="text"
                  required
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="e.g., Approved medical excuse"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-sm"
                />
              </div>
              <div className="pt-3 flex justify-end gap-3 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={() => setEditRecord(null)} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-medium">
                  {saving ? 'Updating...' : 'Save Correction'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
