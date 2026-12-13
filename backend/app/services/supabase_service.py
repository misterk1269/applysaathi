from __future__ import annotations

from typing import Any, Dict, List, Optional

import httpx
from fastapi import HTTPException, status

from app.config import Settings


class SupabaseUserClient:
    """Executes Supabase PostgREST and Storage calls using the authenticated user's JWT so RLS is always enforced."""

    def __init__(self, settings: Settings, access_token: str) -> None:
        self.base_url = settings.supabase_url.rstrip("/")
        self.publishable_key = settings.supabase_publishable_key
        self.access_token = access_token

    def _headers(self, extra: Optional[Dict[str, str]] = None) -> Dict[str, str]:
        headers = {
            "apikey": self.publishable_key,
            "Authorization": f"Bearer {self.access_token}",
            "Content-Type": "application/json",
        }
        if extra:
            headers.update(extra)
        return headers

    async def get_profile(self, user_id: str) -> Optional[Dict[str, Any]]:
        url = f"{self.base_url}/rest/v1/profiles?id=eq.{user_id}&select=*"
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.get(url, headers=self._headers())
        if resp.status_code != 200:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Failed to read profile from Supabase ({resp.status_code}).",
            )
        rows = resp.json()
        return rows[0] if rows else None

    async def upsert_profile(
        self, user_id: str, payload: Dict[str, Any]
    ) -> tuple[Dict[str, Any], bool]:
        """Inserts or updates the user's profile row. Returns (row, schema_migration_needed)."""
        existing = await self.get_profile(user_id)
        data = {k: v for k, v in payload.items() if v is not None}

        async with httpx.AsyncClient(timeout=12.0) as client:
            if existing is None:
                resp = await client.post(
                    f"{self.base_url}/rest/v1/profiles",
                    headers=self._headers({"Prefer": "return=representation"}),
                    json={"id": user_id, **data},
                )
            else:
                resp = await client.patch(
                    f"{self.base_url}/rest/v1/profiles?id=eq.{user_id}",
                    headers=self._headers({"Prefer": "return=representation"}),
                    json=data,
                )

        if resp.status_code in (200, 201):
            rows = resp.json()
            return (rows[0] if rows else {"id": user_id, **data}), False

        body_text = resp.text
        if "PGRST204" in body_text or "42703" in body_text or "Could not find" in body_text:
            # Migration SQL not run yet: save base columns safely and inform caller.
            base_cols = {
                k: v
                for k, v in data.items()
                if k in ("full_name", "mobile_number", "preferred_language")
            }
            if base_cols:
                async with httpx.AsyncClient(timeout=12.0) as client:
                    if existing is None:
                        fb = await client.post(
                            f"{self.base_url}/rest/v1/profiles",
                            headers=self._headers({"Prefer": "return=representation"}),
                            json={"id": user_id, **base_cols},
                        )
                    else:
                        fb = await client.patch(
                            f"{self.base_url}/rest/v1/profiles?id=eq.{user_id}",
                            headers=self._headers({"Prefer": "return=representation"}),
                            json=base_cols,
                        )
                if fb.status_code in (200, 201):
                    rows = fb.json()
                    return (rows[0] if rows else {"id": user_id, **base_cols}), True
            return (existing or {"id": user_id}), True

        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to save profile ({resp.status_code}).",
        )

    async def list_jobs(
        self, search: Optional[str] = None, qualification: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        url = f"{self.base_url}/rest/v1/jobs?select=*&order=last_date.asc.nullslast,created_at.desc"
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.get(url, headers=self._headers())
        if resp.status_code != 200:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Failed to load jobs ({resp.status_code}).",
            )
        jobs = resp.json()
        if search:
            q = search.strip().lower()
            jobs = [
                j
                for j in jobs
                if q in str(j.get("title", "")).lower()
                or q in str(j.get("organization", "")).lower()
                or q in str(j.get("qualification", "")).lower()
            ]
        if qualification:
            qf = qualification.strip().lower()
            jobs = [
                j for j in jobs if qf in str(j.get("qualification", "")).lower()
            ]
        return jobs

    async def get_job(self, job_id: str) -> Optional[Dict[str, Any]]:
        url = f"{self.base_url}/rest/v1/jobs?id=eq.{job_id}&select=*"
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.get(url, headers=self._headers())
        if resp.status_code != 200:
            return None
        rows = resp.json()
        return rows[0] if rows else None

    async def list_documents(self, user_id: str) -> List[Dict[str, Any]]:
        url = f"{self.base_url}/rest/v1/user_documents?user_id=eq.{user_id}&select=*&order=created_at.desc"
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.get(url, headers=self._headers())
        if resp.status_code != 200:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Failed to list user documents.",
            )
        return resp.json()

    async def get_document(self, user_id: str, doc_id: str) -> Optional[Dict[str, Any]]:
        url = f"{self.base_url}/rest/v1/user_documents?id=eq.{doc_id}&user_id=eq.{user_id}&select=*"
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.get(url, headers=self._headers())
        if resp.status_code != 200:
            return None
        rows = resp.json()
        return rows[0] if rows else None

    async def create_document_record(
        self, user_id: str, document_type: str, file_path: str
    ) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.post(
                f"{self.base_url}/rest/v1/user_documents",
                headers=self._headers({"Prefer": "return=representation"}),
                json={
                    "user_id": user_id,
                    "document_type": document_type,
                    "file_path": file_path,
                },
            )
        if resp.status_code not in (200, 201):
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Failed to record uploaded document ({resp.status_code}).",
            )
        rows = resp.json()
        return rows[0]

    async def delete_document_record(self, user_id: str, doc_id: str) -> None:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.delete(
                f"{self.base_url}/rest/v1/user_documents?id=eq.{doc_id}&user_id=eq.{user_id}",
                headers=self._headers(),
            )
        if resp.status_code not in (200, 204):
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Failed to delete document record.",
            )

    async def upload_storage_object(
        self, object_path: str, content: bytes, content_type: str
    ) -> None:
        url = f"{self.base_url}/storage/v1/object/User_document/{object_path}"
        headers = {
            "apikey": self.publishable_key,
            "Authorization": f"Bearer {self.access_token}",
            "Content-Type": content_type,
            "x-upsert": "true",
        }
        async with httpx.AsyncClient(timeout=25.0) as client:
            resp = await client.post(url, headers=headers, content=content)
        if resp.status_code not in (200, 201):
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Storage upload failed ({resp.status_code}).",
            )

    async def download_storage_object(self, object_path: str) -> bytes:
        url = f"{self.base_url}/storage/v1/object/User_document/{object_path}"
        headers = {
            "apikey": self.publishable_key,
            "Authorization": f"Bearer {self.access_token}",
        }
        async with httpx.AsyncClient(timeout=25.0) as client:
            resp = await client.get(url, headers=headers)
        if resp.status_code != 200:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Private document object not found or inaccessible.",
            )
        return resp.content

    async def create_signed_url(self, object_path: str, expires_in: int = 300) -> str:
        url = f"{self.base_url}/storage/v1/object/sign/User_document/{object_path}"
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                url,
                headers=self._headers(),
                json={"expiresIn": expires_in},
            )
        if resp.status_code != 200:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Could not generate signed URL for private document.",
            )
        signed = resp.json().get("signedURL") or ""
        if signed.startswith("http"):
            return signed
        return f"{self.base_url}/storage/v1{signed}"

    async def delete_storage_object(self, object_path: str) -> None:
        url = f"{self.base_url}/storage/v1/object/User_document/{object_path}"
        headers = {
            "apikey": self.publishable_key,
            "Authorization": f"Bearer {self.access_token}",
        }
        async with httpx.AsyncClient(timeout=12.0) as client:
            await client.delete(url, headers=headers)

    async def list_applications(self, user_id: str) -> List[Dict[str, Any]]:
        url = f"{self.base_url}/rest/v1/applications?user_id=eq.{user_id}&select=*,jobs(id,title,organization,qualification,age_limit,last_date,application_link)&order=created_at.desc"
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.get(url, headers=self._headers())
        if resp.status_code != 200:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Failed to list applications.",
            )
        return resp.json()

    async def get_application(
        self, user_id: str, app_id: str
    ) -> Optional[Dict[str, Any]]:
        url = f"{self.base_url}/rest/v1/applications?id=eq.{app_id}&user_id=eq.{user_id}&select=*,jobs(id,title,organization,qualification,age_limit,last_date,application_link)"
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.get(url, headers=self._headers())
        if resp.status_code != 200:
            return None
        rows = resp.json()
        return rows[0] if rows else None

    async def create_application(
        self,
        user_id: str,
        job_id: str,
        app_status: str,
        application_data: Dict[str, Any],
    ) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.post(
                f"{self.base_url}/rest/v1/applications",
                headers=self._headers({"Prefer": "return=representation"}),
                json={
                    "user_id": user_id,
                    "job_id": job_id,
                    "status": app_status,
                    "application_data": application_data,
                },
            )
        if resp.status_code not in (200, 201):
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Failed to create application draft ({resp.status_code}).",
            )
        return resp.json()[0]

    async def update_application(
        self,
        user_id: str,
        app_id: str,
        payload: Dict[str, Any],
    ) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.patch(
                f"{self.base_url}/rest/v1/applications?id=eq.{app_id}&user_id=eq.{user_id}",
                headers=self._headers({"Prefer": "return=representation"}),
                json=payload,
            )
        if resp.status_code != 200 or not resp.json():
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Application not found or update denied.",
            )
        return resp.json()[0]

    async def delete_application(self, user_id: str, app_id: str) -> None:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.delete(
                f"{self.base_url}/rest/v1/applications?id=eq.{app_id}&user_id=eq.{user_id}",
                headers=self._headers(),
            )
        if resp.status_code not in (200, 204):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Only draft applications belonging to your account can be deleted.",
            )
