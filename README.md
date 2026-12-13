# ApplySaathi AI

> **"Sign up with just a number, chat in your own language, and watch your form fill itself."**

ApplySaathi AI is a bilingual (English & Hindi) Indian government job application assistant built with **Next.js 15 + TypeScript + Tailwind CSS**, **Python FastAPI**, **Supabase Auth / PostgreSQL / Private Storage**, **Gemini API**, and a **Chrome Extension (Manifest V3)** for safe mock portal autofill testing.

---

## Architecture

- `frontend/` — Next.js 15 App Router UI (12+ mobile-first screens + `/mock-portal`)
- `backend/` — FastAPI server enforcing Supabase JWT verification, RLS-scoped PostgREST/Storage calls, validation (`validate.py` logic preserved), OCR, eligibility evaluation, and Gemini chat/review
- `supabase/migrations/001_extend_profiles_and_jobs.sql` — Safe non-destructive `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` migration (run manually in Supabase SQL Editor after review)
- `extension/` — Chrome Extension (Manifest V3) for guided mock portal autofill
- `server.py`, `llm.py`, `validate.py`, `public/` — Original standalone local Python prototype (preserved)

---

## 1. Environment Variables

### Frontend (`frontend/.env.local`)
Copy `frontend/.env.example` to `frontend/.env.local`:
```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000
```

### Backend (`backend/.env`)
Copy `backend/.env.example` to `backend/.env`:
```env
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
# Optional (only needed for backend/scripts/seed_demo_jobs.py):
SUPABASE_SERVICE_ROLE_KEY=
# Server-only Gemini key (never put in frontend/.env.local):
GEMINI_API_KEY=
LLM_PROVIDER=gemini
LLM_MODEL=gemini-2.5-flash
APP_ENV=development
CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
```

---

## 2. Database Migration & Optional Demo Jobs Seed

1. Open **Supabase Dashboard → SQL Editor** and review/execute:
   `supabase/migrations/001_extend_profiles_and_jobs.sql`
   *(Adds missing candidate & job metadata columns safely without dropping or recreating tables or weakening RLS.)*
2. To load clearly labelled `[DEMO]` government jobs into `public.jobs` (requires `SUPABASE_SERVICE_ROLE_KEY` in `backend/.env`):
   ```powershell
   cd ApplySaathi_Updated\backend
   .\.venv\Scripts\python.exe scripts\seed_demo_jobs.py
   ```

---

## 3. Running Locally (Windows PowerShell)

### Terminal 1 — Start FastAPI Backend (`http://localhost:8000`)
```powershell
cd ApplySaathi_Updated\backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```
- Health check: `http://localhost:8000/api/health`
- Swagger API Docs: `http://localhost:8000/docs`

### Terminal 2 — Start Next.js Frontend (`http://localhost:3000`)
```powershell
cd ApplySaathi_Updated\frontend
npm.cmd run dev
```
- Web App: `http://localhost:3000`
- Mock Government Portal: `http://localhost:3000/mock-portal`

---

## 4. Phone OTP & Gemini Notes

- **Phone OTP (Twilio):** Real Supabase `signInWithOtp` / `verifyOtp` integration is active. Live SMS delivery requires configuring Twilio Messaging Service (or Supabase Dashboard **Test Phone Numbers & OTPs**) under **Supabase → Authentication → Providers → Phone**.
- **Gemini AI / OCR:** If `GEMINI_API_KEY` is omitted, the app remains usable with clearly labelled rule-based fallback responses and manual/PDF-text confirmation.
- **Safety Guarantee:** ApplySaathi never bypasses real portal CAPTCHA, OTP, or final submission.

---

## 5. Troubleshooting (Windows)

- **`npm.ps1 cannot be loaded` in PowerShell:** Use `npm.cmd` instead of `npm`.
- **`.next` `EINVAL readlink` inside OneDrive:** Delete `frontend/.next` and re-run `npm.cmd run build`.
- **Backend CORS errors:** Ensure `CORS_ORIGINS` in `backend/.env` matches `http://localhost:3000`.
