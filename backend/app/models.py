import json
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Tenant(Base):
    __tablename__ = "tenants"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    slug: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    specialty: Mapped[str] = mapped_column(String(128), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=lambda: datetime.now(UTC))

    protocols: Mapped[list["Protocol"]] = relationship(
        "Protocol", back_populates="tenant", cascade="all, delete-orphan"
    )


class Protocol(Base):
    __tablename__ = "protocols"
    __table_args__ = (
        UniqueConstraint("tenant_slug", "slug", name="uq_protocol_tenant_slug"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    tenant_slug: Mapped[str] = mapped_column(
        String(64), ForeignKey("tenants.slug"), index=True, nullable=False
    )
    slug: Mapped[str] = mapped_column(String(128), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(256), nullable=False)
    condition_code: Mapped[str] = mapped_column(String(32), nullable=False, default="M23.2")
    rehab_phase: Mapped[str] = mapped_column(String(64), nullable=False, default="Acute")
    duration_weeks: Mapped[int] = mapped_column(Integer, nullable=False, default=6)
    _exercises: Mapped[str] = mapped_column("exercises", Text, nullable=False, default="[]")
    _red_flags: Mapped[str] = mapped_column("red_flags", Text, nullable=False, default="[]")
    raw_anonymized_text: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=lambda: datetime.now(UTC))

    tenant: Mapped["Tenant"] = relationship("Tenant", back_populates="protocols")

    @property
    def exercises(self) -> list[dict[str, Any]]:
        try:
            return json.loads(self._exercises)
        except (json.JSONDecodeError, TypeError):
            return []

    @exercises.setter
    def exercises(self, value: list[dict[str, Any]]) -> None:
        self._exercises = json.dumps(value)

    @property
    def red_flags(self) -> list[str]:
        try:
            return json.loads(self._red_flags)
        except (json.JSONDecodeError, TypeError):
            return []

    @red_flags.setter
    def red_flags(self, value: list[str]) -> None:
        self._red_flags = json.dumps(value)
