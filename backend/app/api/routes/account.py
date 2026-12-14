from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.config import Settings, get_settings
from app.dependencies import AuthenticatedUser, get_current_user
from app.services.account_service import AccountEraser

router = APIRouter(prefix="/api/account", tags=["account"])


class ConfirmDelete(BaseModel):
    confirm: Literal["DELETE"]


@router.post("/delete-data")
async def delete_my_data(
    _body: ConfirmDelete,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
):
    await AccountEraser(settings, user.id).delete_data()
    return {"deleted": "data"}


@router.post("/delete")
async def delete_my_account(
    _body: ConfirmDelete,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
):
    await AccountEraser(settings, user.id).delete_account()
    return {"deleted": "account"}
