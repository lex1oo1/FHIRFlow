import os
from collections.abc import AsyncGenerator

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from app.config import settings

# Ensure SQLite parent directory exists when using a file-backed database URL
db_url = settings.database_url
if "sqlite" in db_url and not db_url.startswith("sqlite+aiosqlite"):
    # Ensure async sqlite dialect is used
    db_url = db_url.replace("sqlite://", "sqlite+aiosqlite://")

if db_url.startswith("sqlite+aiosqlite:///") and ":memory:" not in db_url:
    db_file_path = db_url.removeprefix("sqlite+aiosqlite:///")
    db_dir = os.path.dirname(db_file_path)
    if db_dir:
        os.makedirs(db_dir, exist_ok=True)

engine = create_async_engine(
    db_url,
    echo=False,
    connect_args={"check_same_thread": False} if "sqlite" in db_url else {},
)

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
)


class Base(DeclarativeBase):
    pass


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()


async def init_db() -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
