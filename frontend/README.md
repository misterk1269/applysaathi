# ApplySaathi AI — Next.js Frontend

## Setup

1. Copy `.env.example` to `.env.local` and configure:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `NEXT_PUBLIC_API_BASE_URL` (defaults to `http://localhost:8000`)

2. Install and run (Windows PowerShell):

```powershell
npm.cmd install
npm.cmd run dev
```

## Verification Commands

```powershell
npm.cmd run lint
npx.cmd tsc --noEmit
npm.cmd run build
```
