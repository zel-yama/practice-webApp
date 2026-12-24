from fastapi import APIRouter

from app.api.routes.auth import router as auth_router
from app.api.routes.games import router as games_router
from app.api.routes.health import router as health_router
from app.api.routes.items import router as items_router
from app.api.routes.listening import router as listening_router
from app.api.routes.news import router as news_router
from app.api.routes.words import router as words_router
from app.api.routes.writing import router as writing_router

api_router = APIRouter()
api_router.include_router(health_router, tags=["health"])
api_router.include_router(auth_router, prefix="/auth", tags=["auth"])
api_router.include_router(games_router, prefix="/games", tags=["games"])
api_router.include_router(items_router, prefix="/items", tags=["items"])
api_router.include_router(listening_router, prefix="/listening", tags=["listening"])
api_router.include_router(news_router, prefix="/news", tags=["news"])
api_router.include_router(words_router, prefix="/words", tags=["words"])
api_router.include_router(writing_router, prefix="/writing", tags=["writing"])
