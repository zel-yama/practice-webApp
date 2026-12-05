from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict


class ItemCreate(BaseModel):
    title: str
    description: Optional[str] = None


class ItemRead(BaseModel):
    id: int
    title: str
    description: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
