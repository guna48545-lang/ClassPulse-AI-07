export type UserRole = 'Administrator' | 'Teacher';

export interface User {
  id: number;
  email: string;
  name: string;
  role: UserRole;
  avatar_url?: string | null;
  department?: string | null;
}

export interface Classroom {
  id: number;
  code: string;
  name: string;
  description: string;
  teacher_id?: number | null;
  teacher_name: string;
  schedule: string;
  room: string;
  status: 'Active' | 'Scheduled' | 'Archived';
  student_count?: number;
  session_count?: number;
  attendance_rate?: number | null;
  avg_engagement?: number | null;
  created_at?: string;
}

export interface Student {
  id: number;
  student_code: string;
  name: string;
  email: string;
  classroom_id?: number | null;
  classroom_code?: string | null;
  classroom_name?: string | null;
  avatar_url?: string | null;
  enrollment_consent: number;
  total_records?: number;
  attended_records?: number;
  created_at?: string;
}

export type AttendanceStatus = 'Present' | 'Absent' | 'Late' | 'Excused';

export interface AttendanceRecord {
  id: number;
  session_id?: number | null;
  student_id: number;
  student_code: string;
  student_name: string;
  student_avatar?: string | null;
  classroom_id: number;
  classroom_code: string;
  classroom_name?: string;
  session_title?: string | null;
  attendance_date: string;
  check_in_time?: string | null;
  presence_duration_min: number;
  status: AttendanceStatus;
  source: 'vision' | 'manual' | 'simulation';
  notes?: string;
  updated_at?: string;
}

export interface SessionRecord {
  id: number;
  classroom_id: number;
  classroom_code?: string;
  classroom_name?: string;
  title: string;
  session_date: string;
  start_time: string;
  end_time?: string | null;
  duration_minutes: number;
  status: 'Scheduled' | 'Live' | 'Paused' | 'Completed';
  mode: 'webcam' | 'simulation' | 'manual';
  data_coverage: number;
  avg_engagement?: number | null;
  present_count?: number;
  enrolled_count?: number;
}

export interface EngagementMetric {
  id: number;
  session_id: number;
  classroom_id: number;
  session_title?: string;
  session_date?: string;
  classroom_code?: string;
  timestamp_minute: number;
  visual_score: number | null;
  audio_score: number | null;
  interaction_score: number | null;
  presence_score: number | null;
  overall_score: number;
  category:
    | 'High Engagement'
    | 'Moderate Engagement'
    | 'Low Observable Participation'
    | 'Insufficient Data';
  data_coverage: number;
  speaking_teacher_pct: number;
  speaking_student_pct: number;
  active_participants: number;
}

export interface AIInsightRecord {
  id: number;
  session_id?: number | null;
  classroom_id?: number | null;
  classroom_code?: string | null;
  classroom_name?: string | null;
  session_title?: string | null;
  provider: string;
  summary: string;
  attendance_insights: string;
  engagement_insights: string;
  participation_observations: string;
  recommendations_json: string;
  attention_areas_json: string;
  next_steps_json: string;
  metrics_snapshot_json: string;
  created_at: string;
}

export interface SessionReport {
  id: number;
  session_id: number;
  classroom_id: number;
  classroom_code?: string;
  classroom_name?: string;
  title: string;
  report_date: string;
  start_time?: string;
  end_time?: string | null;
  duration_minutes?: number;
  present_count: number;
  absent_count: number;
  total_students: number;
  attendance_pct: number;
  engagement_score: number;
  audio_summary: string;
  visual_summary: string;
  observations: string;
  recommendations_json: string;
  created_at: string;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning';
  is_read: number;
  created_at: string;
}

export interface AuditLogItem {
  id: number;
  user_email: string;
  action: string;
  entity_type: string;
  entity_id?: string | null;
  details: string;
  created_at: string;
}

export interface ConsentRecord {
  id: number;
  subject_type: 'student' | 'classroom';
  subject_id: number;
  subject_name: string;
  camera_consent: number;
  audio_consent: number;
  analytics_consent: number;
  recorded_by: string;
  updated_at: string;
}

export interface AppSettings {
  attendanceThresholdPct: number;
  lateGraceMinutes: number;
  weights: {
    visual: number;
    audio: number;
    interaction: number;
    presence: number;
  };
  aiProvider: 'auto' | 'gemini' | 'local';
  cameraResolution: '720p' | '1080p' | '480p';
  cameraFps: number;
  microphoneNoiseGateDb: number;
  retentionDays: number;
  storeRawVideo: boolean;
  storeRawAudio: boolean;
  anonymizeExports: boolean;
  theme: 'dark' | 'light';
}
