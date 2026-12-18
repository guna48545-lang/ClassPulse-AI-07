import { GoogleGenAI } from '@google/genai';

export interface SignalInputs {
  visualScore: number | null;
  audioScore: number | null;
  interactionScore: number | null;
  presenceScore: number | null;
}

export interface ScoringWeights {
  visual: number;
  audio: number;
  interaction: number;
  presence: number;
}

export interface ComputedEngagement {
  overallScore: number;
  dataCoverage: number;
  category:
    | 'High Engagement'
    | 'Moderate Engagement'
    | 'Low Observable Participation'
    | 'Insufficient Data';
  normalizedWeights: ScoringWeights;
}

export function computeMultimodalScore(
  signals: SignalInputs,
  weights: ScoringWeights = { visual: 35, audio: 35, interaction: 20, presence: 10 },
): ComputedEngagement {
  const entries: Array<{ key: keyof ScoringWeights; value: number | null; weight: number }> = [
    { key: 'visual', value: signals.visualScore, weight: weights.visual },
    { key: 'audio', value: signals.audioScore, weight: weights.audio },
    { key: 'interaction', value: signals.interactionScore, weight: weights.interaction },
    { key: 'presence', value: signals.presenceScore, weight: weights.presence },
  ];

  const totalConfiguredWeight = entries.reduce((acc, e) => acc + e.weight, 0) || 100;
  const available = entries.filter(
    (e) => typeof e.value === 'number' && !Number.isNaN(e.value),
  );
  const availableWeight = available.reduce((acc, e) => acc + e.weight, 0);
  const dataCoverage = Number(((availableWeight / totalConfiguredWeight) * 100).toFixed(1));

  const normalizedWeights: ScoringWeights = {
    visual: 0,
    audio: 0,
    interaction: 0,
    presence: 0,
  };

  if (availableWeight <= 0 || dataCoverage < 40) {
    return {
      overallScore: 0,
      dataCoverage,
      category: 'Insufficient Data',
      normalizedWeights,
    };
  }

  let score = 0;
  for (const item of available) {
    const norm = item.weight / availableWeight;
    normalizedWeights[item.key] = Number((norm * 100).toFixed(1));
    score += Number(item.value) * norm;
  }

  const overallScore = Number(Math.min(100, Math.max(0, score)).toFixed(1));
  const category =
    overallScore >= 75
      ? 'High Engagement'
      : overallScore >= 50
        ? 'Moderate Engagement'
        : 'Low Observable Participation';

  return {
    overallScore,
    dataCoverage,
    category,
    normalizedWeights,
  };
}

export interface AnalyticsSnapshot {
  classroomName: string;
  sessionTitle: string | null;
  totalStudents: number;
  totalSessions: number;
  attendanceRatePct: number;
  avgEngagementScore: number;
  avgVisualScore: number | null;
  avgAudioScore: number | null;
  avgInteractionScore: number | null;
  firstHalfEngagement: number | null;
  secondHalfEngagement: number | null;
  avgStudentSpeakingPct: number | null;
  topSession: { title: string; engagement: number; classroom: string } | null;
  lowestSession: { title: string; engagement: number; classroom: string } | null;
  recentReports: Array<{
    title: string;
    date: string;
    attendancePct: number;
    engagementScore: number;
  }>;
}

export interface StructuredInsight {
  provider: string;
  summary: string;
  attendanceInsights: string;
  engagementInsights: string;
  participationObservations: string;
  recommendations: string[];
  attentionAreas: string[];
  nextSteps: string[];
}

export function generateRuleBasedInsights(snapshot: AnalyticsSnapshot): StructuredInsight {
  const recommendations: string[] = [];
  const attentionAreas: string[] = [];
  const nextSteps: string[] = [];

  const hasDrop =
    snapshot.firstHalfEngagement !== null &&
    snapshot.secondHalfEngagement !== null &&
    snapshot.firstHalfEngagement - snapshot.secondHalfEngagement >= 4;

  if (hasDrop) {
    recommendations.push(
      `Observable participation declined from ${snapshot.firstHalfEngagement} in the first half to ${snapshot.secondHalfEngagement} in the second half. Add a brief interactive check-in or structured Q&A around the midpoint.`,
    );
    attentionAreas.push(
      `Second-half engagement dropped by ${(snapshot.firstHalfEngagement! - snapshot.secondHalfEngagement!).toFixed(1)} points across measured intervals.`,
    );
  } else {
    recommendations.push(
      `Observable classroom engagement remained steady at ${snapshot.avgEngagementScore}/100 across ${snapshot.totalSessions} recorded session(s). Maintain your current pacing between lecture and discussion.`,
    );
  }

  if (snapshot.avgAudioScore !== null && snapshot.avgStudentSpeakingPct !== null) {
    if (snapshot.avgStudentSpeakingPct >= 35) {
      recommendations.push(
        `Student speaking activity averaged ${snapshot.avgStudentSpeakingPct}% of active audio intervals, indicating healthy collaborative dialogue. Continue integrating group discussion blocks.`,
      );
    } else {
      recommendations.push(
        `Student speaking share averaged ${snapshot.avgStudentSpeakingPct}% of active intervals. Consider pairing students for 5-minute think-pair-share prompts to broaden vocal participation.`,
      );
      attentionAreas.push(
        `Teacher speaking time dominated audio intervals (${(100 - snapshot.avgStudentSpeakingPct).toFixed(0)}%).`,
      );
    }
  }

  if (snapshot.attendanceRatePct < 80) {
    attentionAreas.push(
      `Overall attendance rate is ${snapshot.attendanceRatePct}%, below the 80% target benchmark.`,
    );
    nextSteps.push('Review recent absence and late check-in logs and follow up with impacted students.');
  } else {
    nextSteps.push(
      `Attendance consistency is strong at ${snapshot.attendanceRatePct}% across ${snapshot.totalStudents} enrolled students.`,
    );
  }

  if (snapshot.topSession) {
    nextSteps.push(
      `Replicate the activity cadence from "${snapshot.topSession.title}" (${snapshot.topSession.engagement}/100 observable engagement).`,
    );
  }

  if (attentionAreas.length === 0) {
    attentionAreas.push('No critical drops detected in current observable classroom metrics.');
  }

  const summary = `Analysis of ${snapshot.classroomName}${snapshot.sessionTitle ? ` (${snapshot.sessionTitle})` : ''} across ${snapshot.totalSessions} recorded session(s) shows an attendance rate of ${snapshot.attendanceRatePct}% and an average observable engagement score of ${snapshot.avgEngagementScore}/100.`;

  const attendanceInsights = `${snapshot.attendanceRatePct}% average attendance across ${snapshot.totalStudents} enrolled student(s) in the selected scope.`;

  const engagementInsights =
    snapshot.avgVisualScore !== null && snapshot.avgAudioScore !== null
      ? `Visual participation averaged ${snapshot.avgVisualScore}/100 and audio participation averaged ${snapshot.avgAudioScore}/100 (observable activity indicators only).`
      : `Engagement score averaged ${snapshot.avgEngagementScore}/100 based on available classroom telemetry.`;

  const participationObservations =
    snapshot.avgStudentSpeakingPct !== null
      ? `Estimated student speaking share averaged ${snapshot.avgStudentSpeakingPct}% across active classroom intervals.`
      : `Interaction consistency averaged ${snapshot.avgInteractionScore ?? snapshot.avgEngagementScore}/100.`;

  return {
    provider: 'local-rule-engine',
    summary,
    attendanceInsights,
    engagementInsights,
    participationObservations,
    recommendations,
    attentionAreas,
    nextSteps,
  };
}

export function answerRuleBasedQuestion(
  question: string,
  snapshot: AnalyticsSnapshot,
): { answer: string; provider: string } {
  const q = question.toLowerCase();
  if (q.includes('highest') || q.includes('best') || q.includes('top')) {
    if (snapshot.topSession) {
      return {
        provider: 'local-rule-engine',
        answer: `Based on recorded metrics, "${snapshot.topSession.title}" (${snapshot.topSession.classroom}) achieved the highest observable engagement score at ${snapshot.topSession.engagement}/100. Across all ${snapshot.totalSessions} recorded sessions, overall engagement averages ${snapshot.avgEngagementScore}/100.`,
      };
    }
  }
  if (q.includes('attendance') || q.includes('absent') || q.includes('present')) {
    return {
      provider: 'local-rule-engine',
      answer: `Across ${snapshot.totalStudents} enrolled students and ${snapshot.totalSessions} recorded session(s) in ${snapshot.classroomName}, the overall attendance rate is ${snapshot.attendanceRatePct}%. Recent session reports show consistent check-in tracking without biometric export.`,
    };
  }
  if (q.includes('compare') || q.includes('week')) {
    const list = snapshot.recentReports
      .slice(0, 4)
      .map((r) => `• ${r.title} (${r.date}): ${r.attendancePct}% attendance, ${r.engagementScore}/100 engagement`)
      .join('\n');
    return {
      provider: 'local-rule-engine',
      answer: `Here is a comparison of recent recorded sessions in ${snapshot.classroomName}:\n${list || 'No completed sessions recorded yet.'}`,
    };
  }
  if (q.includes('improve') || q.includes('strategy') || q.includes('strategies') || q.includes('recommend')) {
    const insights = generateRuleBasedInsights(snapshot);
    return {
      provider: 'local-rule-engine',
      answer: `Grounded in your current metrics (${snapshot.avgEngagementScore}/100 engagement, ${snapshot.attendanceRatePct}% attendance):\n${insights.recommendations.map((r, i) => `${i + 1}. ${r}`).join('\n')}`,
    };
  }

  const insights = generateRuleBasedInsights(snapshot);
  return {
    provider: 'local-rule-engine',
    answer: `${insights.summary}\n\n• Attendance: ${insights.attendanceInsights}\n• Engagement: ${insights.engagementInsights}\n• Recommendation: ${insights.recommendations[0]}`,
  };
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export async function generateGeminiInsights(
  snapshot: AnalyticsSnapshot,
  mode: string,
): Promise<StructuredInsight> {
  if (mode === 'local') {
    return generateRuleBasedInsights(snapshot);
  }

  const ai = getGeminiClient();
  if (!ai) {
    return generateRuleBasedInsights(snapshot);
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      store: false,
      system_instruction:
        'You are an analytical pedagogical assistant for ClassPulse AI. Base every claim strictly on the provided JSON classroom metrics snapshot. Never invent numbers, never claim to read internal emotions or cognitive attention, and describe scores strictly as observable classroom activity indicators.',
      input: `Analyze this aggregated classroom telemetry snapshot (no raw video, audio, or student PII is included) and return structured teaching insights:\n${JSON.stringify(snapshot, null, 2)}`,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string' },
            attendanceInsights: { type: 'string' },
            engagementInsights: { type: 'string' },
            participationObservations: { type: 'string' },
            recommendations: { type: 'array', items: { type: 'string' } },
            attentionAreas: { type: 'array', items: { type: 'string' } },
            nextSteps: { type: 'array', items: { type: 'string' } },
          },
          required: [
            'summary',
            'attendanceInsights',
            'engagementInsights',
            'participationObservations',
            'recommendations',
            'attentionAreas',
            'nextSteps',
          ],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text || '{}');
    return {
      provider: 'gemini-4-hydrogen',
      summary: String(parsed.summary || ''),
      attendanceInsights: String(parsed.attendanceInsights || ''),
      engagementInsights: String(parsed.engagementInsights || ''),
      participationObservations: String(parsed.participationObservations || ''),
      recommendations: Array.isArray(parsed.recommendations) ? parsed.recommendations.map(String) : [],
      attentionAreas: Array.isArray(parsed.attentionAreas) ? parsed.attentionAreas.map(String) : [],
      nextSteps: Array.isArray(parsed.nextSteps) ? parsed.nextSteps.map(String) : [],
    };
  } catch (err) {
    console.warn('Gemini insights fallback to local rule engine:', err instanceof Error ? err.message : err);
    return generateRuleBasedInsights(snapshot);
  }
}

export async function answerGeminiChat(
  question: string,
  snapshot: AnalyticsSnapshot,
  mode: string,
): Promise<{ answer: string; provider: string }> {
  if (mode === 'local') {
    return answerRuleBasedQuestion(question, snapshot);
  }

  const ai = getGeminiClient();
  if (!ai) {
    return answerRuleBasedQuestion(question, snapshot);
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      store: false,
      system_instruction:
        'You are the ClassPulse AI teaching insights assistant. Answer concisely and trace every quantitative statement directly to the JSON metrics snapshot provided. Never invent metrics that are absent from the snapshot. Clarify when appropriate that engagement metrics represent observable activity rather than internal mental states.',
      input: `Question: ${question}\n\nVerified Classroom Metrics Snapshot:\n${JSON.stringify(snapshot, null, 2)}`,
      generation_config: { thinking_level: 'low' },
    });

    if (interaction.output_text) {
      return {
        provider: 'gemini-4-hydrogen',
        answer: interaction.output_text,
      };
    }
    return answerRuleBasedQuestion(question, snapshot);
  } catch (err) {
    console.warn('Gemini chat fallback to local rule engine:', err instanceof Error ? err.message : err);
    return answerRuleBasedQuestion(question, snapshot);
  }
}
