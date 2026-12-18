# ClassPulse AI

**Smarter Classrooms. Deeper Insights. Better Learning.**

ClassPulse AI is a privacy-preserving, offline-capable, multimodal classroom intelligence platform that automates attendance tracking and analyzes observable classroom engagement using computer vision signals, acoustic activity analysis, and AI-assisted pedagogical insights.

## Core Objectives
- **Automated & Manual Attendance**: Track participant presence with explicit authorization, manual overrides, and audit logs.
- **Multimodal Observable Engagement**: Combine visual orientation, audio activity, interaction, and presence consistency with configurable weights (`35% / 35% / 20% / 10%`) and automatic missing-signal normalization.
- **Privacy-First Architecture**: Keep processing local by default with zero default raw video/audio storage and biometric-free CSV/JSON exports.
- **Offline Resilience**: Full SQLite local persistence (`data/classpulse.db`) and a deterministic rule-based teaching insights engine when external LLM connectivity is unavailable.

## Technology Stack
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Recharts, Lucide React, Zod
- **Backend**: Node.js 22, Express, TypeScript (`tsx`), `node:sqlite` (`DatabaseSync`), `@google/genai` (server-side Interactions API)
- **Authentication & Security**: `crypto.scryptSync` per-user salted password hashing, HMAC-SHA256 bearer tokens in React memory, input validation via Zod, parameterized SQLite queries, and audit trail logging.

## Project Structure
```text
├── server.ts                  # Express + Vite unified server (port 3000)
├── server/
│   ├── auth.ts                # Password hashing, session tokens, RBAC middleware
│   ├── db.ts                  # SQLite schema initialization & realistic demo seed
│   ├── intelligence.ts        # Normalized multimodal scoring, rule engine & Gemini client
│   └── routes.ts              # REST API routes (/api/*)
├── src/
│   ├── assets/images/         # Generated visual assets
│   ├── components/            # ConfirmDialog, ImageWithFallback
│   ├── contexts/              # AuthContext (in-memory token + theme), ToastContext
│   ├── layouts/               # DashboardLayout (collapsible sidebar + top bar)
│   ├── pages/                 # Landing, Auth, Overview, Attendance, Students,
│   │                          # Classrooms, Live Monitoring, Analytics, Insights,
│   │                          # Reports, Settings
│   ├── services/api.ts        # Authenticated fetch & CSV/JSON export client
│   └── types/index.ts         # Shared TypeScript interfaces
├── data/                      # Local SQLite database (auto-created on first run)
├── index.html
├── package.json
└── vite.config.ts
```

## Setup & Running
1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables (copy `.env.example` to `.env` and optionally set `GEMINI_API_KEY` for server-side Gemini insights; the app works offline without it via the local rule engine).
3. Start the integrated development server (Express API + Vite SPA on port `3000`):
   ```bash
   npm run dev
   ```
4. Build and run production bundle:
   ```bash
   npm run build
   npm start
   ```

## Demo Login Credentials
- **Educator (Teacher)**: `elena.vance@classpulse.edu` / `ClassPulse2026!`
- **Administrator**: `admin@classpulse.edu` / `AdminPulse2026!`

## REST API Endpoints
- **Auth**: `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`
- **Students**: `GET/POST /api/students`, `PUT/DELETE /api/students/:id`, `GET /api/students/:id/history`
- **Classrooms**: `GET/POST /api/classrooms`, `PUT/DELETE /api/classrooms/:id`
- **Attendance**: `GET/POST /api/attendance`, `PUT /api/attendance/:id`, `GET /api/attendance/summary`, `GET /api/attendance/export`
- **Sessions**: `GET/POST /api/sessions`, `POST /api/sessions/:id/start`, `POST /api/sessions/:id/pause`, `POST /api/sessions/:id/metric`, `POST /api/sessions/:id/end`
- **Analytics**: `GET /api/analytics/overview`, `GET /api/analytics/engagement`, `GET /api/analytics/participation`
- **AI**: `GET/POST /api/ai/insights`, `POST /api/ai/chat`
- **Reports**: `GET /api/reports`, `GET /api/reports/:id`, `GET /api/reports/:id/export`
- **Settings & Privacy**: `GET/PUT /api/settings`, `PUT /api/profile`, `GET /api/consent`, `PUT /api/consent/:id`, `GET /api/audit-logs`, `GET /api/privacy/export`, `POST /api/privacy/purge-old`

## Privacy & Limitations
- Engagement scores quantify **observable classroom activity** (presence, head orientation, speaking energy)—they do not measure internal emotion, comprehension, or attention.
- Camera and microphone hardware require explicit user permission in the Live Monitoring console; when unavailable in sandboxed environments, an honest Demo Simulation toggle is provided.
- Raw video and raw audio are never stored on disk or sent to external AI providers.
