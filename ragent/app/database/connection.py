import logging
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base
from ..config import settings

logger = logging.getLogger("ragent.database")

Base = declarative_base()

# Configure engine arguments based on dialect
connect_args = {}
if settings.database_url.startswith("sqlite"):
    connect_args = {"check_same_thread": False}

engine = create_engine(
    settings.database_url,
    echo=settings.database_echo,
    connect_args=connect_args,
    pool_pre_ping=True
)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine
)

def init_db():
    """Create all database tables if they do not exist."""
    try:
        from . import models  # Ensure models are imported
        Base.metadata.create_all(bind=engine)
        logger.info(f"Database schema initialized using {settings.database_url}")
    except Exception as e:
        logger.error(f"Failed to initialize database schema: {e}")
        raise

def get_db():
    """Dependency for yielding a transactional database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
