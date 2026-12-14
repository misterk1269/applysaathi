"""User ka apna data / account delete karna. Service role key sirf server par rehti hai."""

from __future__ import annotations

from typing import Any, Dict, List

import httpx
from fastapi import HTTPException, status

from app.config import Settings

BUCKET = "User_document"

# Login aur language ke liye zaroori columns (id, mobile_number, preferred_language) rehte hain
PERSONAL_COLUMNS = (
    "full_name", "father_name", "mother_name", "dob", "gender", "category", "email",
    "address", "district", "pincode", "qualification", "board", "passing_year", "percentage",
)


class AccountEraser:
    """Har request authenticated user ki id par hi filter hoti hai."""

    def __init__(self, settings: Settings, user_id: str) -> None:
        key = settings.supabase_service_role_key.strip()
        if not key:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Deletion is not set up yet. Add SUPABASE_SERVICE_ROLE_KEY to backend/.env and restart the backend.",
            )
        if not user_id:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sign in again.")
        self.base_url = settings.supabase_url.rstrip("/")
        self.user_id = user_id
        self.headers = {
            "apikey": key,
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
        }

    async def _request(self, client: httpx.AsyncClient, method: str, path: str, **kwargs: Any) -> httpx.Response:
        resp = await client.request(method, f"{self.base_url}{path}", headers=self.headers, **kwargs)
        if resp.status_code >= 300:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Deletion stopped: Supabase returned {resp.status_code}. Please try again.",
            )
        return resp

    async def _delete_files(self, client: httpx.AsyncClient) -> None:
        for _ in range(50):
            resp = await self._request(
                client, "POST", f"/storage/v1/object/list/{BUCKET}",
                json={"prefix": self.user_id, "limit": 100, "offset": 0},
            )
            paths: List[str] = [f"{self.user_id}/{item['name']}" for item in resp.json() if item.get("name")]
            if not paths:
                return
            removed = await self._request(
                client, "DELETE", f"/storage/v1/object/{BUCKET}", json={"prefixes": paths}
            )
            if not removed.json():
                break
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Some uploaded files could not be deleted. Please try again.",
        )

    async def _delete_records(self, client: httpx.AsyncClient) -> None:
        await self._delete_files(client)
        for table in ("applications", "user_documents"):
            await self._request(client, "DELETE", f"/rest/v1/{table}?user_id=eq.{self.user_id}")

    async def delete_data(self) -> None:
        async with httpx.AsyncClient(timeout=25.0) as client:
            await self._delete_records(client)
            resp = await self._request(client, "GET", f"/rest/v1/profiles?id=eq.{self.user_id}&select=*")
            rows = resp.json()
            if not rows:
                return
            updates: Dict[str, Any] = {k: None for k in PERSONAL_COLUMNS if k in rows[0]}
            if "field_status" in rows[0]:
                updates["field_status"] = {}
            if "onboarding_completed" in rows[0]:
                updates["onboarding_completed"] = False
            await self._request(client, "PATCH", f"/rest/v1/profiles?id=eq.{self.user_id}", json=updates)

    async def delete_account(self) -> None:
        async with httpx.AsyncClient(timeout=25.0) as client:
            await self._delete_records(client)
            await self._request(client, "DELETE", f"/rest/v1/profiles?id=eq.{self.user_id}")
            await self._request(client, "DELETE", f"/auth/v1/admin/users/{self.user_id}")
