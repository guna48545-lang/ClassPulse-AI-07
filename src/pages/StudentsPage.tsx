import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Edit3,
  History,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ImageWithFallback } from '../components/ImageWithFallback';
import { useToast } from '../contexts/ToastContext';
import { apiRequest } from '../services/api';
import type { AttendanceRecord, Classroom, Student } from '../types';

export function StudentsPage() {
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const [students, setStudents] = useState<Student[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(searchParams.get('q') || '');
  const [classroomFilter, setClassroomFilter] = useState('');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [saving, setSaving] = useState(false);

  // Form fields
  const [studentCode, setStudentCode] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [classroomId, setClassroomId] = useState<string>('');
  const [avatarUrl, setAvatarUrl] = useState<string>('');
  const [consent, setConsent] = useState(true);

  // Delete dialog
  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);
  const [deleting, setDeleting] = useState(false);

  // History modal
  const [historyStudent, setHistoryStudent] = useState<Student | null>(null);
  const [historyRows, setHistoryRows] = useState<AttendanceRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (classroomFilter) qs.set('classroomId', classroomFilter);
      const [sRes, cRes] = await Promise.all([
        apiRequest<{ students: Student[] }>(`/api/students?${qs.toString()}`),
        apiRequest<{ classrooms: Classroom[] }>('/api/classrooms'),
      ]);
      setStudents(sRes.students);
      setClassrooms(cRes.classrooms);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load students', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, classroomFilter, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateModal = () => {
    setEditing(null);
    setStudentCode(`STU-2026-0${students.length + 17}`);
    setName('');
    setEmail('');
    setClassroomId(classrooms[0] ? String(classrooms[0].id) : '');
    setAvatarUrl('');
    setConsent(true);
    setModalOpen(true);
  };

  const openEditModal = (st: Student) => {
    setEditing(st);
    setStudentCode(st.student_code);
    setName(st.name);
    setEmail(st.email);
    setClassroomId(st.classroom_id ? String(st.classroom_id) : '');
    setAvatarUrl(st.avatar_url || '');
    setConsent(st.enrollment_consent === 1);
    setModalOpen(true);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select an image file (PNG/JPG).', 'error');
      return;
    }
    if (file.size > 300 * 1024) {
      showToast('Please choose an image smaller than 300 KB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatarUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentCode.trim() || !name.trim() || !email.includes('@')) {
      showToast('Student ID, full name, and valid email are required.', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        student_code: studentCode.trim(),
        name: name.trim(),
        email: email.trim(),
        classroom_id: classroomId ? Number(classroomId) : null,
        avatar_url: avatarUrl.trim() || null,
        enrollment_consent: consent,
      };
      if (editing) {
        await apiRequest(`/api/students/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast(`Updated ${payload.name}`, 'success');
      } else {
        await apiRequest('/api/students', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast(`Enrolled ${payload.name}`, 'success');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/students/${deleteTarget.id}`, { method: 'DELETE' });
      showToast(`Removed ${deleteTarget.name}`, 'info');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const openHistory = async (st: Student) => {
    setHistoryStudent(st);
    setHistoryLoading(true);
    try {
      const res = await apiRequest<{ history: AttendanceRecord[] }>(`/api/students/${st.id}/history`);
      setHistoryRows(res.history);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load attendance history', 'error');
    } finally {
      setHistoryLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Student Roster
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Manage enrolled students, classroom assignments, privacy consent, and individual attendance history.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Add Student
        </button>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, student ID, or email..."
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <select
          value={classroomFilter}
          onChange={(e) => setClassroomFilter(e.target.value)}
          aria-label="Filter by classroom"
          className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">All Classrooms</option>
          {classrooms.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} · {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Student Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-10 rounded-lg bg-slate-100 dark:bg-slate-800/50 animate-pulse" />
            ))}
          </div>
        ) : students.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-white">No matching students found</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Try clearing your filters or enroll a new student.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 font-medium">Student</th>
                  <th className="py-3 px-4 font-medium">Student ID</th>
                  <th className="py-3 px-4 font-medium">Classroom</th>
                  <th className="py-3 px-4 font-medium">Attendance</th>
                  <th className="py-3 px-4 font-medium">Consent</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
                {students.map((st) => {
                  const total = st.total_records || 0;
                  const attended = st.attended_records || 0;
                  const rate = total > 0 ? `${Math.round((attended / total) * 100)}%` : 'No sessions';
                  return (
                    <tr key={st.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <ImageWithFallback
                            src={st.avatar_url}
                            alt={st.name}
                            fallbackText={st.name}
                            className="w-8 h-8 rounded-lg object-cover shrink-0"
                          />
                          <div>
                            <div className="font-medium text-slate-900 dark:text-slate-100">{st.name}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">{st.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {st.student_code}
                      </td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                        {st.classroom_code ? `${st.classroom_code} · ${st.classroom_name}` : 'Unassigned'}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {rate} ({attended}/{total})
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={
                            st.enrollment_consent
                              ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                              : 'text-amber-600 dark:text-amber-400 font-medium'
                          }
                        >
                          {st.enrollment_consent ? 'Authorized' : 'Opted Out'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openHistory(st)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-500 hover:bg-indigo-500/10"
                            title="View attendance history"
                            aria-label={`View history for ${st.name}`}
                          >
                            <History className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(st)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800"
                            title="Edit student"
                            aria-label={`Edit ${st.name}`}
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(st)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-red-500 hover:bg-red-500/10"
                            title="Delete student"
                            aria-label={`Delete ${st.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {editing ? 'Edit Student Record' : 'Enroll New Student'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-200"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Student ID
                  </label>
                  <input
                    type="text"
                    required
                    value={studentCode}
                    onChange={(e) => setStudentCode(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-sm font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Classroom
                  </label>
                  <select
                    value={classroomId}
                    onChange={(e) => setClassroomId(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="">Unassigned</option>
                    {classrooms.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} · {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Profile Photo (optional, stored locally)
                </label>
                <div className="flex items-center gap-3">
                  <ImageWithFallback
                    src={avatarUrl}
                    alt="Preview"
                    fallbackText={name || 'ST'}
                    className="w-10 h-10 rounded-lg object-cover shrink-0"
                  />
                  <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800">
                    <Upload className="w-3.5 h-3.5" />
                    Upload Image
                    <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                  </label>
                </div>
              </div>

              <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 pt-1">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 rounded border-slate-400 text-indigo-600 focus:ring-indigo-500"
                />
                <span>
                  Student has granted explicit consent for classroom attendance recognition and observable engagement analytics.
                </span>
              </label>

              <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Enroll Student'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Attendance History Modal */}
      {historyStudent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-6 shadow-2xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {historyStudent.name} · Attendance History
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                  {historyStudent.student_code} · {historyStudent.classroom_code || 'Unassigned'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryStudent(null)}
                className="p-1 text-slate-400 hover:text-slate-200"
                aria-label="Close history modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 overflow-y-auto flex-1">
              {historyLoading ? (
                <div className="py-8 text-center text-xs text-slate-500">Loading attendance log...</div>
              ) : historyRows.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  No attendance records logged for this student yet.
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-3 font-medium">Date</th>
                      <th className="py-2 pr-3 font-medium">Session</th>
                      <th className="py-2 pr-3 font-medium">Check-in</th>
                      <th className="py-2 pr-3 font-medium">Duration</th>
                      <th className="py-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {historyRows.map((r) => (
                      <tr key={r.id}>
                        <td className="py-2.5 pr-3 font-mono tabular-nums">{r.attendance_date}</td>
                        <td className="py-2.5 pr-3">{r.session_title || r.classroom_code}</td>
                        <td className="py-2.5 pr-3 font-mono tabular-nums">{r.check_in_time || '--'}</td>
                        <td className="py-2.5 pr-3 font-mono tabular-nums">{r.presence_duration_min} min</td>
                        <td className="py-2.5 font-medium">{r.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove Student"
        description={`Are you sure you want to remove ${deleteTarget?.name} (${deleteTarget?.student_code})? Their attendance records in this workspace will also be removed.`}
        confirmLabel="Remove Student"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
