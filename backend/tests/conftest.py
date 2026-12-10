"""Pytest fixtures provisioning a real PostgreSQL instance and Alembic migrations."""

from collections.abc import Generator
import os
from pathlib import Path
import shutil
import socket
import subprocess
import time

from alembic import command
from alembic.config import Config as AlembicConfig
from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from app.config import Settings, get_settings
from app.database import get_db
from app.email_service import clear_demo_outbox
from app.main import create_app


def _find_pg_bin(tool: str) -> str:
    found = shutil.which(tool)
    if found:
        return found
    candidate = Path(f"/opt/homebrew/opt/postgresql@18/bin/{tool}")
    if candidate.exists():
        return str(candidate)
    raise RuntimeError(f"PostgreSQL binary '{tool}' not found on PATH or /opt/homebrew/opt/postgresql@18/bin")


def _free_tcp_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


@pytest.fixture(scope="session")
def pg_database_url(tmp_path_factory: pytest.TempPathFactory) -> Generator[str, None, None]:
    external_url = os.environ.get("TEST_DATABASE_URL")
    if external_url:
        yield external_url
        return

    pg_dir = tmp_path_factory.mktemp("pg18_test_cluster")
    initdb_bin = _find_pg_bin("initdb")
    pg_ctl_bin = _find_pg_bin("pg_ctl")
    createdb_bin = _find_pg_bin("createdb")
    port = _free_tcp_port()
    log_file = pg_dir / "postgres.log"

    subprocess.run(
        [
            initdb_bin,
            "-D",
            str(pg_dir),
            "-U",
            "postgres",
            "--auth=trust",
            "--encoding=UTF8",
            "--locale=C",
        ],
        check=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )

    subprocess.run(
        [
            pg_ctl_bin,
            "-D",
            str(pg_dir),
            "-l",
            str(log_file),
            "-o",
            f"-p {port} -h 127.0.0.1 -c unix_socket_directories= -F",
            "-w",
            "start",
        ],
        check=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )

    try:
        subprocess.run(
            [createdb_bin, "-h", "127.0.0.1", "-p", str(port), "-U", "postgres", "ps_ily_test"],
            check=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
        url = f"postgresql+psycopg://postgres@127.0.0.1:{port}/ps_ily_test"
        yield url
    finally:
        for _ in range(3):
            res = subprocess.run(
                [pg_ctl_bin, "-D", str(pg_dir), "-m", "fast", "-w", "stop"],
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
            )
            if res.returncode == 0:
                break
            time.sleep(0.2)


@pytest.fixture(scope="session")
def db_engine(pg_database_url: str):
    backend_root = Path(__file__).resolve().parents[1]
    alembic_cfg = AlembicConfig(str(backend_root / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(backend_root / "alembic"))
    alembic_cfg.set_main_option("sqlalchemy.url", pg_database_url)
    command.upgrade(alembic_cfg, "head")

    engine = create_engine(pg_database_url, pool_pre_ping=True)
    yield engine
    engine.dispose()


@pytest.fixture()
def test_settings(pg_database_url: str) -> Settings:
    return Settings(
        database_url=pg_database_url,
        session_secret="test-session-secret-0123456789abcdef",
        cron_secret="test-cron-secret-0123456789abcdef",
        environment="test",
        demo_mode=True,
        cookie_secure=False,
    )


@pytest.fixture()
def db_session(db_engine) -> Generator[Session, None, None]:
    TestingSessionLocal = sessionmaker(
        bind=db_engine,
        autocommit=False,
        autoflush=False,
        expire_on_commit=False,
    )
    with db_engine.begin() as conn:
        conn.execute(
            text(
                "TRUNCATE TABLE switch_events, trustees, vault_items, vaults, users "
                "RESTART IDENTITY CASCADE"
            )
        )
    clear_demo_outbox()
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture()
def client(db_engine, db_session: Session, test_settings: Settings) -> Generator[TestClient, None, None]:
    TestingSessionLocal = sessionmaker(
        bind=db_engine,
        autocommit=False,
        autoflush=False,
        expire_on_commit=False,
    )

    def override_get_db() -> Generator[Session, None, None]:
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    def override_get_settings() -> Settings:
        return test_settings

    app = create_app()
    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_settings] = override_get_settings

    with TestClient(app) as test_client:
        yield test_client
