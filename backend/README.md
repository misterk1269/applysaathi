# ApplySaathi AI — FastAPI Backend

## Setup (Windows PowerShell)

```powershell
cd ApplySaathi_Updated\backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Fill in `backend/.env` with your Supabase and Gemini credentials (never commit `backend/.env`).

## Run Server

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

- Health: `GET http://localhost:8000/api/health`
- Swagger UI: `http://localhost:8000/docs`

## Run Tests

```powershell
.\.venv\Scripts\python.exe -m pytest -v
```
