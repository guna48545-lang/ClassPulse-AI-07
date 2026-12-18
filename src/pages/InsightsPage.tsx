import React, { useCallback, useEffect, useState } from 'react';
import { Bot, Send, Sparkles, User } from 'lucide-react';
import { useToast } from '../contexts/ToastContext';
import { apiRequest } from '../services/api';
import type { AIInsightRecord, Classroom } from '../types';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  provider?: string;
}

const SUGGESTED_PROMPTS = [
  "How was today's classroom engagement?",
  'Which sessions had the highest participation?',
  'What teaching strategies could improve interaction?',
  "Compare this week's sessions.",
  'Summarize the attendance report.',
];

export function InsightsPage() {
  const { showToast } = useToast();

  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [classroomId, setClassroomId] = useState('');
  const [mode, setMode] = useState<'auto' | 'local'>('auto');
  const [insights, setInsights] = useState<AIInsightRecord[]>([]);
  const [generating, setGenerating] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      provider: 'local-rule-engine',
      text: 'Ask any question about attendance trends, engagement fluctuations, or session comparisons. Every response is grounded strictly in your recorded SQLite classroom metrics.',
    },
  ]);
  const [input, setInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  const loadInsights = useCallback(async () => {
    try {
      const [cRes, iRes] = await Promise.all([
        apiRequest<{ classrooms: Classroom[] }>('/api/classrooms'),
        apiRequest<{ insights: AIInsightRecord[] }>('/api/ai/insights'),
      ]);
      setClassrooms(cRes.classrooms);
      setInsights(iRes.insights);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load AI insights', 'error');
    }
  }, [showToast]);

  useEffect(() => {
    loadInsights();
  }, [loadInsights]);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await apiRequest<{ insight: AIInsightRecord }>('/api/ai/insights', {
        method: 'POST',
        body: JSON.stringify({
          classroomId: classroomId ? Number(classroomId) : null,
          mode,
        }),
      });
      setInsights((prev) => [res.insight, ...prev]);
      showToast(`Insights generated (${res.insight.provider})`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to generate insights', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const sendQuestion = async (questionText: string) => {
    const q = questionText.trim();
    if (!q) return;
    setMessages((prev) => [...prev, { role: 'user', text: q }]);
    setInput('');
    setChatLoading(true);
    try {
      const res = await apiRequest<{ answer: string; provider: string }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          question: q,
          classroomId: classroomId ? Number(classroomId) : null,
          mode,
        }),
      });
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: res.answer, provider: res.provider },
      ]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to get AI response', 'error');
    } finally {
      setChatLoading(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendQuestion(input);
  };

  const activeInsight = insights[0];
  const parseList = (json?: string): string[] => {
    if (!json) return [];
    try {
      const arr = JSON.parse(json);
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            AI Teaching Insights Agent
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Evidence-traceable pedagogical recommendations with an offline rule-based fallback engine.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={classroomId}
            onChange={(e) => setClassroomId(e.target.value)}
            aria-label="Select classroom scope"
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
            value={mode}
            onChange={(e) => setMode(e.target.value as 'auto' | 'local')}
            aria-label="Select AI engine mode"
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] text-xs"
          >
            <option value="auto">Auto (Gemini + Local Fallback)</option>
            <option value="local">Offline Rule Engine Only</option>
          </select>

          <button
            type="button"
            onClick={handleGenerate}
            disabled={generating}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium disabled:opacity-60 whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {generating ? 'Analyzing Metrics...' : 'Generate Fresh Insights'}
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left: Structured 7-Section Pedagogical Report */}
        <div className="lg:col-span-7 space-y-4">
          {!activeInsight ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-8 text-center text-sm text-slate-500">
              Click "Generate Fresh Insights" to analyze your classroom metrics.
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] p-6 space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <span>Engine: {activeInsight.provider}</span>
                <span className="font-mono">{activeInsight.created_at}</span>
              </div>

              <div>
                <h2 className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                  1. Session Summary
                </h2>
                <p className="mt-1.5 text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                  {activeInsight.summary}
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4 pt-3 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                    2. Attendance Insights
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {activeInsight.attendance_insights}
                  </p>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                    3. Engagement Insights
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {activeInsight.engagement_insights}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                  4. Participation Observations
                </h3>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {activeInsight.participation_observations}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                  5. Teaching Recommendations
                </h3>
                <ul className="mt-2 space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc list-inside">
                  {parseList(activeInsight.recommendations_json).map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>

              <div className="grid sm:grid-cols-2 gap-4 pt-3 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <h3 className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                    6. Areas Requiring Attention
                  </h3>
                  <ul className="mt-1.5 space-y-1 text-xs text-slate-600 dark:text-slate-400 list-disc list-inside">
                    {parseList(activeInsight.attention_areas_json).map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    7. Suggested Next Steps
                  </h3>
                  <ul className="mt-1.5 space-y-1 text-xs text-slate-600 dark:text-slate-400 list-disc list-inside">
                    {parseList(activeInsight.next_steps_json).map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: Interactive AI Teaching Assistant Chat */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D2E] flex flex-col h-[620px]">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <Bot className="w-4 h-4 text-indigo-500" />
              Classroom Intelligence Q&A
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">Aggregated metrics only</span>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex gap-2.5 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {m.role === 'assistant' && (
                  <div className="w-7 h-7 rounded-lg bg-indigo-500/15 text-indigo-500 flex items-center justify-center shrink-0">
                    <Bot className="w-4 h-4" />
                  </div>
                )}
                <div
                  className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                    m.role === 'user'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-[#0B1020] text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {m.text}
                  {m.provider && (
                    <div className="mt-1.5 text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                      Source: {m.provider}
                    </div>
                  )}
                </div>
                {m.role === 'user' && (
                  <div className="w-7 h-7 rounded-lg bg-slate-200 dark:bg-slate-800 flex items-center justify-center shrink-0">
                    <User className="w-3.5 h-3.5" />
                  </div>
                )}
              </div>
            ))}
            {chatLoading && (
              <div className="text-xs text-slate-500 dark:text-slate-400">Analyzing recorded metrics...</div>
            )}
          </div>

          {/* Suggested Prompts */}
          <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-1.5">
            {SUGGESTED_PROMPTS.map((p) => (
              <button
                key={p}
                type="button"
                disabled={chatLoading}
                onClick={() => sendQuestion(p)}
                className="text-[11px] px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left"
              >
                {p}
              </button>
            ))}
          </div>

          <form onSubmit={handleFormSubmit} className="p-3 border-t border-slate-200 dark:border-slate-800 flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about sessions, attendance, or strategies..."
              className="flex-1 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] text-xs"
            />
            <button
              type="submit"
              disabled={chatLoading || !input.trim()}
              className="px-3.5 h-9 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-60 flex items-center justify-center"
              aria-label="Send message"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
