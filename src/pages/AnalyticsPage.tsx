import { useCallback, useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Info } from 'lucide-react';
import { useToast } from '../contexts/ToastContext';
import { apiRequest } from '../services/api';
import type { Classroom, EngagementMetric, SessionRecord } from '../types';

interface SessionComparisonRow {
  id: number;
  title: string;
  session_date: string;
  classroom_code: string;
  overall: number;
  visual: number | null;
  audio: number | null;
  interaction: number | null;
  presence: number | null;
  coverage: number;
}

const PIE_COLORS = ['#6366F1', '#38BDF8', '#F59E0B', '#64748B'];

export function AnalyticsPage() {
  const { showToast } = useToast();

  const [range, setRange] = useState<'today' | '7d' | '30d' | 'custom'>('30d');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [classroomId, setClassroomId] = useState('');
  const [sessionId, setSessionId] = useState('');

  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [timeline, setTimeline] = useState<EngagementMetric[]>([]);
  const [comparison, setComparison] = useState<SessionComparisonRow[]>([]);
  const [distribution, setDistribution] = useState<Array<{ category: string; count: number }>>([]);
  const [audioBalance, setAudioBalance] = useState<
    Array<{ title: string; classroom_code: string; teacher_pct: number; student_pct: number }>
  >([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiRequest<{ classrooms: Classroom[] }>('/api/classrooms'),
      apiRequest<{ sessions: SessionRecord[] }>('/api/sessions'),
    ])
      .then(([cRes, sRes]) => {
        setClassrooms(cRes.classrooms);
        setSessions(sRes.sessions.filter((s) => s.status === 'Completed'));
      })
      .catch(() => {});
  }, []);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ range });
      if (classroomId) qs.set('classroomId', classroomId);
      if (sessionId) qs.set('sessionId', sessionId);
      if (range === 'custom' && fromDate && toDate) {
        qs.set('from', fromDate);
        qs.set('to', toDate);
      }

      const [engRes, partRes] = await Promise.all([
        apiRequest<{ timeline: EngagementMetric[]; sessionComparison: SessionComparisonRow[] }>(
          `/api/analytics/engagement?${qs.toString()}`,
        ),
        apiRequest<{
          distribution: Array<{ category: string; count: number }>;
          audioBalance: Array<{
            title: string;
            classroom_code: string;
            teacher_pct: number;
            student_pct: number;
          }>;
        }>('/api/analytics/participation'),
      ]);
      setTimeline(engRes.timeline);
      setComparison(engRes.sessionComparison);
      setDistribution(partRes.distribution);
      setAudioBalance(partRes.audioBalance);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load analytics', 'error');
    } finally {
      setLoading(false);
    }
  }, [range, classroomId, sessionId, fromDate, toDate, showToast]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const avgOverall =
    timeline.length > 0
      ? (timeline.reduce((a, b) => a + b.overall_score, 0) / timeline.length).toFixed(1)
      : '0.0';
  const visualRows = timeline.filter((t) => t.visual_score !== null);
  const avgVisual =
    visualRows.length > 0
      ? (visualRows.reduce((a, b) => a + Number(b.visual_score), 0) / visualRows.length).toFixed(1)
      : 'N/A';
  const audioRows = timeline.filter((t) => t.audio_score !== null);
  const avgAudio =
    audioRows.length > 0
      ? (audioRows.reduce((a, b) => a + Number(b.audio_score), 0) / audioRows.length).toFixed(1)
      : 'N/A';
  const avgCoverage =
    timeline.length > 0
      ? (timeline.reduce((a, b) => a + b.data_coverage, 0) / timeline.length).toFixed(0)
      : '0';

  // Group timeline rows by session for Heatmap
  const heatmapSessions = Array.from(
    timeline.reduce((map, row) => {
      const key = `${row.session_id}`;
      if (!map.has(key)) {
        map.set(key, {
          title: `${row.classroom_code} · ${row.session_title || ''}`,
          points: [] as EngagementMetric[],
        });
      }
      map.get(key)!.points.push(row);
      return map;
    }, new Map<string, { title: string; points: EngagementMetric[] }>()),
  ).map(([, val]) => val);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Multimodal Engagement Analytics
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Visual orientation, audio speaking activity, classroom interaction, and presence consistency trends.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#111827] border border-slate-200 dark:border-slate-800">
          {(
            [
              { id: 'today', label: 'Today' },
              { id: '7d', label: 'Last 7 Days' },
              { id: '30d', label: 'Last 30 Days' },
              { id: 'custom', label: 'Custom' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setRange(tab.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                range === tab.id
                  ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {range === 'custom' && (
            <>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] text-xs font-mono"
              />
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] text-xs font-mono"
              />
            </>
          )}
          <select
            value={classroomId}
            onChange={(e) => {
              setClassroomId(e.target.value);
              setSessionId('');
            }}
            aria-label="Filter analytics by classroom"
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] text-xs"
          >
            <option value="">All Classrooms</option>
            {classrooms.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} · {c.name}
              </option>
            ))}
          </select>
          <select
            value={sessionId}
            onChange={(e) => setSessionId(e.target.value)}
            aria-label="Filter analytics by session"
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] text-xs"
          >
            <option value="">All Sessions</option>
            {sessions
              .filter((s) => !classroomId || String(s.classroom_id) === classroomId)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.session_date} · {s.title}
                </option>
              ))}
          </select>
        </div>
      </div>

      {/* Modality Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Overall Observable Index</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
            {avgOverall}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Weighted 0–100 scale</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Visual Activity (35%)</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-sky-500">{avgVisual}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Head orientation & presence</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Audio Activity (35%)</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-violet-400">{avgAudio}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Speaking energy & turns</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Data Coverage</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-500">{avgCoverage}%</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Missing signals auto-normalized</div>
        </div>
      </div>

      {/* Honest Explainability Notice */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-[#111827] px-4 py-3 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400">
        <Info className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
        <span>
          Weights (35% Visual, 35% Audio, 20% Interaction, 10% Presence) are configurable illustrative weights reflecting observable classroom activity—not clinical measurements of attention, emotion, or comprehension.
        </span>
      </div>

      {loading ? (
        <div className="h-80 rounded-xl bg-slate-200 dark:bg-slate-800/50 animate-pulse" />
      ) : timeline.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-12 text-center text-sm text-slate-500">
          No engagement telemetry found for the selected filter range.
        </div>
      ) : (
        <>
          {/* Line + Area Charts */}
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-5">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
                Engagement Fluctuations Across Intervals
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                Time-series progression of overall vs visual activity
              </p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={timeline.map((t) => ({
                      label: `${t.classroom_code} ${t.timestamp_minute}m`,
                      overall: t.overall_score,
                      visual: t.visual_score,
                    }))}
                    margin={{ top: 5, right: 10, left: -20, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                    <XAxis dataKey="label" stroke="#64748B" fontSize={10} />
                    <YAxis domain={[30, 100]} stroke="#64748B" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#111827',
                        borderColor: '#1E293B',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#F8FAFC',
                      }}
                    />
                    <Line type="monotone" dataKey="overall" name="Overall" stroke="#6366F1" strokeWidth={2.2} dot={false} />
                    <Line type="monotone" dataKey="visual" name="Visual" stroke="#38BDF8" strokeWidth={1.8} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-5">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
                Audio Activity & Speaking Balance
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                Estimated teacher vs student vocal participation share (%)
              </p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={audioBalance} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                    <XAxis dataKey="classroom_code" stroke="#64748B" fontSize={11} />
                    <YAxis domain={[0, 100]} stroke="#64748B" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#111827',
                        borderColor: '#1E293B',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#F8FAFC',
                      }}
                    />
                    <Area type="monotone" dataKey="teacher_pct" name="Teacher %" stroke="#8B5CF6" fill="#8B5CF6" fillOpacity={0.2} />
                    <Area type="monotone" dataKey="student_pct" name="Student %" stroke="#22C55E" fill="#22C55E" fillOpacity={0.25} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Bar Comparison + Donut Distribution */}
          <div className="grid lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-5">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
                Session Performance Comparison
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                Visual vs Audio vs Overall score per recorded session
              </p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={comparison} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                    <XAxis dataKey="classroom_code" stroke="#64748B" fontSize={11} />
                    <YAxis domain={[0, 100]} stroke="#64748B" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#111827',
                        borderColor: '#1E293B',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#F8FAFC',
                      }}
                    />
                    <Bar dataKey="overall" name="Overall" fill="#6366F1" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="visual" name="Visual" fill="#38BDF8" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="audio" name="Audio" fill="#8B5CF6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-5">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
                Activity Distribution
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
                Observable intervals by engagement tier
              </p>
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={distribution}
                      dataKey="count"
                      nameKey="category"
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={72}
                    >
                      {distribution.map((item, idx) => (
                        <Cell key={item.category} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#111827',
                        borderColor: '#1E293B',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#F8FAFC',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5 mt-2">
                {distribution.map((d, idx) => (
                  <div key={d.category} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                      <span
                        className="w-2.5 h-2.5 rounded-xs"
                        style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                      />
                      {d.category}
                    </span>
                    <span className="font-mono tabular-nums">{d.count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Session-Level Interval Heatmap */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
              Session-Level Interval Heatmap
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Observable participation intensity across session timestamps
            </p>
            <div className="space-y-3 overflow-x-auto">
              {heatmapSessions.map((row) => (
                <div key={row.title} className="flex items-center gap-4 min-w-[540px]">
                  <div className="w-56 shrink-0 text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
                    {row.title}
                  </div>
                  <div className="flex-1 grid grid-cols-6 gap-2">
                    {row.points.slice(0, 6).map((pt) => {
                      const score = pt.overall_score;
                      const bg =
                        score >= 80
                          ? 'bg-indigo-600 text-white'
                          : score >= 70
                            ? 'bg-indigo-500/70 text-white'
                            : score >= 60
                              ? 'bg-sky-500/50 text-slate-900 dark:text-white'
                              : 'bg-amber-500/40 text-slate-900 dark:text-white';
                      return (
                        <div
                          key={pt.id}
                          className={`rounded-md py-2 px-2 text-center font-mono text-xs tabular-nums ${bg}`}
                          title={`${pt.timestamp_minute}m: ${score}/100`}
                        >
                          <div className="text-[10px] opacity-80">{pt.timestamp_minute}m</div>
                          <div className="font-semibold">{score}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
