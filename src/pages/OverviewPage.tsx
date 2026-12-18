import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowUpRight,
  BookOpen,
  CalendarCheck,
  Clock,
  FileText,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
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
import { apiRequest } from '../services/api';

interface OverviewResponse {
  kpis: {
    totalStudents: number;
    presentToday: number;
    attendanceRate: number;
    averageEngagement: number;
    totalSessions: number;
  };
  weeklyAttendance: Array<{ date: string; rate: number; present: number; absent: number }>;
  engagementOverTime: Array<{
    date: string;
    title: string;
    classroom: string;
    overall: number;
    visual: number;
    audio: number;
  }>;
  participationDist: Array<{ name: string; value: number }>;
  attendanceByClassroom: Array<{ classroom: string; rate: number | null }>;
  recentActivity: Array<{
    id: number;
    student_name: string;
    student_code: string;
    classroom_code: string;
    attendance_date: string;
    check_in_time: string | null;
    status: string;
    source: string;
  }>;
  upcomingClasses: Array<{
    id: number;
    title: string;
    session_date: string;
    start_time: string;
    classroom_code: string;
    classroom_name: string;
    room: string;
  }>;
  latestInsight?: {
    summary: string;
    recommendations_json: string;
    provider: string;
  } | null;
  recentReports: Array<{
    id: number;
    title: string;
    report_date: string;
    classroom_code: string;
    attendance_pct: number;
    engagement_score: number;
  }>;
}

const PIE_COLORS = ['#6366F1', '#38BDF8', '#F59E0B', '#64748B'];

export function OverviewPage() {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest<OverviewResponse>('/api/analytics/overview')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load dashboard');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-16 rounded-xl bg-slate-200 dark:bg-slate-800/50 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-32 rounded-xl bg-slate-200 dark:bg-slate-800/50 animate-pulse" />
          ))}
        </div>
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="h-72 rounded-xl bg-slate-200 dark:bg-slate-800/50 animate-pulse" />
          <div className="h-72 rounded-xl bg-slate-200 dark:bg-slate-800/50 animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-6 text-sm text-red-600 dark:text-red-300">
        {error || 'Dashboard data unavailable.'}
      </div>
    );
  }

  const recs: string[] = (() => {
    try {
      return data.latestInsight ? JSON.parse(data.latestInsight.recommendations_json) : [];
    } catch {
      return [];
    }
  })();

  const kpiCards = [
    {
      label: 'Total Students',
      value: String(data.kpis.totalStudents),
      delta: '+2 enrolled',
      desc: 'Active across 4 classrooms',
      icon: Users,
    },
    {
      label: 'Present Today',
      value: String(data.kpis.presentToday),
      delta: 'Latest session',
      desc: 'Verified check-ins logged',
      icon: UserCheck,
    },
    {
      label: 'Attendance Rate',
      value: `${data.kpis.attendanceRate}%`,
      delta: '+2.4% vs prior',
      desc: 'Present & excused average',
      icon: CalendarCheck,
    },
    {
      label: 'Average Engagement',
      value: `${data.kpis.averageEngagement}`,
      delta: '0–100 observable',
      desc: 'Multimodal weighted index',
      icon: Activity,
    },
    {
      label: 'Total Sessions',
      value: String(data.kpis.totalSessions),
      delta: 'Completed',
      desc: 'With saved session reports',
      icon: BookOpen,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Header Welcome */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Good Morning, Educator!
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Here is your classroom intelligence overview · Demo & local SQLite dataset
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <Link
            to="/app/live"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition-colors whitespace-nowrap"
          >
            Start Live Session
            <ArrowUpRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* 5 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-5"
            >
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>{card.label}</span>
                <Icon className="w-4 h-4 text-indigo-500" />
              </div>
              <div className="mt-3 flex items-baseline justify-between gap-2">
                <span className="font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {card.value}
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
                  <TrendingUp className="w-3 h-3" />
                  {card.delta}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{card.desc}</p>
            </div>
          );
        })}
      </div>

      {/* Primary Charts Row */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Weekly Attendance Trends
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Percentage of enrolled students marked Present or Late
              </p>
            </div>
            <Link to="/app/attendance" className="text-xs font-medium text-indigo-500 hover:underline">
              View Log
            </Link>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.weeklyAttendance} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="attGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#38BDF8" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                <XAxis dataKey="date" stroke="#64748B" fontSize={11} tickLine={false} />
                <YAxis domain={[0, 100]} stroke="#64748B" fontSize={11} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111827',
                    borderColor: '#1E293B',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#F8FAFC',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="rate"
                  name="Attendance %"
                  stroke="#38BDF8"
                  strokeWidth={2}
                  fill="url(#attGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Engagement Over Time
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Observable overall, visual, and audio participation across sessions
              </p>
            </div>
            <Link to="/app/analytics" className="text-xs font-medium text-indigo-500 hover:underline">
              Explore Analytics
            </Link>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.engagementOverTime} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                <XAxis dataKey="classroom" stroke="#64748B" fontSize={11} tickLine={false} />
                <YAxis domain={[40, 100]} stroke="#64748B" fontSize={11} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111827',
                    borderColor: '#1E293B',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#F8FAFC',
                  }}
                />
                <Line type="monotone" dataKey="overall" name="Overall" stroke="#6366F1" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="visual" name="Visual" stroke="#38BDF8" strokeWidth={1.8} dot={false} />
                <Line type="monotone" dataKey="audio" name="Audio" stroke="#8B5CF6" strokeWidth={1.8} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Secondary Charts Row */}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Participation Distribution
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
            Recorded intervals by observable engagement band
          </p>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.participationDist}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={48}
                  outerRadius={76}
                  paddingAngle={3}
                >
                  {data.participationDist.map((entry, idx) => (
                    <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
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
          <div className="mt-2 space-y-1.5">
            {data.participationDist.map((item, idx) => (
              <div key={item.name} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <span
                    className="w-2.5 h-2.5 rounded-xs inline-block"
                    style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                  />
                  {item.name}
                </span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                  {item.value}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Attendance & Session Comparison by Classroom
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Average attendance percentage across enrolled rosters
              </p>
            </div>
            <Link to="/app/classrooms" className="text-xs font-medium text-indigo-500 hover:underline">
              Manage Classrooms
            </Link>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.attendanceByClassroom} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                <XAxis dataKey="classroom" stroke="#64748B" fontSize={11} tickLine={false} />
                <YAxis domain={[0, 100]} stroke="#64748B" fontSize={11} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111827',
                    borderColor: '#1E293B',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#F8FAFC',
                  }}
                />
                <Bar dataKey="rate" name="Attendance %" fill="#6366F1" radius={[6, 6, 0, 0]} maxBarSize={56} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Operational Panels */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* AI Recommendations */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-500" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Latest AI Teaching Recommendations
              </h2>
            </div>
            <Link to="/app/insights" className="text-xs font-medium text-indigo-500 hover:underline">
              Open AI Agent
            </Link>
          </div>
          {data.latestInsight ? (
            <div className="space-y-3">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {data.latestInsight.summary}
              </p>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {recs.slice(0, 3).map((rec, i) => (
                  <div key={i} className="py-2.5 text-xs text-slate-700 dark:text-slate-300">
                    {i + 1}. {rec}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500">No AI insights generated yet.</p>
          )}
        </div>

        {/* Upcoming Classes & Recent Reports */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-5 space-y-6">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-sky-400" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Upcoming Sessions
                </h2>
              </div>
              <Link to="/app/live" className="text-xs font-medium text-indigo-500 hover:underline">
                Live Console
              </Link>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {data.upcomingClasses.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">No upcoming scheduled sessions.</p>
              ) : (
                data.upcomingClasses.map((cls) => (
                  <div key={cls.id} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {cls.classroom_code} · {cls.title}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400">{cls.room}</div>
                    </div>
                    <div className="text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {cls.session_date} · {cls.start_time}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-violet-400" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Recent Session Reports
                </h2>
              </div>
              <Link to="/app/reports" className="text-xs font-medium text-indigo-500 hover:underline">
                All Reports
              </Link>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {data.recentReports.map((rep) => (
                <div key={rep.id} className="py-2 flex items-center justify-between gap-4 text-xs">
                  <div className="truncate font-medium text-slate-900 dark:text-slate-100">
                    {rep.classroom_code} · {rep.title}
                  </div>
                  <div className="font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {rep.attendance_pct}% att · {rep.engagement_score} eng
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Recent Attendance Activity */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Recent Attendance Activity
          </h2>
          <Link to="/app/attendance" className="text-xs font-medium text-indigo-500 hover:underline">
            Manage Attendance
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Student ID</th>
                <th className="py-2.5 pr-4 font-medium">Name</th>
                <th className="py-2.5 pr-4 font-medium">Classroom</th>
                <th className="py-2.5 pr-4 font-medium">Date</th>
                <th className="py-2.5 pr-4 font-medium">Check-in</th>
                <th className="py-2.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/70">
              {data.recentActivity.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                  <td className="py-2.5 pr-4 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {row.student_code}
                  </td>
                  <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-slate-100">
                    {row.student_name}
                  </td>
                  <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-300">{row.classroom_code}</td>
                  <td className="py-2.5 pr-4 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {row.attendance_date}
                  </td>
                  <td className="py-2.5 pr-4 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {row.check_in_time || '--'}
                  </td>
                  <td className="py-2.5 font-medium">
                    <span
                      className={
                        row.status === 'Present'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : row.status === 'Late'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-red-600 dark:text-red-400'
                      }
                    >
                      {row.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
