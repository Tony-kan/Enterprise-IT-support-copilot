from fastapi import APIRouter

from app.api.routes import health
from app.modules.admin.router import router as admin_router
from app.modules.agent.router import router as agent_router
from app.modules.identity.router import router as identity_router
from app.modules.ingestion.router import router as ingestion_router
from app.modules.knowledge.router import router as knowledge_router
from app.modules.retrieval.router import router as retrieval_router
from app.modules.tickets.router import router as tickets_router

api_router = APIRouter()
api_router.include_router(health.router)

MODULE_ROUTERS = (
    identity_router,
    knowledge_router,
    ingestion_router,
    retrieval_router,
    agent_router,
    tickets_router,
    admin_router,
)
for module_router in MODULE_ROUTERS:
    api_router.include_router(module_router)
