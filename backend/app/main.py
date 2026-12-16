from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import httpx2
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router
from app.core.config import Settings, get_settings
from app.core.embeddings import create_embedder
from app.core.errors import register_exception_handlers
from app.core.llm import create_chat_model
from app.core.storage import create_object_store
from app.core.web_search import create_web_search
from app.db.session import create_engine, create_session_factory
from app.modules.identity.tokens import RemoteSigningKeys, TokenVerifier
from app.modules.ingestion.queue import create_queue


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    yield
    await app.state.http_client.aclose()
    await app.state.web_http_client.aclose()
    await app.state.engine.dispose()


def create_app(settings: Settings | None = None) -> FastAPI:
    """Build the application. Run with `uvicorn --factory app.main:create_app`."""
    settings = settings or get_settings()
    is_production = settings.environment == "production"

    app = FastAPI(
        title=settings.app_name,
        version="0.1.0",
        lifespan=lifespan,
        # Interactive docs are a development aid; production does not serve them.
        docs_url=None if is_production else "/docs",
        redoc_url=None if is_production else "/redoc",
        openapi_url=None if is_production else "/openapi.json",
    )

    app.state.settings = settings
    app.state.engine = create_engine(settings)
    app.state.session_factory = create_session_factory(app.state.engine)

    # Outbound HTTP to the identity provider. Redirects are not followed, so a
    # misconfigured URL fails loudly instead of fetching keys from elsewhere.
    app.state.http_client = httpx2.AsyncClient(
        timeout=settings.oidc_http_timeout_seconds, follow_redirects=False
    )
    # Uploaded documents. None when S3_BUCKET is unset (storage switched off).
    app.state.object_store = create_object_store(settings)
    # Background processing of uploads. None when CELERY_BROKER_URL is unset.
    app.state.processing_queue = create_queue(settings)
    # Embeds search queries. None when EMBEDDING_MODEL is unset: keyword only.
    app.state.embedder = create_embedder(settings)
    # Writes answers in chat. None when LLM_CHAT_MODEL is unset: chat then
    # offers the documents it found, without an answer.
    app.state.chat_model = create_chat_model(settings)
    # Public web search (ADR 0021). None unless TAVILY_ENABLED: chat then
    # answers from the organization's documents only. Its own client, so
    # its timeouts never hold up token validation.
    app.state.web_http_client = httpx2.AsyncClient(follow_redirects=False)
    app.state.web_search = create_web_search(settings, app.state.web_http_client)
    app.state.token_verifier = TokenVerifier(
        settings,
        RemoteSigningKeys(
            issuer=settings.oidc_issuer,
            jwks_url=settings.oidc_jwks_url,
            http=app.state.http_client,
        ),
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    register_exception_handlers(app)
    app.include_router(api_router, prefix=settings.api_prefix)
    return app
