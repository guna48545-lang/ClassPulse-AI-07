import React, { useEffect, useState } from 'react';
import { Download, Save, ShieldCheck, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { apiRequest, downloadAuthenticatedFile } from '../services/api';
import type { AppSettings, ConsentRecord, User } from '../types';

export function SettingsPage() {
  const { user, theme, setTheme, updateUserLocal } = useAuth();
  const { showToast } = useToast();

  const [profileName, setProfileName] = useState(user?.name || '');
  const [profileDept, setProfileDept] = useState(user?.department || 'Computer Science');
  const [newPassword, setNewPassword] = useState('');

  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [consents, setConsents] = useState<ConsentRecord[]>([]);
  const [saving, setSaving] = useState(false);
  const [purgeOpen, setPurgeOpen] = useState(false);
  const [purging, setPurging] = useState(false);

  useEffect(() => {
    Promise.all([
      apiRequest<{ settings: AppSettings }>('/api/settings'),
      apiRequest<{ records: ConsentRecord[] }>('/api/consent'),
    ])
      .then(([sRes, cRes]) => {
        setSettings(sRes.settings);
        setConsents(cRes.records);
      })
      .catch(() => {
        showToast('Failed to load settings', 'error');
      });
  }, [showToast]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest<{ user: User }>('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name: profileName,
          department: profileDept,
          newPassword: newPassword || undefined,
        }),
      });
      updateUserLocal(res.user);
      setNewPassword('');
      showToast('Profile and security details updated', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update profile', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    const sum =
      settings.weights.visual +
      settings.weights.audio +
      settings.weights.interaction +
      settings.weights.presence;
    if (sum !== 100) {
      showToast(`Engagement weights must sum to 100% (currently ${sum}%).`, 'error');
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({ ...settings, theme }),
      });
      showToast('Application settings persisted to SQLite', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleConsent = async (
    rec: ConsentRecord,
    field: 'camera_consent' | 'audio_consent' | 'analytics_consent',
  ) => {
    const next = {
      camera_consent: field === 'camera_consent' ? !rec.camera_consent : Boolean(rec.camera_consent),
      audio_consent: field === 'audio_consent' ? !rec.audio_consent : Boolean(rec.audio_consent),
      analytics_consent:
        field === 'analytics_consent' ? !rec.analytics_consent : Boolean(rec.analytics_consent),
    };
    try {
      const res = await apiRequest<{ record: ConsentRecord }>(`/api/consent/${rec.id}`, {
        method: 'PUT',
        body: JSON.stringify(next),
      });
      setConsents((prev) => prev.map((c) => (c.id === rec.id ? res.record : c)));
      showToast(`Updated consent for ${rec.subject_name}`, 'success');
    } catch {
      showToast('Failed to update consent record', 'error');
    }
  };

  const handleExportWorkspace = async () => {
    try {
      await downloadAuthenticatedFile('/api/privacy/export', 'classpulse-privacy-export.json');
      showToast('Exported non-biometric workspace archive', 'success');
    } catch {
      showToast('Failed to export data', 'error');
    }
  };

  const handlePurgeOld = async () => {
    setPurging(true);
    try {
      const res = await apiRequest<{ purgedRows: number; cutoffDate: string }>(
        '/api/privacy/purge-old',
        {
          method: 'POST',
          body: JSON.stringify({ retentionDays: settings?.retentionDays || 30 }),
        },
      );
      setPurgeOpen(false);
      showToast(
        `Retention purge complete: ${res.purgedRows} record(s) older than ${res.cutoffDate} removed.`,
        'info',
      );
    } catch {
      showToast('Retention purge failed', 'error');
    } finally {
      setPurging(false);
    }
  };

  return (
    <div className="space-y-8 max-w-5xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Settings & Privacy Controls
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Manage educator profile, attendance thresholds, multimodal scoring weights, consent records, and local data retention.
        </p>
      </div>

      {/* Profile & Account Security */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-6 space-y-4"
      >
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
          Profile & Account Security
        </h2>
        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Full Name
            </label>
            <input
              type="text"
              required
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Department
            </label>
            <input
              type="text"
              value={profileDept}
              onChange={(e) => setProfileDept(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              New Password (optional)
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Min 8 characters"
              className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-sm"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium"
          >
            <Save className="w-3.5 h-3.5" />
            Save Profile
          </button>
        </div>
      </form>

      {/* Application Preferences */}
      {settings && (
        <form
          onSubmit={handleSaveSettings}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-6 space-y-6"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Classroom Thresholds, Scoring Weights & Sensors
            </h2>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0B1020] border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`px-3 py-1 rounded text-xs font-medium ${
                  theme === 'dark' ? 'bg-indigo-600 text-white' : 'text-slate-500'
                }`}
              >
                Dark
              </button>
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`px-3 py-1 rounded text-xs font-medium ${
                  theme === 'light' ? 'bg-indigo-600 text-white' : 'text-slate-500'
                }`}
              >
                Light
              </button>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Attendance Presence Threshold (%)
              </label>
              <input
                type="number"
                min={10}
                max={100}
                value={settings.attendanceThresholdPct}
                onChange={(e) =>
                  setSettings({ ...settings, attendanceThresholdPct: Number(e.target.value) })
                }
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Late Grace Window (minutes)
              </label>
              <input
                type="number"
                min={0}
                max={60}
                value={settings.lateGraceMinutes}
                onChange={(e) =>
                  setSettings({ ...settings, lateGraceMinutes: Number(e.target.value) })
                }
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                AI Insights Provider
              </label>
              <select
                value={settings.aiProvider}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    aiProvider: e.target.value as 'auto' | 'gemini' | 'local',
                  })
                }
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-sm"
              >
                <option value="auto">Auto (Server AI + Local Fallback)</option>
                <option value="gemini">Server AI (Gemini 4 Hydrogen)</option>
                <option value="local">Offline Rule-Based Engine</option>
              </select>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-3">
              Multimodal Engagement Weights (must total 100%)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(['visual', 'audio', 'interaction', 'presence'] as const).map((k) => (
                <div key={k}>
                  <label className="block text-[11px] capitalize text-slate-500 dark:text-slate-400 mb-1">
                    {k} (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={settings.weights[k]}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        weights: { ...settings.weights, [k]: Number(e.target.value) },
                      })
                    }
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-sm font-mono"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Camera Resolution
              </label>
              <select
                value={settings.cameraResolution}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    cameraResolution: e.target.value as '480p' | '720p' | '1080p',
                  })
                }
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-sm"
              >
                <option value="480p">480p (Low Bandwidth)</option>
                <option value="720p">720p (Recommended)</option>
                <option value="1080p">1080p (High Detail)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Microphone Noise Gate (dB)
              </label>
              <input
                type="number"
                min={-80}
                max={-10}
                value={settings.microphoneNoiseGateDb}
                onChange={(e) =>
                  setSettings({ ...settings, microphoneNoiseGateDb: Number(e.target.value) })
                }
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Data Retention Window (days)
              </label>
              <input
                type="number"
                min={1}
                max={365}
                value={settings.retentionDays}
                onChange={(e) =>
                  setSettings({ ...settings, retentionDays: Number(e.target.value) })
                }
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-sm font-mono"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap gap-5 text-xs text-slate-600 dark:text-slate-300">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={settings.anonymizeExports}
                  onChange={(e) => setSettings({ ...settings, anonymizeExports: e.target.checked })}
                  className="rounded border-slate-400 text-indigo-600"
                />
                Exclude biometric identifiers from exports
              </label>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium"
            >
              <Save className="w-3.5 h-3.5" />
              Save Preferences
            </button>
          </div>
        </form>
      )}

      {/* Consent Management */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-500" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Participant Consent Management
          </h2>
        </div>
        <div className="overflow-x-auto max-h-72">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-4 font-medium">Participant</th>
                <th className="py-2 pr-4 font-medium">Camera</th>
                <th className="py-2 pr-4 font-medium">Audio</th>
                <th className="py-2 pr-4 font-medium">Analytics</th>
                <th className="py-2 font-medium">Recorded By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/70">
              {consents.map((c) => (
                <tr key={c.id}>
                  <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-slate-100">
                    {c.subject_name}
                  </td>
                  <td className="py-2.5 pr-4">
                    <button
                      type="button"
                      onClick={() => toggleConsent(c, 'camera_consent')}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium ${
                        c.camera_consent
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                      }`}
                    >
                      {c.camera_consent ? 'Granted' : 'Revoked'}
                    </button>
                  </td>
                  <td className="py-2.5 pr-4">
                    <button
                      type="button"
                      onClick={() => toggleConsent(c, 'audio_consent')}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium ${
                        c.audio_consent
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                      }`}
                    >
                      {c.audio_consent ? 'Granted' : 'Revoked'}
                    </button>
                  </td>
                  <td className="py-2.5 pr-4">
                    <button
                      type="button"
                      onClick={() => toggleConsent(c, 'analytics_consent')}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium ${
                        c.analytics_consent
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                      }`}
                    >
                      {c.analytics_consent ? 'Granted' : 'Revoked'}
                    </button>
                  </td>
                  <td className="py-2.5 text-slate-500 dark:text-slate-400">{c.recorded_by}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Data Export & Retention Deletion */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Data Portability & Retention Controls
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Export non-biometric workspace summaries or purge attendance logs older than {settings?.retentionDays ?? 30} days.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleExportWorkspace}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => setPurgeOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-medium hover:bg-red-500/20"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Purge Old Data
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={purgeOpen}
        title="Purge Expired Attendance Records"
        description={`This will permanently delete attendance records older than ${settings?.retentionDays ?? 30} days from the local SQLite database.`}
        confirmLabel="Purge Expired Records"
        loading={purging}
        onConfirm={handlePurgeOld}
        onCancel={() => setPurgeOpen(false)}
      />
    </div>
  );
}
