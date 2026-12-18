import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Camera,
  CheckCircle2,
  Mic,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ImageWithFallback } from '../components/ImageWithFallback';

const PREVIEW_TREND = [
  { min: '0m', visual: 84, audio: 68, overall: 77 },
  { min: '15m', visual: 87, audio: 74, overall: 81 },
  { min: '30m', visual: 82, audio: 86, overall: 84 },
  { min: '45m', visual: 76, audio: 81, overall: 79 },
  { min: '60m', visual: 71, audio: 72, overall: 72 },
  { min: '75m', visual: 78, audio: 79, overall: 79 },
];

export function LandingPage() {
  return (
    <div id="top" className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0B1020] dark:text-[#F8FAFC]">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-[#0B1020]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto h-16 px-4 sm:px-6 flex items-center justify-between gap-8">
          <Link
            to="/"
            className="font-display font-bold text-lg tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            ClassPulse AI
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#top" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Home
            </a>
            <a href="#features" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#about" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              About
            </a>
            <Link to="/login" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Sign In
            </Link>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              to="/register"
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      {/* 1. Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-14 pb-16 lg:pt-20 lg:pb-24">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-medium tracking-wide text-indigo-600 dark:text-indigo-400 mb-3">
              Privacy-First Classroom Intelligence · Offline-Capable
            </p>
            <h1
              className="font-display font-bold tracking-tight text-slate-900 dark:text-white leading-[1.08]"
              style={{ fontSize: 'clamp(2.25rem, 3.8vw, 3.5rem)', textWrap: 'balance' }}
            >
              Transform Every Classroom Into an Intelligent Learning Environment.
            </h1>
            <p className="mt-5 text-base sm:text-lg text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
              AI-powered attendance tracking and classroom engagement intelligence designed for smarter teaching and better learning outcomes.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to="/login"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition-colors whitespace-nowrap"
              >
                Get Started
                <ArrowRight className="w-4 h-4" />
              </Link>
              <a
                href="#features"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60 text-sm font-medium transition-colors whitespace-nowrap"
              >
                Explore Features
              </a>
            </div>

            <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Local SQLite Storage</span>
              <span aria-hidden="true">·</span>
              <span>No Raw Video Retention</span>
              <span aria-hidden="true">·</span>
              <span>Rule-Based Offline Fallback</span>
            </div>
          </div>

          {/* Hero Dashboard & Classroom Preview */}
          <div className="lg:col-span-6 flex flex-col gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-5 shadow-sm flex-1 flex flex-col justify-between">
              <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    CS-301 · Neural Networks & Data Ethics
                  </div>
                  <div className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                    Live Session Intelligence Preview
                  </div>
                </div>
                <div className="text-right tabular-nums">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Observable Index</div>
                  <div className="text-xl font-bold text-indigo-600 dark:text-indigo-400 font-mono">
                    78.6 / 100
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4 py-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Attendance</div>
                  <div className="text-lg font-bold text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
                    86.7%
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Audio Activity</div>
                  <div className="text-lg font-bold text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
                    76.4
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Data Coverage</div>
                  <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums mt-0.5">
                    100%
                  </div>
                </div>
              </div>

              <div className="h-44 mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={PREVIEW_TREND} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                    <defs>
                      <linearGradient id="heroOverallGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#6366F1" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#6366F1" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="min" stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis domain={[40, 100]} stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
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
                      dataKey="overall"
                      name="Observable Score"
                      stroke="#6366F1"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#heroOverallGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
                <span>
                  Mid-session discussion lifted student speaking activity to 48% between minutes 30 and 45.
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Capabilities Strip */}
      <section className="border-y border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111827]/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 grid grid-cols-2 md:grid-cols-4 gap-6">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Computer Vision</div>
            <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
              Authorized Face & Pose Signals
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Audio Signal Processing</div>
            <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
              Acoustic Energy & Speaking Balance
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Explainable Scoring</div>
            <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
              Normalized Weights & Coverage
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Offline Resilience</div>
            <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
              Local SQLite & Rule-Based Insights
            </div>
          </div>
        </div>
      </section>

      {/* 3. Key Features (Asymmetric Bento) */}
      <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 py-16 lg:py-20">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
            01. Platform Capabilities
          </p>
          <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Built for transparent, evidence-backed classroom observation
          </h2>
          <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-400">
            Every metric in ClassPulse AI tracks observable participation and attendance without claiming to read internal emotions or replacing instructor judgment.
          </p>
        </div>

        <div className="mt-10 grid md:grid-cols-3 gap-6">
          <div className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] overflow-hidden grid sm:grid-cols-2">
            <div className="p-6 flex flex-col justify-between">
              <div>
                <Camera className="w-5 h-5 text-indigo-500" />
                <h3 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">
                  Automated Attendance Intelligence
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Track enrolled participant presence duration against configurable thresholds, with explicit camera consent, manual fallback, and full audit logging for every edit.
                </p>
              </div>
              <div className="mt-6 text-xs text-slate-500 dark:text-slate-400">
                Present · Late · Absent · Excused · CSV Export
              </div>
            </div>
            <div className="h-56 sm:h-auto">
              <ImageWithFallback
                src="/src/assets/images/hero_classroom_intelligence_1797590964593.jpg"
                alt="University seminar classroom with students engaged in collaborative discussion"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-6 flex flex-col justify-between">
            <div>
              <Mic className="w-5 h-5 text-sky-400" />
              <h3 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">
                Audio Activity Analysis
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Measures room acoustic energy, silence intervals, and estimated teacher-versus-student speaking balance without transcribing or storing raw audio recordings.
              </p>
            </div>
            <div className="mt-6 text-xs text-slate-500 dark:text-slate-400">
              No default audio storage · Real-time energy envelope
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-6 flex flex-col justify-between">
            <div>
              <BarChart3 className="w-5 h-5 text-violet-400" />
              <h3 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">
                Multimodal Engagement Scoring
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Combines configurable weights (35% visual, 35% audio, 20% interaction, 10% presence) and automatically normalizes missing signals with clear data coverage percentages.
              </p>
            </div>
            <div className="mt-6 text-xs text-slate-500 dark:text-slate-400">
              Explainable 0–100 index · Coverage thresholds
            </div>
          </div>

          <div className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-6 flex flex-col justify-between">
            <div className="grid sm:grid-cols-2 gap-6 items-center">
              <div>
                <Sparkles className="w-5 h-5 text-indigo-400" />
                <h3 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">
                  AI Teaching Recommendations & Chat
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Synthesizes real session metrics into concrete instructional suggestions—such as adding mid-lecture check-ins when participation tapers—backed by a deterministic offline rule engine.
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1020] p-4 space-y-2.5 text-xs">
                <div className="font-medium text-slate-900 dark:text-slate-100">
                  Traceable Insight Sample
                </div>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  "Observable participation declined by 7.2 points in the final 15 minutes of CS-301. Consider a 4-minute peer synthesis prompt at minute 45."
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. How It Works */}
      <section id="how-it-works" className="border-t border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111827]/40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 lg:py-20">
          <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
            02. Workflow Architecture
          </p>
          <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            How ClassPulse AI operates during a session
          </h2>

          <div className="mt-10 grid md:grid-cols-4 gap-6">
            {[
              {
                step: '01. Consent & Setup',
                desc: 'Select a classroom, verify participant consent records, and request explicit browser camera or microphone permission—or run in honest simulation/manual mode.',
              },
              {
                step: '02. Local Signal Extraction',
                desc: 'Extract head-pose orientation, presence duration, and acoustic speaking activity locally without persisting raw video or audio streams.',
              },
              {
                step: '03. Normalized Scoring',
                desc: 'Compute a 0–100 observable engagement score from available modalities, re-weighting automatically when a sensor is offline.',
              },
              {
                step: '04. Reports & Insights',
                desc: 'Generate non-biometric CSV attendance exports, printable session reports, and grounded AI teaching recommendations.',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151D2E] p-5"
              >
                <div className="text-sm font-semibold text-slate-900 dark:text-white">{item.step}</div>
                <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Privacy-First Architecture & Project Objectives */}
      <section id="about" className="max-w-7xl mx-auto px-4 sm:px-6 py-16 lg:py-20">
        <div className="grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-[#0B1020]">
              <ImageWithFallback
                src="/src/assets/images/privacy_edge_node_1797590964566.jpg"
                alt="Isometric illustration of a privacy-first local edge compute classroom hub"
                className="w-full h-72 object-cover"
              />
            </div>
          </div>

          <div className="lg:col-span-7">
            <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
              03. Privacy-First Architecture & Objectives
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Designed for data minimization and educator transparency
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              ClassPulse AI keeps classroom sensing on-device by default. External AI calls receive only aggregated session metrics—never classroom video, audio, or student biometric identifiers.
            </p>

            <div className="mt-6 grid sm:grid-cols-2 gap-4">
              {[
                'Explicit camera and microphone activation controls',
                'Zero default raw video or raw audio storage',
                'Biometric-free CSV and printable session exports',
                'Configurable retention windows and audit trail',
              ].map((point) => (
                <div key={point} className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <span>{point}</span>
                </div>
              ))}
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to="/login"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition-colors"
              >
                <ShieldCheck className="w-4 h-4" />
                Launch Educator Workspace
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                Create Instructor Account
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0B1020]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <Activity className="w-4 h-4 text-indigo-500" />
            <span>ClassPulse AI · Smarter Classrooms. Deeper Insights. Better Learning.</span>
          </div>
          <div className="flex items-center gap-6">
            <a href="#features" className="hover:text-slate-900 dark:hover:text-white">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-slate-900 dark:hover:text-white">
              Architecture
            </a>
            <Link to="/login" className="hover:text-slate-900 dark:hover:text-white">
              Sign In
            </Link>
            <span>contact@classpulse.edu</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
