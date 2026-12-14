from __future__ import annotations

import logging

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import account, ai, applications, documents, health, jobs, profile
from app.config import get_settings

import utils.transport
import utils.session
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)

settings = get_settings()

app = FastAPI(
    title="ApplySaathi AI API",
    version="1.0.0",
    description="Secure FastAPI backend for ApplySaathi AI — Indian government job application assistant.",
    docs_url="/docs",
    redoc_url="/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, exc: Exception) -> JSONResponse:
    logging.getLogger("applysaathi").exception("Unhandled server error: %s", type(exc).__name__)
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error. Please try again."},
    )


app.include_router(health.router)
app.include_router(account.router)
app.include_router(profile.router)
app.include_router(documents.router)
app.include_router(jobs.router)
app.include_router(ai.router)
app.include_router(applications.router)
