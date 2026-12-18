import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './auth.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'classpulse.db');

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  initializeSchema(db);
  seedDatabaseIfEmpty(db);
  dbInstance = db;
  return db;
}

function initializeSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('Administrator', 'Teacher')),
      password_hash TEXT NOT NULL,
      avatar_url TEXT,
      department TEXT DEFAULT 'Computer Science',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL,
      token TEXT NOT NULL UNIQUE,
      expires_at INTEGER NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS classrooms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      teacher_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      teacher_name TEXT NOT NULL,
      schedule TEXT NOT NULL,
      room TEXT NOT NULL DEFAULT 'Hall 204',
      status TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Active', 'Scheduled', 'Archived')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      classroom_id INTEGER REFERENCES classrooms(id) ON DELETE SET NULL,
      avatar_url TEXT,
      enrollment_consent INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS classroom_students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      classroom_id INTEGER NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      enrolled_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(classroom_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      classroom_id INTEGER NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      session_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT,
      duration_minutes INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Scheduled' CHECK(status IN ('Scheduled', 'Live', 'Paused', 'Completed')),
      mode TEXT NOT NULL DEFAULT 'simulation' CHECK(mode IN ('webcam', 'simulation', 'manual')),
      data_coverage REAL NOT NULL DEFAULT 100,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS attendance_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER REFERENCES sessions(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      classroom_id INTEGER NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
      attendance_date TEXT NOT NULL,
      check_in_time TEXT,
      presence_duration_min INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL CHECK(status IN ('Present', 'Absent', 'Late', 'Excused')),
      source TEXT NOT NULL DEFAULT 'manual' CHECK(source IN ('vision', 'manual', 'simulation')),
      notes TEXT DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS engagement_metrics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      classroom_id INTEGER NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
      timestamp_minute INTEGER NOT NULL,
      visual_score REAL,
      audio_score REAL,
      interaction_score REAL,
      presence_score REAL,
      overall_score REAL NOT NULL,
      category TEXT NOT NULL,
      data_coverage REAL NOT NULL DEFAULT 100,
      speaking_teacher_pct REAL NOT NULL DEFAULT 60,
      speaking_student_pct REAL NOT NULL DEFAULT 40,
      active_participants INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ai_insights (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER REFERENCES sessions(id) ON DELETE SET NULL,
      classroom_id INTEGER REFERENCES classrooms(id) ON DELETE SET NULL,
      provider TEXT NOT NULL,
      summary TEXT NOT NULL,
      attendance_insights TEXT NOT NULL,
      engagement_insights TEXT NOT NULL,
      participation_observations TEXT NOT NULL,
      recommendations_json TEXT NOT NULL,
      attention_areas_json TEXT NOT NULL,
      next_steps_json TEXT NOT NULL,
      metrics_snapshot_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      classroom_id INTEGER NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      report_date TEXT NOT NULL,
      present_count INTEGER NOT NULL,
      absent_count INTEGER NOT NULL,
      total_students INTEGER NOT NULL,
      attendance_pct REAL NOT NULL,
      engagement_score REAL NOT NULL,
      audio_summary TEXT NOT NULL,
      visual_summary TEXT NOT NULL,
      observations TEXT NOT NULL,
      recommendations_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'info' CHECK(type IN ('info', 'success', 'warning')),
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      user_email TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS application_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS consent_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject_type TEXT NOT NULL CHECK(subject_type IN ('student', 'classroom')),
      subject_id INTEGER NOT NULL,
      subject_name TEXT NOT NULL,
      camera_consent INTEGER NOT NULL DEFAULT 1,
      audio_consent INTEGER NOT NULL DEFAULT 1,
      analytics_consent INTEGER NOT NULL DEFAULT 1,
      recorded_by TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

function isoDateDaysAgo(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

function seedDatabaseIfEmpty(db: DatabaseSync): void {
  const existingUsers = db.prepare('SELECT COUNT(*) AS count FROM users').get() as { count: number };
  if (existingUsers.count > 0) return;

  const insertUser = db.prepare(
    'INSERT INTO users (email, name, role, password_hash, avatar_url, department) VALUES (?, ?, ?, ?, ?, ?)',
  );
  const elenaId = Number(
    insertUser.run(
      'elena.vance@classpulse.edu',
      'Dr. Elena Vance',
      'Teacher',
      hashPassword('ClassPulse2026!'),
      '/src/assets/images/avatar_educator_elena_1797590964793.jpg',
      'Computer Science & AI Ethics',
    ).lastInsertRowid,
  );
  const adminId = Number(
    insertUser.run(
      'admin@classpulse.edu',
      'Marcus Sterling',
      'Administrator',
      hashPassword('AdminPulse2026!'),
      null,
      'Academic Technology Operations',
    ).lastInsertRowid,
  );

  const insertClass = db.prepare(
    'INSERT INTO classrooms (code, name, description, teacher_id, teacher_name, schedule, room, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  );
  const cs301Id = Number(
    insertClass.run(
      'CS-301',
      'Neural Networks & Data Ethics',
      'Seminar examining transformer architectures, algorithmic accountability, and privacy-preserving inference.',
      elenaId,
      'Dr. Elena Vance',
      'Mon / Wed / Fri · 09:00 AM',
      'Gates Hall 214',
      'Active',
    ).lastInsertRowid,
  );
  const cs204Id = Number(
    insertClass.run(
      'CS-204',
      'Algorithms & Graph Theory',
      'Core undergraduate lecture covering dynamic programming, network flows, and amortized complexity.',
      elenaId,
      'Dr. Elena Vance',
      'Tue / Thu · 11:00 AM',
      'Turing Auditorium 102',
      'Active',
    ).lastInsertRowid,
  );
  const data110Id = Number(
    insertClass.run(
      'DATA-110',
      'Applied Statistical Modeling',
      'Interactive lab exploring Bayesian inference, regression diagnostics, and reproducible notebooks.',
      elenaId,
      'Dr. Elena Vance',
      'Mon / Wed · 02:00 PM',
      'Science Commons 308',
      'Active',
    ).lastInsertRowid,
  );
  const hci402Id = Number(
    insertClass.run(
      'HCI-402',
      'Human-Centered Systems Studio',
      'Project studio focused on accessible interfaces, multimodal sensing ethics, and usability evaluation.',
      adminId,
      'Marcus Sterling',
      'Thu · 03:30 PM',
      'Design Studio B',
      'Scheduled',
    ).lastInsertRowid,
  );

  const studentSeeds: Array<[string, string, string, number, string | null]> = [
    ['STU-2026-001', 'Aarav Patel', 'aarav.patel@university.edu', cs301Id, '/src/assets/images/avatar_student_aarav_1797590964878.jpg'],
    ['STU-2026-002', 'Maya Lin', 'maya.lin@university.edu', cs301Id, '/src/assets/images/avatar_student_maya_1797590965072.jpg'],
    ['STU-2026-003', 'Liam O’Connor', 'liam.oconnor@university.edu', cs301Id, null],
    ['STU-2026-004', 'Sofia Alvarez', 'sofia.alvarez@university.edu', cs301Id, null],
    ['STU-2026-005', 'Noah Takahashi', 'noah.takahashi@university.edu', cs301Id, null],
    ['STU-2026-006', 'Zara Mensah', 'zara.mensah@university.edu', cs301Id, null],
    ['STU-2026-007', 'Ethan Brooks', 'ethan.brooks@university.edu', cs204Id, null],
    ['STU-2026-008', 'Priya Nair', 'priya.nair@university.edu', cs204Id, null],
    ['STU-2026-009', 'Lucas Meyer', 'lucas.meyer@university.edu', cs204Id, null],
    ['STU-2026-010', 'Hannah Kim', 'hannah.kim@university.edu', cs204Id, null],
    ['STU-2026-011', 'Caleb Washington', 'caleb.w@university.edu', cs204Id, null],
    ['STU-2026-012', 'Amara Okafor', 'amara.okafor@university.edu', data110Id, null],
    ['STU-2026-013', 'Daniel Cho', 'daniel.cho@university.edu', data110Id, null],
    ['STU-2026-014', 'Elena Petrova', 'elena.p@university.edu', data110Id, null],
    ['STU-2026-015', 'Mateo Silva', 'mateo.silva@university.edu', hci402Id, null],
    ['STU-2026-016', 'Chloe Bennett', 'chloe.bennett@university.edu', hci402Id, null],
  ];

  const insertStudent = db.prepare(
    'INSERT INTO students (student_code, name, email, classroom_id, avatar_url, enrollment_consent) VALUES (?, ?, ?, ?, ?, 1)',
  );
  const insertEnroll = db.prepare(
    'INSERT OR IGNORE INTO classroom_students (classroom_id, student_id) VALUES (?, ?)',
  );
  const insertConsent = db.prepare(
    'INSERT INTO consent_records (subject_type, subject_id, subject_name, camera_consent, audio_consent, analytics_consent, recorded_by) VALUES (?, ?, ?, 1, 1, 1, ?)',
  );

  const studentIdsByClass: Record<number, number[]> = {
    [cs301Id]: [],
    [cs204Id]: [],
    [data110Id]: [],
    [hci402Id]: [],
  };

  for (const [code, name, email, classId, avatar] of studentSeeds) {
    const sid = Number(insertStudent.run(code, name, email, classId, avatar).lastInsertRowid);
    insertEnroll.run(classId, sid);
    insertConsent.run('student', sid, name, 'Dr. Elena Vance');
    studentIdsByClass[classId].push(sid);
  }

  // Seed 6 completed sessions across the last 7 days + 2 upcoming sessions
  const sessionSeeds = [
    { classroom_id: cs301Id, title: 'Attention Mechanisms & Bias Audit', daysAgo: 6, start: '09:00', end: '10:15', duration: 75, status: 'Completed', mode: 'simulation', coverage: 100 },
    { classroom_id: cs204Id, title: 'Shortest Paths & Dijkstra Proofs', daysAgo: 5, start: '11:00', end: '12:15', duration: 75, status: 'Completed', mode: 'simulation', coverage: 96 },
    { classroom_id: data110Id, title: 'Prior Selection & Posterior Checks', daysAgo: 4, start: '14:00', end: '15:10', duration: 70, status: 'Completed', mode: 'simulation', coverage: 92 },
    { classroom_id: cs301Id, title: 'Federated Learning Seminar', daysAgo: 3, start: '09:00', end: '10:15', duration: 75, status: 'Completed', mode: 'webcam', coverage: 100 },
    { classroom_id: cs204Id, title: 'Dynamic Programming Workshop', daysAgo: 2, start: '11:00', end: '12:15', duration: 75, status: 'Completed', mode: 'simulation', coverage: 100 },
    { classroom_id: cs301Id, title: 'Model Interpretability Lab', daysAgo: 0, start: '09:00', end: '10:15', duration: 75, status: 'Completed', mode: 'webcam', coverage: 100 },
    { classroom_id: data110Id, title: 'Linear Mixed Models Review', daysAgo: -1, start: '14:00', end: null, duration: 0, status: 'Scheduled', mode: 'manual', coverage: 0 },
    { classroom_id: hci402Id, title: 'Multimodal Ethics Critique', daysAgo: -2, start: '15:30', end: null, duration: 0, status: 'Scheduled', mode: 'manual', coverage: 0 },
  ];

  const insertSession = db.prepare(
    'INSERT INTO sessions (classroom_id, title, session_date, start_time, end_time, duration_minutes, status, mode, data_coverage) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  );
  const insertAttendance = db.prepare(
    'INSERT INTO attendance_records (session_id, student_id, classroom_id, attendance_date, check_in_time, presence_duration_min, status, source, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  );
  const insertMetric = db.prepare(
    'INSERT INTO engagement_metrics (session_id, classroom_id, timestamp_minute, visual_score, audio_score, interaction_score, presence_score, overall_score, category, data_coverage, speaking_teacher_pct, speaking_student_pct, active_participants) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  );
  const insertReport = db.prepare(
    'INSERT INTO reports (session_id, classroom_id, title, report_date, present_count, absent_count, total_students, attendance_pct, engagement_score, audio_summary, visual_summary, observations, recommendations_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  );

  let latestSessionId = 0;

  sessionSeeds.forEach((s, idx) => {
    const sessionDate = isoDateDaysAgo(s.daysAgo);
    const sessionId = Number(
      insertSession.run(
        s.classroom_id,
        s.title,
        sessionDate,
        s.start,
        s.end,
        s.duration,
        s.status,
        s.mode,
        s.coverage,
      ).lastInsertRowid,
    );

    if (s.status !== 'Completed') return;
    latestSessionId = sessionId;

    const classStudents = studentIdsByClass[s.classroom_id] || [];
    let presentCount = 0;
    let absentCount = 0;

    classStudents.forEach((sid, sIdx) => {
      let status: 'Present' | 'Late' | 'Absent' | 'Excused' = 'Present';
      if ((idx + sIdx) % 7 === 0) status = 'Absent';
      else if ((idx + sIdx) % 5 === 0) status = 'Late';

      if (status === 'Absent') absentCount++;
      else presentCount++;

      const checkIn =
        status === 'Absent'
          ? null
          : status === 'Late'
            ? `${s.start.slice(0, 2)}:14`
            : `${s.start.slice(0, 2)}:02`;
      const dur =
        status === 'Absent' ? 0 : status === 'Late' ? Math.max(45, s.duration - 14) : s.duration - 2;

      insertAttendance.run(
        sessionId,
        sid,
        s.classroom_id,
        sessionDate,
        checkIn,
        dur,
        status,
        s.mode === 'webcam' ? 'vision' : 'simulation',
        status === 'Late' ? 'Checked in 14m after start' : '',
      );
    });

    // Insert 6 interval points (0, 15, 30, 45, 60, 75 min)
    const intervals = [0, 15, 30, 45, 60, 75];
    let sumOverall = 0;
    intervals.forEach((min, mIdx) => {
      const wave = Math.sin((mIdx + idx) * 0.85) * 9;
      const visual = Math.round(Math.min(96, Math.max(58, 79 + wave - (mIdx >= 4 ? 6 : 0))));
      const audio = Math.round(Math.min(95, Math.max(52, 74 + (mIdx === 2 || mIdx === 3 ? 11 : -4) + (idx % 2 === 0 ? 4 : -2))));
      const interaction = Math.round(Math.min(94, Math.max(54, 72 + (mIdx === 3 ? 12 : 0) - (mIdx === 5 ? 7 : 0))));
      const presence = Math.round(Math.min(100, (presentCount / Math.max(1, classStudents.length)) * 100));
      const overall = Number((visual * 0.35 + audio * 0.35 + interaction * 0.2 + presence * 0.1).toFixed(1));
      sumOverall += overall;

      const category =
        overall >= 75
          ? 'High Engagement'
          : overall >= 50
            ? 'Moderate Engagement'
            : 'Low Observable Participation';
      const studentSpeak = mIdx === 2 || mIdx === 3 ? 48 : 31;
      insertMetric.run(
        sessionId,
        s.classroom_id,
        min,
        visual,
        audio,
        interaction,
        presence,
        overall,
        category,
        s.coverage,
        100 - studentSpeak,
        studentSpeak,
        presentCount,
      );
    });

    const avgEngagement = Number((sumOverall / intervals.length).toFixed(1));
    const totalStudents = classStudents.length;
    const attendancePct = Number(((presentCount / Math.max(1, totalStudents)) * 100).toFixed(1));

    const recs = [
      'Introduce a 5-minute peer discussion checkpoint around minute 45 when visual and audio activity tapered.',
      'Continue alternating short concept lectures with guided group critiques to sustain student speaking balance.',
    ];

    insertReport.run(
      sessionId,
      s.classroom_id,
      `${s.title} — Session Report`,
      sessionDate,
      presentCount,
      absentCount,
      totalStudents,
      attendancePct,
      avgEngagement,
      `Student speaking activity averaged 37% of active intervals, peaking during the mid-session discussion block.`,
      `Visual orientation consistency remained strong in the first 40 minutes with ${presentCount}/${totalStudents} active participants tracked.`,
      `Observable participation peaked between minutes 30–45 (${avgEngagement}/100 overall) and dipped slightly in the final 15 minutes.`,
      JSON.stringify(recs),
    );
  });

  // Seed initial AI Insight traceable to latest session
  db.prepare(
    `INSERT INTO ai_insights (
      session_id, classroom_id, provider, summary, attendance_insights,
      engagement_insights, participation_observations, recommendations_json,
      attention_areas_json, next_steps_json, metrics_snapshot_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    latestSessionId,
    cs301Id,
    'local-rule-engine',
    'CS-301 Model Interpretability Lab recorded strong attendance and solid mid-session collaborative activity, with a mild late-session taper in the final 15 minutes.',
    'Attendance held steady above 83% across recent sessions, with 1 late check-in logged within the 15-minute grace window.',
    'Observable engagement averaged in the High Engagement band during collaborative lab segments, driven by balanced student audio turns.',
    'Audio participation rose markedly during structured discussion blocks (minutes 30–45) compared with opening lecture slides.',
    JSON.stringify([
      'Insert a quick peer check-in or poll at minute 45 to counter late-session participation taper.',
      'Maintain the mid-session 15-minute group problem-solving block where student speaking share reached 48%.',
      'Follow up asynchronously with any absent students via shared lab starter notes.',
    ]),
    JSON.stringify([
      'Final 15 minutes showed a ~7 point drop in combined visual and audio participation.',
      'One recurring late arrival pattern observed in morning 09:00 AM sessions.',
    ]),
    JSON.stringify([
      'Prepare a 3-question interactive wrap-up prompt for Wednesday CS-301.',
      'Review attendance threshold grace window (currently 15 minutes) with teaching assistants.',
    ]),
    JSON.stringify({ sessionCount: 6, avgAttendancePct: 86.7, avgEngagement: 76.4 }),
  );

  // Seed notifications
  const insertNotif = db.prepare(
    'INSERT INTO notifications (user_id, title, message, type, is_read) VALUES (?, ?, ?, ?, 0)',
  );
  insertNotif.run(elenaId, 'Session report ready', 'CS-301 Model Interpretability Lab summary and CSV export are ready.', 'success');
  insertNotif.run(elenaId, 'Participation pattern insight', 'Mid-session group work increased audio participation by 14 points in CS-301.', 'info');
  insertNotif.run(elenaId, 'Consent verification', 'All 16 enrolled students have active classroom privacy consent records.', 'info');

  // Seed audit logs
  const insertAudit = db.prepare(
    'INSERT INTO audit_logs (user_id, user_email, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?, ?)',
  );
  insertAudit.run(elenaId, 'elena.vance@classpulse.edu', 'INITIALIZE_WORKSPACE', 'system', '1', 'Workspace initialized with privacy-first local SQLite persistence.');
  insertAudit.run(elenaId, 'elena.vance@classpulse.edu', 'GENERATE_REPORT', 'session', String(latestSessionId), 'Generated session summary report without biometric data.');

  // Seed default application settings
  const defaultSettings: Record<string, unknown> = {
    attendanceThresholdPct: 75,
    lateGraceMinutes: 15,
    weights: {
      visual: 35,
      audio: 35,
      interaction: 20,
      presence: 10,
    },
    aiProvider: 'auto',
    cameraResolution: '720p',
    cameraFps: 15,
    microphoneNoiseGateDb: -42,
    retentionDays: 30,
    storeRawVideo: false,
    storeRawAudio: false,
    anonymizeExports: true,
    theme: 'dark',
  };

  const insertSetting = db.prepare(
    'INSERT OR REPLACE INTO application_settings (key, value_json) VALUES (?, ?)',
  );
  for (const [k, v] of Object.entries(defaultSettings)) {
    insertSetting.run(k, JSON.stringify(v));
  }
}

export function logAudit(
  db: DatabaseSync,
  userId: number | null,
  userEmail: string,
  action: string,
  entityType: string,
  entityId: string | null,
  details: string,
): void {
  db.prepare(
    'INSERT INTO audit_logs (user_id, user_email, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(userId, userEmail, action, entityType, entityId, details);
}

export function getSettingsMap(db: DatabaseSync): Record<string, unknown> {
  const rows = db.prepare('SELECT key, value_json FROM application_settings').all() as Array<{
    key: string;
    value_json: string;
  }>;
  const result: Record<string, unknown> = {};
  for (const row of rows) {
    try {
      result[row.key] = JSON.parse(row.value_json);
    } catch {
      result[row.key] = row.value_json;
    }
  }
  return result;
}
