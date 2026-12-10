"""FastAPI application entrypoint for P.S. ily."""

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.routers import auth, checkin, cron, unlock, vault


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="P.S. ily API",
        version="0.1.0",
        description="Zero-knowledge digital legacy vault & dead-man's switch API",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(auth.router)
    app.include_router(vault.router)
    app.include_router(checkin.router)
    app.include_router(cron.router)
    app.include_router(unlock.router)

    @app.get("/api/health")
    def health(db: Session = Depends(get_db)) -> dict[str, str]:
        db.execute(text("SELECT 1"))
        return {"status": "ok"}

    return app


app = create_app()
