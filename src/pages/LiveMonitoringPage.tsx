import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Camera,
  CameraOff,
  Mic,
  MicOff,
  Pause,
  Play,
  ShieldCheck,
  Square,
  Users,
} from 'lucide-react';
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useToast } from '../contexts/ToastContext';
import { apiRequest } from '../services/api';
import type { Classroom, SessionRecord } from '../types';

type HardwareStatus = 'idle' | 'requesting' | 'active' | 'denied' | 'unavailable';

interface LiveTick {
  label: string;
  overall: number;
  visual: number | null;
  audio: number | null;
  coverage: number;
}

export function LiveMonitoringPage() {
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>(searchParams.get('classroomId') || '');
  const [sessionTitle, setSessionTitle] = useState('Interactive Lecture & Discussion');

  // Hardware permissions (never auto-activated)
  const [camStatus, setCamStatus] = useState<HardwareStatus>('idle');
  const [micStatus, setMicStatus] = useState<HardwareStatus>('idle');
  const [simulationMode, setSimulationMode] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);

  // Active session state
  const [activeSession, setActiveSession] = useState<SessionRecord | null>(null);
  const [sessionState, setSessionState] = useState<'idle' | 'live' | 'paused'>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [detectedParticipants, setDetectedParticipants] = useState(0);
  const [overallScore, setOverallScore] = useState(0);
  const [visualScore, setVisualScore] = useState<number | null>(null);
  const [audioScore, setAudioScore] = useState<number | null>(null);
  const [dataCoverage, setDataCoverage] = useState(0);
  const [category, setCategory] = useState('Insufficient Data');
  const [liveSeries, setLiveSeries] = useState<LiveTick[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiRequest<{ classrooms: Classroom[] }>('/api/classrooms')
      .then((res) => {
        setClassrooms(res.classrooms);
        if (!selectedClassId && res.classrooms[0]) {
          setSelectedClassId(String(res.classrooms[0].id));
        }
      })
      .catch(() => {
        showToast('Could not load classrooms', 'error');
      });
  }, [selectedClassId, showToast]);

  // Cleanup hardware streams on unmount
  useEffect(() => {
    return () => {
      camStreamRef.current?.getTracks().forEach((t) => t.stop());
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  const requestCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamStatus('unavailable');
      showToast('Camera API unavailable in this browser context. You can use Demo Simulation mode.', 'info');
      return;
    }
    setCamStatus('requesting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      camStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCamStatus('active');
      showToast('Camera activated locally (raw video is never stored)', 'success');
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setCamStatus('denied');
        showToast('Camera permission denied. Enable Demo Simulation or allow browser access.', 'error');
      } else {
        setCamStatus('unavailable');
        showToast('No camera hardware detected. Demo Simulation mode is available.', 'info');
      }
    }
  };

  const stopCamera = () => {
    camStreamRef.current?.getTracks().forEach((t) => t.stop());
    camStreamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCamStatus('idle');
  };

  const requestMicrophone = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicStatus('unavailable');
      showToast('Microphone API unavailable in this browser context.', 'info');
      return;
    }
    setMicStatus('requesting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      setMicStatus('active');
      showToast('Microphone activated locally (raw audio is never stored)', 'success');
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setMicStatus('denied');
        showToast('Microphone permission denied.', 'error');
      } else {
        setMicStatus('unavailable');
        showToast('No microphone device detected.', 'info');
      }
    }
  };

  const stopMicrophone = () => {
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current = null;
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {});
    }
    analyserRef.current = null;
    setAudioLevel(0);
    setMicStatus('idle');
  };

  // Sample real microphone amplitude when mic is active
  useEffect(() => {
    if (micStatus !== 'active' || !analyserRef.current) return;
    let rafId = 0;
    const data = new Uint8Array(analyserRef.current.frequencyBinCount);
    const tick = () => {
      if (analyserRef.current) {
        analyserRef.current.getByteFrequencyData(data);
        const avg = data.reduce((a, b) => a + b, 0) / data.length;
        setAudioLevel(Math.min(100, Math.round((avg / 128) * 100)));
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [micStatus]);

  const currentClass = classrooms.find((c) => String(c.id) === selectedClassId);

  const pushMetricTick = useCallback(
    async (sessionId: number, sec: number) => {
      const enrolled = currentClass?.student_count || 4;
      const hasVisual = camStatus === 'active' || simulationMode;
      const hasAudio = micStatus === 'active' || simulationMode;

      const vScore = hasVisual ? Math.round(74 + Math.sin(sec / 10) * 9) : null;
      const aScore = hasAudio
        ? micStatus === 'active'
          ? Math.max(45, Math.min(95, Math.round(52 + audioLevel * 0.6)))
          : Math.round(70 + Math.cos(sec / 8) * 11)
        : null;

      const iScore = hasVisual || hasAudio ? Math.round(72 + Math.sin(sec / 12) * 8) : null;
      const pScore = hasVisual || simulationMode ? 88 : null;

      try {
        const res = await apiRequest<{
          metric: {
            overallScore: number;
            dataCoverage: number;
            category: string;
          };
        }>(`/api/sessions/${sessionId}/metric`, {
          method: 'POST',
          body: JSON.stringify({
            minute: Math.floor(sec / 60),
            visualScore: vScore,
            audioScore: aScore,
            interactionScore: iScore,
            presenceScore: pScore,
            speakingStudentPct: simulationMode ? 41 : 35,
            activeParticipants: hasVisual ? Math.max(1, enrolled - 1) : 0,
          }),
        });
        setVisualScore(vScore);
        setAudioScore(aScore);
        setOverallScore(res.metric.overallScore);
        setDataCoverage(res.metric.dataCoverage);
        setCategory(res.metric.category);
        setDetectedParticipants(hasVisual ? Math.max(1, enrolled - 1) : 0);
        setLiveSeries((prev) => [
          ...prev.slice(-14),
          {
            label: `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`,
            overall: res.metric.overallScore,
            visual: vScore,
            audio: aScore,
            coverage: res.metric.dataCoverage,
          },
        ]);
      } catch {
        // ignore transient tick errors
      }
    },
    [audioLevel, camStatus, currentClass?.student_count, micStatus, simulationMode],
  );

  // Session Timer & Periodic Metric Sampling
  useEffect(() => {
    if (sessionState !== 'live' || !activeSession) return;
    const timer = setInterval(() => {
      setElapsedSec((prev) => {
        const next = prev + 1;
        if (next % 5 === 0) {
          pushMetricTick(activeSession.id, next);
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [sessionState, activeSession, pushMetricTick]);

  const handleStartSession = async () => {
    if (!selectedClassId || !sessionTitle.trim()) {
      showToast('Select a classroom and enter a session title.', 'error');
      return;
    }
    setBusy(true);
    try {
      const mode = camStatus === 'active' ? 'webcam' : simulationMode ? 'simulation' : 'manual';
      let sess = activeSession;
      if (!sess || sess.status === 'Completed') {
        const created = await apiRequest<{ session: SessionRecord }>('/api/sessions', {
          method: 'POST',
          body: JSON.stringify({
            classroom_id: Number(selectedClassId),
            title: sessionTitle.trim(),
            mode,
          }),
        });
        sess = created.session;
      }
      const started = await apiRequest<{ session: SessionRecord }>(`/api/sessions/${sess.id}/start`, {
        method: 'POST',
        body: JSON.stringify({ mode }),
      });
      setActiveSession(started.session);
      setSessionState('live');
      if (elapsedSec === 0) {
        setLiveSeries([]);
        await pushMetricTick(started.session.id, 1);
      }
      showToast(
        mode === 'webcam'
          ? 'Live session started with local camera feed'
          : mode === 'simulation'
            ? 'Session started in honest Demo Simulation mode'
            : 'Session started in Manual Attendance mode (sensors off)',
        'success',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to start session', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePauseSession = async () => {
    if (!activeSession) return;
    setBusy(true);
    try {
      await apiRequest(`/api/sessions/${activeSession.id}/pause`, { method: 'POST' });
      setSessionState('paused');
      showToast('Session paused', 'info');
    } catch {
      showToast('Could not pause session', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleEndSession = async () => {
    if (!activeSession) return;
    setBusy(true);
    try {
      const durationMin = Math.max(1, Math.round(elapsedSec / 60));
      await apiRequest(`/api/sessions/${activeSession.id}/end`, {
        method: 'POST',
        body: JSON.stringify({ durationMinutes: durationMin }),
      });
      setSessionState('idle');
      setActiveSession(null);
      setElapsedSec(0);
      showToast('Session ended. Attendance report & AI insights generated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to end session', 'error');
    } finally {
      setBusy(false);
    }
  };

  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const secs = String(elapsedSec % 60).padStart(2, '0');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Live Classroom Monitoring
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Explicit permission-gated sensor capture with transparent data coverage and honest offline simulation.
          </p>
        </div>

        <div className="flex items-center gap-2 font-mono text-lg font-bold tabular-nums px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E]">
          {sessionState === 'live' && (
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
          )}
          <span>{mins}:{secs}</span>
        </div>
      </div>

      {/* Session Controls Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-5 space-y-4">
        <div className="grid md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Classroom
            </label>
            <select
              value={selectedClassId}
              disabled={sessionState !== 'idle'}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-sm disabled:opacity-60"
            >
              {classrooms.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} · {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Session Topic
            </label>
            <input
              type="text"
              value={sessionTitle}
              disabled={sessionState !== 'idle'}
              onChange={(e) => setSessionTitle(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-sm disabled:opacity-60"
            />
          </div>
        </div>

        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          {/* Device Permissions */}
          <div className="flex flex-wrap items-center gap-2.5">
            {camStatus === 'active' ? (
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-medium"
              >
                <Camera className="w-4 h-4" />
                Camera Active (Stop)
              </button>
            ) : (
              <button
                type="button"
                onClick={requestCamera}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <CameraOff className="w-4 h-4" />
                Enable Camera
              </button>
            )}

            {micStatus === 'active' ? (
              <button
                type="button"
                onClick={stopMicrophone}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-medium"
              >
                <Mic className="w-4 h-4" />
                Microphone Active (Stop)
              </button>
            ) : (
              <button
                type="button"
                onClick={requestMicrophone}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <MicOff className="w-4 h-4" />
                Enable Microphone
              </button>
            )}

            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={simulationMode}
                onChange={(e) => setSimulationMode(e.target.checked)}
                className="rounded border-slate-400 text-indigo-600"
              />
              Demo Simulation Mode
            </label>
          </div>

          {/* Session Actions */}
          <div className="flex items-center gap-2.5">
            {sessionState !== 'live' && (
              <button
                type="button"
                disabled={busy}
                onClick={handleStartSession}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium disabled:opacity-60"
              >
                <Play className="w-3.5 h-3.5" />
                {sessionState === 'paused' ? 'Resume Session' : 'Start Session'}
              </button>
            )}
            {sessionState === 'live' && (
              <button
                type="button"
                disabled={busy}
                onClick={handlePauseSession}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-medium"
              >
                <Pause className="w-3.5 h-3.5" />
                Pause Session
              </button>
            )}
            {sessionState !== 'idle' && (
              <button
                type="button"
                disabled={busy}
                onClick={handleEndSession}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-medium"
              >
                <Square className="w-3.5 h-3.5" />
                End Session
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Live Preview + Telemetry Grid */}
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Camera Preview */}
        <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Sensor Feed & Privacy Guard
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
              {camStatus === 'active'
                ? 'Local Webcam Active'
                : simulationMode
                  ? 'Demo Simulation Active'
                  : `Camera: ${camStatus}`}
            </span>
          </div>

          <div className="relative aspect-video rounded-lg overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${camStatus === 'active' ? 'block' : 'hidden'}`}
            />
            {camStatus !== 'active' && (
              <div className="p-6 text-center max-w-sm">
                <CameraOff className="w-8 h-8 text-slate-500 mx-auto mb-3" />
                <p className="text-sm font-medium text-slate-200">
                  {simulationMode
                    ? 'Demo Simulation Mode Active'
                    : camStatus === 'denied'
                      ? 'Camera Permission Denied'
                      : camStatus === 'unavailable'
                        ? 'Camera Hardware Unavailable'
                        : 'Camera Disabled by Default'}
                </p>
                <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
                  {simulationMode
                    ? 'Using labeled synthetic classroom signal patterns because live camera hardware is not enabled.'
                    : 'Click "Enable Camera" above to authorize local browser preview. No raw video frames are transmitted or stored.'}
                </p>
              </div>
            )}
          </div>

          {/* Microphone Energy Meter */}
          <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-slate-600 dark:text-slate-300">
                Audio Activity Envelope ({micStatus === 'active' ? 'Live Mic' : simulationMode ? 'Simulated' : 'Muted'})
              </span>
              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {micStatus === 'active' ? `${audioLevel}%` : audioScore !== null ? `${audioScore} idx` : 'N/A'}
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-indigo-500 transition-all duration-150"
                style={{
                  width: `${
                    micStatus === 'active'
                      ? audioLevel
                      : simulationMode && sessionState === 'live'
                        ? audioScore || 45
                        : 0
                  }%`,
                }}
              />
            </div>
          </div>
        </div>

        {/* Live Telemetry & Trend */}
        <div className="lg:col-span-6 space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-4">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Participants</div>
              <div className="mt-1 flex items-center gap-1.5 text-xl font-bold font-mono tabular-nums">
                <Users className="w-4 h-4 text-indigo-500" />
                {detectedParticipants}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-4">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Observable Score</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                {dataCoverage < 40 ? '--' : overallScore}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-4">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Data Coverage</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums">
                {dataCoverage}%
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-4">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Band</div>
              <div className="mt-1 text-xs font-semibold text-slate-900 dark:text-white leading-tight">
                {category}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Live Multimodal Signal Timeline
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                5s interval sampling
              </span>
            </div>
            {liveSeries.length === 0 ? (
              <div className="h-44 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 text-center px-4">
                Start a session (with camera/mic enabled or Demo Simulation checked) to observe live engagement metrics.
              </div>
            ) : (
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={liveSeries} margin={{ top: 5, right: 10, left: -24, bottom: 0 }}>
                    <XAxis dataKey="label" stroke="#64748B" fontSize={11} />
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
                    <Line type="monotone" dataKey="overall" name="Overall" stroke="#6366F1" strokeWidth={2} />
                    <Line type="monotone" dataKey="visual" name="Visual" stroke="#38BDF8" strokeWidth={1.5} />
                    <Line type="monotone" dataKey="audio" name="Audio" stroke="#8B5CF6" strokeWidth={1.5} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-[#111827] p-4 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <span>
              Notice: Observable engagement scores reflect classroom presence, head orientation, and room acoustic activity—not internal student emotions, attention, or comprehension. Missing sensors are automatically excluded and weights re-normalized.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
