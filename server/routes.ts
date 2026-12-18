import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { z } from 'zod';
import {
  createSessionToken,
  hashPassword,
  requireAuth,
  verifyPassword,
  type AuthenticatedRequest,
} from './auth.ts';
import { getDb, getSettingsMap, logAudit } from './db.ts';
import {
  answerGeminiChat,
  computeMultimodalScore,
  generateGeminiInsights,
  type AnalyticsSnapshot,
  type ScoringWeights,
} from './intelligence.ts';

function buildAnalyticsSnapshot(
  classroomId?: number | null,
  sessionId?: number | null,
): AnalyticsSnapshot {
  const db = getDb();

  let classroomName = 'All Classrooms';
  if (classroomId) {
    const cls = db
      .prepare('SELECT name, code FROM classrooms WHERE id = ?')
      .get(classroomId) as { name: string; code: string } | undefined;
    if (cls) classroomName = `${cls.code} · ${cls.name}`;
  }

  let sessionTitle: string | null = null;
  if (sessionId) {
    const sess = db.prepare('SELECT title FROM sessions WHERE id = ?').get(sessionId) as
      | { title: string }
      | undefined;
    if (sess) sessionTitle = sess.title;
  }

  const totalStudentsRow = classroomId
    ? (db
        .prepare('SELECT COUNT(*) AS c FROM students WHERE classroom_id = ?')
        .get(classroomId) as { c: number })
    : (db.prepare('SELECT COUNT(*) AS c FROM students').get() as { c: number });

  const totalSessionsRow = classroomId
    ? (db
        .prepare("SELECT COUNT(*) AS c FROM sessions WHERE classroom_id = ? AND status = 'Completed'")
        .get(classroomId) as { c: number })
    : (db
        .prepare("SELECT COUNT(*) AS c FROM sessions WHERE status = 'Completed'")
        .get() as { c: number });

  const attFilter = sessionId
    ? 'WHERE session_id = ?'
    : classroomId
      ? 'WHERE classroom_id = ?'
      : '';
  const attParam = sessionId ? [sessionId] : classroomId ? [classroomId] : [];

  const attStats = db
    .prepare(
      `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status IN ('Present', 'Late') THEN 1 ELSE 0 END) AS present
      FROM attendance_records ${attFilter}`,
    )
    .get(...attParam) as { total: number; present: number | null };

  const attendanceRatePct =
    attStats.total > 0
      ? Number((((attStats.present || 0) / attStats.total) * 100).toFixed(1))
      : 0;

  const metricFilter = sessionId
    ? 'WHERE session_id = ?'
    : classroomId
      ? 'WHERE classroom_id = ?'
      : '';
  const metricParam = sessionId ? [sessionId] : classroomId ? [classroomId] : [];

  const metricStats = db
    .prepare(
      `SELECT
        AVG(overall_score) AS avg_overall,
        AVG(visual_score) AS avg_visual,
        AVG(audio_score) AS avg_audio,
        AVG(interaction_score) AS avg_interaction,
        AVG(speaking_student_pct) AS avg_student_speak,
        AVG(CASE WHEN timestamp_minute <= 35 THEN overall_score END) AS first_half,
        AVG(CASE WHEN timestamp_minute > 35 THEN overall_score END) AS second_half
      FROM engagement_metrics ${metricFilter}`,
    )
    .get(...metricParam) as {
    avg_overall: number | null;
    avg_visual: number | null;
    avg_audio: number | null;
    avg_interaction: number | null;
    avg_student_speak: number | null;
    first_half: number | null;
    second_half: number | null;
  };

  const sessionRanking = db
    .prepare(
      `SELECT s.title, c.code AS classroom, ROUND(AVG(em.overall_score), 1) AS engagement
       FROM sessions s
       JOIN classrooms c ON c.id = s.classroom_id
       JOIN engagement_metrics em ON em.session_id = s.id
       ${classroomId ? 'WHERE s.classroom_id = ?' : ''}
       GROUP BY s.id
       ORDER BY engagement DESC`,
    )
    .all(...(classroomId ? [classroomId] : [])) as Array<{
    title: string;
    classroom: string;
    engagement: number;
  }>;

  const recentReports = db
    .prepare(
      `SELECT title, report_date AS date, attendance_pct AS attendancePct, engagement_score AS engagementScore
       FROM reports
       ${classroomId ? 'WHERE classroom_id = ?' : ''}
       ORDER BY report_date DESC, id DESC
       LIMIT 6`,
    )
    .all(...(classroomId ? [classroomId] : [])) as Array<{
    title: string;
    date: string;
    attendancePct: number;
    engagementScore: number;
  }>;

  return {
    classroomName,
    sessionTitle,
    totalStudents: totalStudentsRow.c,
    totalSessions: totalSessionsRow.c,
    attendanceRatePct,
    avgEngagementScore: metricStats.avg_overall ? Number(metricStats.avg_overall.toFixed(1)) : 0,
    avgVisualScore: metricStats.avg_visual ? Number(metricStats.avg_visual.toFixed(1)) : null,
    avgAudioScore: metricStats.avg_audio ? Number(metricStats.avg_audio.toFixed(1)) : null,
    avgInteractionScore: metricStats.avg_interaction
      ? Number(metricStats.avg_interaction.toFixed(1))
      : null,
    firstHalfEngagement: metricStats.first_half ? Number(metricStats.first_half.toFixed(1)) : null,
    secondHalfEngagement: metricStats.second_half
      ? Number(metricStats.second_half.toFixed(1))
      : null,
    avgStudentSpeakingPct: metricStats.avg_student_speak
      ? Number(metricStats.avg_student_speak.toFixed(1))
      : null,
    topSession: sessionRanking[0] ?? null,
    lowestSession: sessionRanking.length > 0 ? sessionRanking[sessionRanking.length - 1] : null,
    recentReports,
  };
}

function escapeCsv(val: unknown): string {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function registerApiRoutes(app: Express): void {
  const db = getDb();

  // Healthcheck
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', database: 'sqlite', offlineCapable: true });
  });

  // =========================================================================
  // AUTHENTICATION
  // =========================================================================
  const registerSchema = z.object({
    name: z.string().min(2).max(80),
    email: z.string().email(),
    password: z.string().min(8).max(128),
    role: z.enum(['Teacher', 'Administrator']).default('Teacher'),
    department: z.string().max(80).optional(),
  });

  app.post('/api/auth/register', (req: Request, res: Response) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration input' });
      return;
    }
    const { name, email, password, role, department } = parsed.data;
    const normalizedEmail = email.trim().toLowerCase();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists' });
      return;
    }

    const pwHash = hashPassword(password);
    const result = db
      .prepare(
        'INSERT INTO users (email, name, role, password_hash, department) VALUES (?, ?, ?, ?, ?)',
      )
      .run(normalizedEmail, name.trim(), role, pwHash, department?.trim() || 'Academic Faculty');

    const user = {
      id: Number(result.lastInsertRowid),
      email: normalizedEmail,
      name: name.trim(),
      role,
      avatar_url: null,
    };
    const token = createSessionToken(user);
    logAudit(db, user.id, user.email, 'REGISTER_ACCOUNT', 'user', String(user.id), `Registered ${role} account.`);
    res.status(201).json({ token, user });
  });

  const loginSchema = z.object({
    email: z.string().email(),
    password: z.string().min(1),
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid email and password are required' });
      return;
    }
    const normalizedEmail = parsed.data.email.trim().toLowerCase();
    const row = db
      .prepare('SELECT id, email, name, role, password_hash, avatar_url, department FROM users WHERE email = ?')
      .get(normalizedEmail) as
      | {
          id: number;
          email: string;
          name: string;
          role: 'Administrator' | 'Teacher';
          password_hash: string;
          avatar_url: string | null;
          department: string | null;
        }
      | undefined;

    if (!row || !verifyPassword(parsed.data.password, row.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const user = {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      avatar_url: row.avatar_url,
    };
    const token = createSessionToken(user);
    logAudit(db, user.id, user.email, 'LOGIN', 'session', null, `Signed in as ${user.role}.`);
    res.json({ token, user: { ...user, department: row.department } });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const row = db
      .prepare('SELECT id, email, name, role, avatar_url, department, created_at FROM users WHERE id = ?')
      .get(req.user!.id);
    if (!row) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json({ user: row });
  });

  app.post('/api/auth/forgot-password', (req: Request, res: Response) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Please enter a valid email address' });
      return;
    }
    const existing = db.prepare('SELECT id, email FROM users WHERE email = ?').get(email) as
      | { id: number; email: string }
      | undefined;
    if (!existing) {
      // Return generic confirmation while avoiding account enumeration
      res.json({
        message: 'If an account matches that email, a local password reset token has been generated.',
      });
      return;
    }
    const token = crypto.randomBytes(16).toString('hex');
    const expiresAt = Date.now() + 1000 * 60 * 30;
    db.prepare('INSERT INTO password_resets (email, token, expires_at) VALUES (?, ?, ?)').run(
      email,
      token,
      expiresAt,
    );
    logAudit(db, existing.id, email, 'REQUEST_PASSWORD_RESET', 'user', String(existing.id), 'Generated local reset token.');
    res.json({
      message: 'Local reset token generated for preview testing.',
      resetToken: token,
    });
  });

  app.post('/api/auth/reset-password', (req: Request, res: Response) => {
    const schema = z.object({
      token: z.string().min(6),
      newPassword: z.string().min(8).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reset request' });
      return;
    }
    const row = db
      .prepare('SELECT id, email, expires_at, used FROM password_resets WHERE token = ?')
      .get(parsed.data.token.trim()) as
      | { id: number; email: string; expires_at: number; used: number }
      | undefined;

    if (!row || row.used === 1 || row.expires_at < Date.now()) {
      res.status(400).json({ error: 'Reset token is invalid or expired' });
      return;
    }
    const pwHash = hashPassword(parsed.data.newPassword);
    db.prepare('UPDATE users SET password_hash = ? WHERE email = ?').run(pwHash, row.email);
    db.prepare('UPDATE password_resets SET used = 1 WHERE id = ?').run(row.id);
    logAudit(db, null, row.email, 'RESET_PASSWORD', 'user', null, 'Password updated via reset token.');
    res.json({ message: 'Password has been reset successfully. You may now sign in.' });
  });

  // =========================================================================
  // STUDENTS
  // =========================================================================
  app.get('/api/students', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const search = String(req.query.search || '').trim().toLowerCase();
    const classroomId = req.query.classroomId ? Number(req.query.classroomId) : null;

    let sql = `
      SELECT s.*, c.code AS classroom_code, c.name AS classroom_name,
        (SELECT COUNT(*) FROM attendance_records ar WHERE ar.student_id = s.id) AS total_records,
        (SELECT COUNT(*) FROM attendance_records ar WHERE ar.student_id = s.id AND ar.status IN ('Present', 'Late')) AS attended_records
      FROM students s
      LEFT JOIN classrooms c ON c.id = s.classroom_id
      WHERE 1=1
    `;
    const params: Array<string | number> = [];
    if (classroomId) {
      sql += ' AND s.classroom_id = ?';
      params.push(classroomId);
    }
    if (search) {
      sql += ' AND (LOWER(s.name) LIKE ? OR LOWER(s.student_code) LIKE ? OR LOWER(s.email) LIKE ?)';
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    sql += ' ORDER BY s.student_code ASC';
    const rows = db.prepare(sql).all(...params);
    res.json({ students: rows });
  });

  app.get('/api/students/:id/history', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const studentId = Number(req.params.id);
    const student = db
      .prepare(
        `SELECT s.*, c.code AS classroom_code, c.name AS classroom_name
         FROM students s LEFT JOIN classrooms c ON c.id = s.classroom_id WHERE s.id = ?`,
      )
      .get(studentId);
    if (!student) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }
    const history = db
      .prepare(
        `SELECT ar.*, sess.title AS session_title, c.code AS classroom_code
         FROM attendance_records ar
         LEFT JOIN sessions sess ON sess.id = ar.session_id
         LEFT JOIN classrooms c ON c.id = ar.classroom_id
         WHERE ar.student_id = ?
         ORDER BY ar.attendance_date DESC, ar.id DESC`,
      )
      .all(studentId);
    res.json({ student, history });
  });

  const studentSchema = z.object({
    student_code: z.string().min(2).max(40),
    name: z.string().min(2).max(100),
    email: z.string().email(),
    classroom_id: z.number().int().positive().nullable().optional(),
    avatar_url: z.string().max(400000).nullable().optional(),
    enrollment_consent: z.boolean().optional(),
  });

  app.post('/api/students', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const parsed = studentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid student payload' });
      return;
    }
    const d = parsed.data;
    const dup = db.prepare('SELECT id FROM students WHERE student_code = ?').get(d.student_code.trim());
    if (dup) {
      res.status(409).json({ error: 'Student ID already exists' });
      return;
    }
    const consent = d.enrollment_consent === false ? 0 : 1;
    const result = db
      .prepare(
        'INSERT INTO students (student_code, name, email, classroom_id, avatar_url, enrollment_consent) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(
        d.student_code.trim(),
        d.name.trim(),
        d.email.trim().toLowerCase(),
        d.classroom_id ?? null,
        d.avatar_url ?? null,
        consent,
      );
    const sid = Number(result.lastInsertRowid);
    if (d.classroom_id) {
      db.prepare('INSERT OR IGNORE INTO classroom_students (classroom_id, student_id) VALUES (?, ?)').run(
        d.classroom_id,
        sid,
      );
    }
    db.prepare(
      'INSERT INTO consent_records (subject_type, subject_id, subject_name, camera_consent, audio_consent, analytics_consent, recorded_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).run('student', sid, d.name.trim(), consent, consent, consent, req.user!.name);

    logAudit(db, req.user!.id, req.user!.email, 'CREATE_STUDENT', 'student', String(sid), `Enrolled student ${d.name} (${d.student_code}).`);
    const created = db.prepare('SELECT * FROM students WHERE id = ?').get(sid);
    res.status(201).json({ student: created });
  });

  app.put('/api/students/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT id FROM students WHERE id = ?').get(id);
    if (!existing) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }
    const parsed = studentSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid student update' });
      return;
    }
    const d = parsed.data;
    const current = db.prepare('SELECT * FROM students WHERE id = ?').get(id) as Record<string, unknown>;
    const nextCode = d.student_code?.trim() ?? String(current.student_code);
    const nextName = d.name?.trim() ?? String(current.name);
    const nextEmail = d.email?.trim().toLowerCase() ?? String(current.email);
    const nextClass = d.classroom_id !== undefined ? d.classroom_id : (current.classroom_id as number | null);
    const nextAvatar = d.avatar_url !== undefined ? d.avatar_url : (current.avatar_url as string | null);
    const nextConsent = d.enrollment_consent !== undefined ? (d.enrollment_consent ? 1 : 0) : Number(current.enrollment_consent);

    db.prepare(
      'UPDATE students SET student_code = ?, name = ?, email = ?, classroom_id = ?, avatar_url = ?, enrollment_consent = ? WHERE id = ?',
    ).run(nextCode, nextName, nextEmail, nextClass, nextAvatar, nextConsent, id);

    if (nextClass) {
      db.prepare('INSERT OR IGNORE INTO classroom_students (classroom_id, student_id) VALUES (?, ?)').run(
        nextClass,
        id,
      );
    }
    logAudit(db, req.user!.id, req.user!.email, 'UPDATE_STUDENT', 'student', String(id), `Updated student ${nextName}.`);
    const updated = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
    res.json({ student: updated });
  });

  app.delete('/api/students/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT id, name FROM students WHERE id = ?').get(id) as
      | { id: number; name: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }
    db.prepare('DELETE FROM students WHERE id = ?').run(id);
    logAudit(db, req.user!.id, req.user!.email, 'DELETE_STUDENT', 'student', String(id), `Removed student ${existing.name}.`);
    res.json({ deleted: true });
  });

  // =========================================================================
  // CLASSROOMS
  // =========================================================================
  app.get('/api/classrooms', requireAuth, (_req: AuthenticatedRequest, res: Response) => {
    const rows = db
      .prepare(
        `SELECT c.*,
          (SELECT COUNT(*) FROM students s WHERE s.classroom_id = c.id) AS student_count,
          (SELECT COUNT(*) FROM sessions sess WHERE sess.classroom_id = c.id AND sess.status = 'Completed') AS session_count,
          (SELECT ROUND(
            100.0 * SUM(CASE WHEN ar.status IN ('Present', 'Late') THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0), 1
          ) FROM attendance_records ar WHERE ar.classroom_id = c.id) AS attendance_rate,
          (SELECT ROUND(AVG(em.overall_score), 1) FROM engagement_metrics em WHERE em.classroom_id = c.id) AS avg_engagement
         FROM classrooms c
         ORDER BY c.code ASC`,
      )
      .all();
    res.json({ classrooms: rows });
  });

  const classroomSchema = z.object({
    code: z.string().min(2).max(24),
    name: z.string().min(2).max(120),
    description: z.string().min(4).max(500),
    teacher_name: z.string().min(2).max(80),
    schedule: z.string().min(2).max(80),
    room: z.string().max(60).optional(),
    status: z.enum(['Active', 'Scheduled', 'Archived']).optional(),
  });

  app.post('/api/classrooms', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const parsed = classroomSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid classroom payload' });
      return;
    }
    const d = parsed.data;
    const dup = db.prepare('SELECT id FROM classrooms WHERE code = ?').get(d.code.trim().toUpperCase());
    if (dup) {
      res.status(409).json({ error: 'Classroom code already exists' });
      return;
    }
    const result = db
      .prepare(
        'INSERT INTO classrooms (code, name, description, teacher_id, teacher_name, schedule, room, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .run(
        d.code.trim().toUpperCase(),
        d.name.trim(),
        d.description.trim(),
        req.user!.id,
        d.teacher_name.trim(),
        d.schedule.trim(),
        d.room?.trim() || 'Room 101',
        d.status || 'Active',
      );
    const cid = Number(result.lastInsertRowid);
    logAudit(db, req.user!.id, req.user!.email, 'CREATE_CLASSROOM', 'classroom', String(cid), `Created classroom ${d.code}.`);
    const created = db.prepare('SELECT * FROM classrooms WHERE id = ?').get(cid);
    res.status(201).json({ classroom: created });
  });

  app.put('/api/classrooms/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const id = Number(req.params.id);
    const current = db.prepare('SELECT * FROM classrooms WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!current) {
      res.status(404).json({ error: 'Classroom not found' });
      return;
    }
    const parsed = classroomSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid classroom update' });
      return;
    }
    const d = parsed.data;
    db.prepare(
      'UPDATE classrooms SET code = ?, name = ?, description = ?, teacher_name = ?, schedule = ?, room = ?, status = ? WHERE id = ?',
    ).run(
      d.code ? d.code.trim().toUpperCase() : String(current.code),
      d.name ? d.name.trim() : String(current.name),
      d.description ? d.description.trim() : String(current.description),
      d.teacher_name ? d.teacher_name.trim() : String(current.teacher_name),
      d.schedule ? d.schedule.trim() : String(current.schedule),
      d.room ? d.room.trim() : String(current.room),
      d.status ?? String(current.status),
      id,
    );
    logAudit(db, req.user!.id, req.user!.email, 'UPDATE_CLASSROOM', 'classroom', String(id), `Updated classroom ${id}.`);
    const updated = db.prepare('SELECT * FROM classrooms WHERE id = ?').get(id);
    res.json({ classroom: updated });
  });

  app.delete('/api/classrooms/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT id, code FROM classrooms WHERE id = ?').get(id) as
      | { id: number; code: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Classroom not found' });
      return;
    }
    db.prepare('DELETE FROM classrooms WHERE id = ?').run(id);
    logAudit(db, req.user!.id, req.user!.email, 'DELETE_CLASSROOM', 'classroom', String(id), `Deleted classroom ${existing.code}.`);
    res.json({ deleted: true });
  });

  // =========================================================================
  // ATTENDANCE
  // =========================================================================
  app.get('/api/attendance', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const date = String(req.query.date || '').trim();
    const classroomId = req.query.classroomId ? Number(req.query.classroomId) : null;
    const status = String(req.query.status || '').trim();
    const search = String(req.query.search || '').trim().toLowerCase();

    let sql = `
      SELECT ar.*, s.student_code, s.name AS student_name, s.avatar_url AS student_avatar,
             c.code AS classroom_code, c.name AS classroom_name, sess.title AS session_title
      FROM attendance_records ar
      JOIN students s ON s.id = ar.student_id
      JOIN classrooms c ON c.id = ar.classroom_id
      LEFT JOIN sessions sess ON sess.id = ar.session_id
      WHERE 1=1
    `;
    const params: Array<string | number> = [];
    if (date) {
      sql += ' AND ar.attendance_date = ?';
      params.push(date);
    }
    if (classroomId) {
      sql += ' AND ar.classroom_id = ?';
      params.push(classroomId);
    }
    if (status && status !== 'All') {
      sql += ' AND ar.status = ?';
      params.push(status);
    }
    if (search) {
      sql += ' AND (LOWER(s.name) LIKE ? OR LOWER(s.student_code) LIKE ?)';
      params.push(`%${search}%`, `%${search}%`);
    }
    sql += ' ORDER BY ar.attendance_date DESC, ar.id DESC';

    const records = db.prepare(sql).all(...params);
    res.json({ records });
  });

  app.post('/api/attendance', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const schema = z.object({
      student_id: z.number().int().positive(),
      classroom_id: z.number().int().positive(),
      session_id: z.number().int().positive().nullable().optional(),
      attendance_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      check_in_time: z.string().max(20).nullable().optional(),
      presence_duration_min: z.number().int().min(0).max(600).default(60),
      status: z.enum(['Present', 'Absent', 'Late', 'Excused']),
      source: z.enum(['vision', 'manual', 'simulation']).default('manual'),
      notes: z.string().max(300).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid attendance record' });
      return;
    }
    const d = parsed.data;
    const result = db
      .prepare(
        `INSERT INTO attendance_records
         (session_id, student_id, classroom_id, attendance_date, check_in_time, presence_duration_min, status, source, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        d.session_id ?? null,
        d.student_id,
        d.classroom_id,
        d.attendance_date,
        d.check_in_time ?? (d.status === 'Absent' ? null : new Date().toTimeString().slice(0, 5)),
        d.presence_duration_min,
        d.status,
        d.source,
        d.notes ?? '',
      );
    const id = Number(result.lastInsertRowid);
    logAudit(
      db,
      req.user!.id,
      req.user!.email,
      'RECORD_ATTENDANCE',
      'attendance',
      String(id),
      `Recorded ${d.status} via ${d.source} for student #${d.student_id}.`,
    );
    const created = db.prepare('SELECT * FROM attendance_records WHERE id = ?').get(id);
    res.status(201).json({ record: created });
  });

  app.put('/api/attendance/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const id = Number(req.params.id);
    const current = db.prepare('SELECT * FROM attendance_records WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!current) {
      res.status(404).json({ error: 'Attendance record not found' });
      return;
    }
    const schema = z.object({
      status: z.enum(['Present', 'Absent', 'Late', 'Excused']),
      presence_duration_min: z.number().int().min(0).max(600).optional(),
      notes: z.string().max(300).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update' });
      return;
    }
    const d = parsed.data;
    db.prepare(
      "UPDATE attendance_records SET status = ?, presence_duration_min = ?, notes = ?, updated_at = datetime('now') WHERE id = ?",
    ).run(
      d.status,
      d.presence_duration_min ?? Number(current.presence_duration_min),
      d.notes ?? String(current.notes || ''),
      id,
    );
    logAudit(
      db,
      req.user!.id,
      req.user!.email,
      'CORRECT_ATTENDANCE',
      'attendance',
      String(id),
      `Changed status from ${current.status} to ${d.status}. Reason: ${d.notes || 'Manual instructor review'}`,
    );
    const updated = db.prepare('SELECT * FROM attendance_records WHERE id = ?').get(id);
    res.json({ record: updated });
  });

  app.get('/api/attendance/summary', requireAuth, (_req: AuthenticatedRequest, res: Response) => {
    const summary = db
      .prepare(
        `SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) AS present,
          SUM(CASE WHEN status = 'Late' THEN 1 ELSE 0 END) AS late,
          SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) AS absent,
          SUM(CASE WHEN status = 'Excused' THEN 1 ELSE 0 END) AS excused
         FROM attendance_records`,
      )
      .get();
    res.json({ summary });
  });

  app.get('/api/attendance/export', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const classroomId = req.query.classroomId ? Number(req.query.classroomId) : null;
    const date = String(req.query.date || '').trim();
    let sql = `
      SELECT s.student_code, s.name AS student_name, c.code AS classroom_code,
             ar.attendance_date, ar.check_in_time, ar.presence_duration_min, ar.status, ar.source, ar.notes
      FROM attendance_records ar
      JOIN students s ON s.id = ar.student_id
      JOIN classrooms c ON c.id = ar.classroom_id
      WHERE 1=1
    `;
    const params: Array<string | number> = [];
    if (classroomId) {
      sql += ' AND ar.classroom_id = ?';
      params.push(classroomId);
    }
    if (date) {
      sql += ' AND ar.attendance_date = ?';
      params.push(date);
    }
    sql += ' ORDER BY ar.attendance_date DESC, s.student_code ASC';
    const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;

    const header = [
      'Student ID',
      'Student Name',
      'Classroom',
      'Date',
      'Check-in Time',
      'Presence Duration (min)',
      'Status',
      'Source',
      'Notes',
    ].join(',');
    const lines = rows.map((r) =>
      [
        escapeCsv(r.student_code),
        escapeCsv(r.student_name),
        escapeCsv(r.classroom_code),
        escapeCsv(r.attendance_date),
        escapeCsv(r.check_in_time || '--'),
        escapeCsv(r.presence_duration_min),
        escapeCsv(r.status),
        escapeCsv(r.source),
        escapeCsv(r.notes || ''),
      ].join(','),
    );
    logAudit(db, req.user!.id, req.user!.email, 'EXPORT_ATTENDANCE_CSV', 'attendance', null, `Exported ${rows.length} attendance rows (no biometric data).`);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="classpulse-attendance.csv"');
    res.send([header, ...lines].join('\n'));
  });

  // =========================================================================
  // SESSIONS & LIVE MONITORING
  // =========================================================================
  app.get('/api/sessions', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const classroomId = req.query.classroomId ? Number(req.query.classroomId) : null;
    const sql = `
      SELECT s.*, c.code AS classroom_code, c.name AS classroom_name,
        (SELECT ROUND(AVG(em.overall_score), 1) FROM engagement_metrics em WHERE em.session_id = s.id) AS avg_engagement,
        (SELECT COUNT(*) FROM attendance_records ar WHERE ar.session_id = s.id AND ar.status IN ('Present', 'Late')) AS present_count,
        (SELECT COUNT(*) FROM students st WHERE st.classroom_id = s.classroom_id) AS enrolled_count
      FROM sessions s
      JOIN classrooms c ON c.id = s.classroom_id
      ${classroomId ? 'WHERE s.classroom_id = ?' : ''}
      ORDER BY s.session_date DESC, s.id DESC
    `;
    const sessions = db.prepare(sql).all(...(classroomId ? [classroomId] : []));
    res.json({ sessions });
  });

  app.post('/api/sessions', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const schema = z.object({
      classroom_id: z.number().int().positive(),
      title: z.string().min(2).max(140),
      mode: z.enum(['webcam', 'simulation', 'manual']).default('simulation'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid session payload' });
      return;
    }
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10);
    const timeStr = now.toTimeString().slice(0, 5);
    const result = db
      .prepare(
        "INSERT INTO sessions (classroom_id, title, session_date, start_time, status, mode, data_coverage) VALUES (?, ?, ?, ?, 'Scheduled', ?, 0)",
      )
      .run(parsed.data.classroom_id, parsed.data.title.trim(), dateStr, timeStr, parsed.data.mode);
    const session = db.prepare('SELECT * FROM sessions WHERE id = ?').get(Number(result.lastInsertRowid));
    res.status(201).json({ session });
  });

  app.post('/api/sessions/:id/start', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const id = Number(req.params.id);
    const sess = db.prepare('SELECT * FROM sessions WHERE id = ?').get(id) as
      | { id: number; classroom_id: number; title: string; session_date: string }
      | undefined;
    if (!sess) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }
    const mode = ['webcam', 'simulation', 'manual'].includes(String(req.body?.mode))
      ? String(req.body.mode)
      : 'simulation';
    const startTime = new Date().toTimeString().slice(0, 5);
    db.prepare("UPDATE sessions SET status = 'Live', mode = ?, start_time = ? WHERE id = ?").run(
      mode,
      startTime,
      id,
    );

    // Ensure initial attendance roster exists for this session if empty
    const existingCount = db
      .prepare('SELECT COUNT(*) AS c FROM attendance_records WHERE session_id = ?')
      .get(id) as { c: number };
    if (existingCount.c === 0) {
      const enrolled = db
        .prepare('SELECT id FROM students WHERE classroom_id = ?')
        .all(sess.classroom_id) as Array<{ id: number }>;
      const ins = db.prepare(
        'INSERT INTO attendance_records (session_id, student_id, classroom_id, attendance_date, check_in_time, presence_duration_min, status, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      );
      enrolled.forEach((st, idx) => {
        const status = mode === 'manual' ? 'Absent' : idx === enrolled.length - 1 && enrolled.length > 2 ? 'Late' : 'Present';
        ins.run(
          id,
          st.id,
          sess.classroom_id,
          sess.session_date,
          status === 'Absent' ? null : startTime,
          status === 'Absent' ? 0 : 1,
          status,
          mode === 'webcam' ? 'vision' : mode,
        );
      });
    }

    logAudit(db, req.user!.id, req.user!.email, 'START_SESSION', 'session', String(id), `Started session "${sess.title}" in ${mode} mode.`);
    const updated = db.prepare('SELECT * FROM sessions WHERE id = ?').get(id);
    res.json({ session: updated });
  });

  app.post('/api/sessions/:id/pause', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const id = Number(req.params.id);
    db.prepare("UPDATE sessions SET status = 'Paused' WHERE id = ?").run(id);
    const updated = db.prepare('SELECT * FROM sessions WHERE id = ?').get(id);
    res.json({ session: updated });
  });

  app.post('/api/sessions/:id/metric', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const id = Number(req.params.id);
    const sess = db.prepare('SELECT id, classroom_id FROM sessions WHERE id = ?').get(id) as
      | { id: number; classroom_id: number }
      | undefined;
    if (!sess) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }
    const settings = getSettingsMap(db);
    const weights = (settings.weights as ScoringWeights) || {
      visual: 35,
      audio: 35,
      interaction: 20,
      presence: 10,
    };

    const visualScore = typeof req.body?.visualScore === 'number' ? req.body.visualScore : null;
    const audioScore = typeof req.body?.audioScore === 'number' ? req.body.audioScore : null;
    const interactionScore =
      typeof req.body?.interactionScore === 'number' ? req.body.interactionScore : null;
    const presenceScore =
      typeof req.body?.presenceScore === 'number' ? req.body.presenceScore : null;
    const minute = Number(req.body?.minute || 0);
    const studentSpeak = Number(req.body?.speakingStudentPct ?? 36);
    const activeParticipants = Number(req.body?.activeParticipants ?? 0);

    const computed = computeMultimodalScore(
      { visualScore, audioScore, interactionScore, presenceScore },
      weights,
    );

    db.prepare(
      `INSERT INTO engagement_metrics
       (session_id, classroom_id, timestamp_minute, visual_score, audio_score, interaction_score, presence_score, overall_score, category, data_coverage, speaking_teacher_pct, speaking_student_pct, active_participants)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      sess.classroom_id,
      minute,
      visualScore,
      audioScore,
      interactionScore,
      presenceScore,
      computed.overallScore,
      computed.category,
      computed.dataCoverage,
      100 - studentSpeak,
      studentSpeak,
      activeParticipants,
    );

    db.prepare('UPDATE sessions SET data_coverage = ? WHERE id = ?').run(computed.dataCoverage, id);
    res.status(201).json({ metric: computed });
  });

  app.post('/api/sessions/:id/end', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const id = Number(req.params.id);
    const sess = db.prepare('SELECT * FROM sessions WHERE id = ?').get(id) as
      | { id: number; classroom_id: number; title: string; session_date: string; mode: string }
      | undefined;
    if (!sess) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }

    const duration = Math.max(1, Number(req.body?.durationMinutes || 45));
    const endTime = new Date().toTimeString().slice(0, 5);
    db.prepare(
      "UPDATE sessions SET status = 'Completed', end_time = ?, duration_minutes = ? WHERE id = ?",
    ).run(endTime, duration, id);

    // Compute session report from real SQLite data
    const att = db
      .prepare(
        `SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN status IN ('Present', 'Late') THEN 1 ELSE 0 END) AS present,
          SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) AS absent
         FROM attendance_records WHERE session_id = ?`,
      )
      .get(id) as { total: number; present: number | null; absent: number | null };

    const metrics = db
      .prepare(
        `SELECT AVG(overall_score) AS overall, AVG(visual_score) AS visual, AVG(audio_score) AS audio, AVG(speaking_student_pct) AS student_speak
         FROM engagement_metrics WHERE session_id = ?`,
      )
      .get(id) as {
      overall: number | null;
      visual: number | null;
      audio: number | null;
      student_speak: number | null;
    };

    const presentCount = att.present || 0;
    const absentCount = att.absent || 0;
    const totalStudents = att.total || presentCount + absentCount;
    const attendancePct =
      totalStudents > 0 ? Number(((presentCount / totalStudents) * 100).toFixed(1)) : 0;
    const engScore = metrics.overall ? Number(metrics.overall.toFixed(1)) : 0;

    const snapshot = buildAnalyticsSnapshot(sess.classroom_id, id);
    const settings = getSettingsMap(db);
    const aiMode = String(settings.aiProvider || 'auto');
    const insight = await generateGeminiInsights(snapshot, aiMode);

    db.prepare(
      `INSERT INTO reports
       (session_id, classroom_id, title, report_date, present_count, absent_count, total_students, attendance_pct, engagement_score, audio_summary, visual_summary, observations, recommendations_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      sess.classroom_id,
      `${sess.title} — Session Report`,
      sess.session_date,
      presentCount,
      absentCount,
      totalStudents,
      attendancePct,
      engScore,
      `Audio participation averaged ${metrics.audio ? metrics.audio.toFixed(1) : 'N/A'}/100 with ~${metrics.student_speak ? metrics.student_speak.toFixed(0) : 0}% student speaking share.`,
      `Visual participation averaged ${metrics.visual ? metrics.visual.toFixed(1) : 'N/A'}/100 across ${presentCount} active participants.`,
      insight.participationObservations,
      JSON.stringify(insight.recommendations),
    );

    db.prepare(
      `INSERT INTO ai_insights
       (session_id, classroom_id, provider, summary, attendance_insights, engagement_insights, participation_observations, recommendations_json, attention_areas_json, next_steps_json, metrics_snapshot_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      sess.classroom_id,
      insight.provider,
      insight.summary,
      insight.attendanceInsights,
      insight.engagementInsights,
      insight.participationObservations,
      JSON.stringify(insight.recommendations),
      JSON.stringify(insight.attentionAreas),
      JSON.stringify(insight.nextSteps),
      JSON.stringify(snapshot),
    );

    db.prepare(
      'INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)',
    ).run(
      req.user!.id,
      'Session completed & report saved',
      `${sess.title} ended (${duration}m). Report and teaching insights are ready.`,
      'success',
    );

    logAudit(db, req.user!.id, req.user!.email, 'END_SESSION', 'session', String(id), `Completed session "${sess.title}" (${duration}m).`);
    const updated = db.prepare('SELECT * FROM sessions WHERE id = ?').get(id);
    res.json({ session: updated });
  });

  // =========================================================================
  // ANALYTICS
  // =========================================================================
  app.get('/api/analytics/overview', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const totalStudents = (db.prepare('SELECT COUNT(*) AS c FROM students').get() as { c: number }).c;
    const totalSessions = (
      db.prepare("SELECT COUNT(*) AS c FROM sessions WHERE status = 'Completed'").get() as { c: number }
    ).c;

    const latestCompleted = db
      .prepare(
        "SELECT id, session_date FROM sessions WHERE status = 'Completed' ORDER BY session_date DESC, id DESC LIMIT 1",
      )
      .get() as { id: number; session_date: string } | undefined;

    const presentTodayRow = latestCompleted
      ? (db
          .prepare(
            "SELECT COUNT(*) AS c FROM attendance_records WHERE session_id = ? AND status IN ('Present', 'Late')",
          )
          .get(latestCompleted.id) as { c: number })
      : { c: 0 };

    const attTotals = db
      .prepare(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN status IN ('Present', 'Late') THEN 1 ELSE 0 END) AS present
         FROM attendance_records`,
      )
      .get() as { total: number; present: number | null };

    const attendanceRate =
      attTotals.total > 0
        ? Number((((attTotals.present || 0) / attTotals.total) * 100).toFixed(1))
        : 0;

    const avgEngRow = db
      .prepare('SELECT AVG(overall_score) AS avg_score FROM engagement_metrics')
      .get() as { avg_score: number | null };
    const averageEngagement = avgEngRow.avg_score ? Number(avgEngRow.avg_score.toFixed(1)) : 0;

    const weeklyAttendance = db
      .prepare(
        `SELECT ar.attendance_date AS date,
          ROUND(100.0 * SUM(CASE WHEN ar.status IN ('Present', 'Late') THEN 1 ELSE 0 END) / COUNT(*), 1) AS rate,
          SUM(CASE WHEN ar.status IN ('Present', 'Late') THEN 1 ELSE 0 END) AS present,
          SUM(CASE WHEN ar.status = 'Absent' THEN 1 ELSE 0 END) AS absent
         FROM attendance_records ar
         GROUP BY ar.attendance_date
         ORDER BY ar.attendance_date ASC
         LIMIT 10`,
      )
      .all();

    const engagementOverTime = db
      .prepare(
        `SELECT s.session_date AS date, s.title, c.code AS classroom,
          ROUND(AVG(em.overall_score), 1) AS overall,
          ROUND(AVG(em.visual_score), 1) AS visual,
          ROUND(AVG(em.audio_score), 1) AS audio
         FROM engagement_metrics em
         JOIN sessions s ON s.id = em.session_id
         JOIN classrooms c ON c.id = em.classroom_id
         GROUP BY s.id
         ORDER BY s.session_date ASC, s.id ASC`,
      )
      .all();

    const participationDist = db
      .prepare(
        `SELECT category AS name, COUNT(*) AS value
         FROM engagement_metrics
         GROUP BY category`,
      )
      .all();

    const attendanceByClassroom = db
      .prepare(
        `SELECT c.code AS classroom,
          ROUND(100.0 * SUM(CASE WHEN ar.status IN ('Present', 'Late') THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0), 1) AS rate
         FROM classrooms c
         LEFT JOIN attendance_records ar ON ar.classroom_id = c.id
         GROUP BY c.id
         ORDER BY c.code ASC`,
      )
      .all();

    const recentActivity = db
      .prepare(
        `SELECT ar.id, s.name AS student_name, s.student_code, c.code AS classroom_code,
                ar.attendance_date, ar.check_in_time, ar.status, ar.source
         FROM attendance_records ar
         JOIN students s ON s.id = ar.student_id
         JOIN classrooms c ON c.id = ar.classroom_id
         ORDER BY ar.attendance_date DESC, ar.id DESC
         LIMIT 6`,
      )
      .all();

    const upcomingClasses = db
      .prepare(
        `SELECT s.id, s.title, s.session_date, s.start_time, c.code AS classroom_code, c.name AS classroom_name, c.room
         FROM sessions s
         JOIN classrooms c ON c.id = s.classroom_id
         WHERE s.status IN ('Scheduled', 'Live')
         ORDER BY s.session_date ASC
         LIMIT 4`,
      )
      .all();

    const latestInsight = db
      .prepare('SELECT * FROM ai_insights ORDER BY id DESC LIMIT 1')
      .get();

    const recentReports = db
      .prepare(
        `SELECT r.*, c.code AS classroom_code
         FROM reports r JOIN classrooms c ON c.id = r.classroom_id
         ORDER BY r.report_date DESC, r.id DESC LIMIT 4`,
      )
      .all();

    res.json({
      kpis: {
        totalStudents,
        presentToday: presentTodayRow.c,
        attendanceRate,
        averageEngagement,
        totalSessions,
      },
      weeklyAttendance,
      engagementOverTime,
      participationDist,
      attendanceByClassroom,
      recentActivity,
      upcomingClasses,
      latestInsight,
      recentReports,
    });
  });

  app.get('/api/analytics/engagement', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const range = String(req.query.range || '30d');
    const classroomId = req.query.classroomId ? Number(req.query.classroomId) : null;
    const sessionId = req.query.sessionId ? Number(req.query.sessionId) : null;
    const fromDate = String(req.query.from || '').trim();
    const toDate = String(req.query.to || '').trim();

    let dateCutoff = '';
    const d = new Date();
    if (range === 'today') {
      dateCutoff = d.toISOString().slice(0, 10);
    } else if (range === '7d') {
      d.setDate(d.getDate() - 7);
      dateCutoff = d.toISOString().slice(0, 10);
    } else if (range === '30d') {
      d.setDate(d.getDate() - 30);
      dateCutoff = d.toISOString().slice(0, 10);
    }

    let where = 'WHERE 1=1';
    const params: Array<string | number> = [];
    if (classroomId) {
      where += ' AND em.classroom_id = ?';
      params.push(classroomId);
    }
    if (sessionId) {
      where += ' AND em.session_id = ?';
      params.push(sessionId);
    }
    if (range === 'custom' && fromDate && toDate) {
      where += ' AND s.session_date BETWEEN ? AND ?';
      params.push(fromDate, toDate);
    } else if (dateCutoff) {
      where += ' AND s.session_date >= ?';
      params.push(dateCutoff);
    }

    const timeline = db
      .prepare(
        `SELECT em.*, s.title AS session_title, s.session_date, c.code AS classroom_code
         FROM engagement_metrics em
         JOIN sessions s ON s.id = em.session_id
         JOIN classrooms c ON c.id = em.classroom_id
         ${where}
         ORDER BY s.session_date ASC, em.session_id ASC, em.timestamp_minute ASC`,
      )
      .all(...params);

    const sessionComparison = db
      .prepare(
        `SELECT s.id, s.title, s.session_date, c.code AS classroom_code,
          ROUND(AVG(em.overall_score), 1) AS overall,
          ROUND(AVG(em.visual_score), 1) AS visual,
          ROUND(AVG(em.audio_score), 1) AS audio,
          ROUND(AVG(em.interaction_score), 1) AS interaction,
          ROUND(AVG(em.presence_score), 1) AS presence,
          ROUND(AVG(em.data_coverage), 1) AS coverage
         FROM engagement_metrics em
         JOIN sessions s ON s.id = em.session_id
         JOIN classrooms c ON c.id = em.classroom_id
         ${where}
         GROUP BY s.id
         ORDER BY s.session_date ASC`,
      )
      .all(...params);

    res.json({ timeline, sessionComparison });
  });

  app.get('/api/analytics/participation', requireAuth, (_req: AuthenticatedRequest, res: Response) => {
    const distribution = db
      .prepare('SELECT category, COUNT(*) AS count FROM engagement_metrics GROUP BY category')
      .all();
    const audioBalance = db
      .prepare(
        `SELECT s.title, c.code AS classroom_code,
          ROUND(AVG(em.speaking_teacher_pct), 1) AS teacher_pct,
          ROUND(AVG(em.speaking_student_pct), 1) AS student_pct
         FROM engagement_metrics em
         JOIN sessions s ON s.id = em.session_id
         JOIN classrooms c ON c.id = em.classroom_id
         GROUP BY s.id
         ORDER BY s.session_date ASC`,
      )
      .all();
    res.json({ distribution, audioBalance });
  });

  // =========================================================================
  // AI TEACHING INSIGHTS & CHAT
  // =========================================================================
  app.get('/api/ai/insights', requireAuth, (_req: AuthenticatedRequest, res: Response) => {
    const rows = db
      .prepare(
        `SELECT ai.*, c.code AS classroom_code, c.name AS classroom_name, s.title AS session_title
         FROM ai_insights ai
         LEFT JOIN classrooms c ON c.id = ai.classroom_id
         LEFT JOIN sessions s ON s.id = ai.session_id
         ORDER BY ai.id DESC LIMIT 10`,
      )
      .all();
    res.json({ insights: rows });
  });

  app.post('/api/ai/insights', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const classroomId = req.body?.classroomId ? Number(req.body.classroomId) : null;
    const sessionId = req.body?.sessionId ? Number(req.body.sessionId) : null;
    const snapshot = buildAnalyticsSnapshot(classroomId, sessionId);
    const settings = getSettingsMap(db);
    const aiMode = String(req.body?.mode || settings.aiProvider || 'auto');

    const generated = await generateGeminiInsights(snapshot, aiMode);
    const inserted = db
      .prepare(
        `INSERT INTO ai_insights
         (session_id, classroom_id, provider, summary, attendance_insights, engagement_insights, participation_observations, recommendations_json, attention_areas_json, next_steps_json, metrics_snapshot_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        sessionId,
        classroomId,
        generated.provider,
        generated.summary,
        generated.attendanceInsights,
        generated.engagementInsights,
        generated.participationObservations,
        JSON.stringify(generated.recommendations),
        JSON.stringify(generated.attentionAreas),
        JSON.stringify(generated.nextSteps),
        JSON.stringify(snapshot),
      );
    const row = db.prepare('SELECT * FROM ai_insights WHERE id = ?').get(Number(inserted.lastInsertRowid));
    logAudit(db, req.user!.id, req.user!.email, 'GENERATE_AI_INSIGHT', 'ai_insight', String(inserted.lastInsertRowid), `Generated insight via ${generated.provider}.`);
    res.status(201).json({ insight: row, snapshot });
  });

  app.post('/api/ai/chat', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const question = String(req.body?.question || '').trim();
    if (!question) {
      res.status(400).json({ error: 'Question cannot be empty' });
      return;
    }
    const classroomId = req.body?.classroomId ? Number(req.body.classroomId) : null;
    const snapshot = buildAnalyticsSnapshot(classroomId, null);
    const settings = getSettingsMap(db);
    const aiMode = String(req.body?.mode || settings.aiProvider || 'auto');
    const result = await answerGeminiChat(question, snapshot, aiMode);
    res.json({ ...result, snapshot });
  });

  // =========================================================================
  // REPORTS
  // =========================================================================
  app.get('/api/reports', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const classroomId = req.query.classroomId ? Number(req.query.classroomId) : null;
    const dateFrom = String(req.query.dateFrom || '').trim();
    const dateTo = String(req.query.dateTo || '').trim();

    let sql = `
      SELECT r.*, c.code AS classroom_code, c.name AS classroom_name,
             s.start_time, s.end_time, s.duration_minutes
      FROM reports r
      JOIN classrooms c ON c.id = r.classroom_id
      JOIN sessions s ON s.id = r.session_id
      WHERE 1=1
    `;
    const params: Array<string | number> = [];
    if (classroomId) {
      sql += ' AND r.classroom_id = ?';
      params.push(classroomId);
    }
    if (dateFrom) {
      sql += ' AND r.report_date >= ?';
      params.push(dateFrom);
    }
    if (dateTo) {
      sql += ' AND r.report_date <= ?';
      params.push(dateTo);
    }
    sql += ' ORDER BY r.report_date DESC, r.id DESC';
    const reports = db.prepare(sql).all(...params);
    res.json({ reports });
  });

  app.get('/api/reports/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const id = Number(req.params.id);
    const report = db
      .prepare(
        `SELECT r.*, c.code AS classroom_code, c.name AS classroom_name,
                s.start_time, s.end_time, s.duration_minutes
         FROM reports r
         JOIN classrooms c ON c.id = r.classroom_id
         JOIN sessions s ON s.id = r.session_id
         WHERE r.id = ?`,
      )
      .get(id);
    if (!report) {
      res.status(404).json({ error: 'Report not found' });
      return;
    }
    res.json({ report });
  });

  app.get('/api/reports/:id/export', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const id = Number(req.params.id);
    const report = db
      .prepare(
        `SELECT r.*, c.code AS classroom_code, c.name AS classroom_name
         FROM reports r JOIN classrooms c ON c.id = r.classroom_id WHERE r.id = ?`,
      )
      .get(id) as Record<string, unknown> | undefined;
    if (!report) {
      res.status(404).json({ error: 'Report not found' });
      return;
    }
    const header = [
      'Report ID',
      'Classroom',
      'Title',
      'Date',
      'Enrolled',
      'Present',
      'Absent',
      'Attendance %',
      'Observable Engagement Score',
      'Audio Summary',
      'Visual Summary',
      'Observations',
    ].join(',');
    const row = [
      escapeCsv(report.id),
      escapeCsv(report.classroom_code),
      escapeCsv(report.title),
      escapeCsv(report.report_date),
      escapeCsv(report.total_students),
      escapeCsv(report.present_count),
      escapeCsv(report.absent_count),
      escapeCsv(report.attendance_pct),
      escapeCsv(report.engagement_score),
      escapeCsv(report.audio_summary),
      escapeCsv(report.visual_summary),
      escapeCsv(report.observations),
    ].join(',');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="classpulse-report-${id}.csv"`);
    res.send(`${header}\n${row}`);
  });

  // =========================================================================
  // SETTINGS, PROFILE, NOTIFICATIONS, PRIVACY & AUDIT
  // =========================================================================
  app.get('/api/settings', requireAuth, (_req: AuthenticatedRequest, res: Response) => {
    res.json({ settings: getSettingsMap(db) });
  });

  app.put('/api/settings', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as Record<string, unknown>;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Invalid settings object' });
      return;
    }
    const upsert = db.prepare(
      "INSERT OR REPLACE INTO application_settings (key, value_json, updated_at) VALUES (?, ?, datetime('now'))",
    );
    for (const [key, val] of Object.entries(body)) {
      if (key.length > 64) continue;
      upsert.run(key, JSON.stringify(val));
    }
    logAudit(db, req.user!.id, req.user!.email, 'UPDATE_SETTINGS', 'settings', null, 'Updated application settings.');
    res.json({ settings: getSettingsMap(db) });
  });

  app.put('/api/profile', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const name = String(req.body?.name || '').trim();
    const department = String(req.body?.department || '').trim();
    const newPassword = String(req.body?.newPassword || '').trim();

    if (name.length < 2) {
      res.status(400).json({ error: 'Name must be at least 2 characters' });
      return;
    }
    if (newPassword && newPassword.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters' });
      return;
    }

    if (newPassword) {
      db.prepare('UPDATE users SET name = ?, department = ?, password_hash = ? WHERE id = ?').run(
        name,
        department,
        hashPassword(newPassword),
        req.user!.id,
      );
    } else {
      db.prepare('UPDATE users SET name = ?, department = ? WHERE id = ?').run(
        name,
        department,
        req.user!.id,
      );
    }
    logAudit(db, req.user!.id, req.user!.email, 'UPDATE_PROFILE', 'user', String(req.user!.id), 'Updated profile details.');
    const user = db
      .prepare('SELECT id, email, name, role, avatar_url, department FROM users WHERE id = ?')
      .get(req.user!.id);
    res.json({ user });
  });

  app.get('/api/notifications', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const notifications = db
      .prepare('SELECT * FROM notifications WHERE user_id = ? OR user_id IS NULL ORDER BY id DESC LIMIT 15')
      .all(req.user!.id);
    res.json({ notifications });
  });

  app.post('/api/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ? OR user_id IS NULL').run(req.user!.id);
    res.json({ ok: true });
  });

  app.get('/api/audit-logs', requireAuth, (_req: AuthenticatedRequest, res: Response) => {
    const logs = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 50').all();
    res.json({ logs });
  });

  app.get('/api/consent', requireAuth, (_req: AuthenticatedRequest, res: Response) => {
    const records = db.prepare('SELECT * FROM consent_records ORDER BY id DESC').all();
    res.json({ records });
  });

  app.put('/api/consent/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const id = Number(req.params.id);
    const camera = req.body?.camera_consent ? 1 : 0;
    const audio = req.body?.audio_consent ? 1 : 0;
    const analytics = req.body?.analytics_consent ? 1 : 0;
    db.prepare(
      "UPDATE consent_records SET camera_consent = ?, audio_consent = ?, analytics_consent = ?, recorded_by = ?, updated_at = datetime('now') WHERE id = ?",
    ).run(camera, audio, analytics, req.user!.name, id);
    logAudit(db, req.user!.id, req.user!.email, 'UPDATE_CONSENT', 'consent', String(id), `Updated consent flags (cam=${camera}, mic=${audio}, analytics=${analytics}).`);
    const updated = db.prepare('SELECT * FROM consent_records WHERE id = ?').get(id);
    res.json({ record: updated });
  });

  app.get('/api/privacy/export', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const classrooms = db.prepare('SELECT id, code, name, schedule, room, status FROM classrooms').all();
    const reports = db.prepare('SELECT id, title, report_date, present_count, absent_count, attendance_pct, engagement_score FROM reports').all();
    const consent = db.prepare('SELECT id, subject_type, subject_name, camera_consent, audio_consent, analytics_consent, updated_at FROM consent_records').all();
    logAudit(db, req.user!.id, req.user!.email, 'PRIVACY_DATA_EXPORT', 'system', null, 'Exported non-biometric workspace summary JSON.');
    res.setHeader('Content-Disposition', 'attachment; filename="classpulse-privacy-export.json"');
    res.json({
      exportedAt: new Date().toISOString(),
      biometricDataIncluded: false,
      rawMediaIncluded: false,
      classrooms,
      reports,
      consent,
    });
  });

  app.post('/api/privacy/purge-old', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const days = Math.max(1, Number(req.body?.retentionDays || 30));
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);
    const cutoffIso = cutoff.toISOString().slice(0, 10);
    const deleted = db
      .prepare('DELETE FROM attendance_records WHERE attendance_date < ?')
      .run(cutoffIso);
    logAudit(db, req.user!.id, req.user!.email, 'PURGE_OLD_RECORDS', 'attendance', null, `Purged ${deleted.changes} attendance records older than ${days} days.`);
    res.json({ purgedRows: deleted.changes, cutoffDate: cutoffIso });
  });

  // Catch unmatched /api routes with clean JSON 404
  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });
}
