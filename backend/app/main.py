from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .core.config import Settings
from .core.database import make_engine, migrate
from .services.inference.job_runner import JobRunner
from .api.v1 import inference, exports, health, fdi, datasets, images, annotations


def create_app(settings=None):
    @asynccontextmanager
    async def lifespan(app):
        engine = make_engine(app.state.settings)
        app.state.engine = engine
        try:
            migrate(engine)
            app.state.runner = JobRunner(engine, app.state.settings)
            try:
                yield
            finally:
                app.state.runner.shutdown()
        finally:
            engine.dispose()

    app = FastAPI(title="Dental Annotation Studio", lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",
        allow_methods=["*"],
        allow_headers=["*"],
        allow_credentials=False,
    )
    app.state.settings = settings or Settings()
    for module in (health, fdi, datasets, images, annotations, inference, exports):
        app.include_router(module.router, prefix="/api/v1")
    return app


app = create_app()

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host=app.state.settings.host, port=app.state.settings.port)
