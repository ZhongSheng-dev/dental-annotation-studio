from alembic import context
from app.core.config import Settings
from app.core.database import make_engine
from app.models import Base


def run(connection):
    context.configure(connection=connection, target_metadata=Base.metadata)
    with context.begin_transaction():
        context.run_migrations()


config = context.config
if "connection" in config.attributes:
    run(config.attributes["connection"])
else:
    url = config.get_main_option("sqlalchemy.url")
    engine = make_engine(Settings(), url)
    with engine.begin() as conn:
        run(conn)
    engine.dispose()
