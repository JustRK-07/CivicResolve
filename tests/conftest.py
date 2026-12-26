import os
import secrets
import tempfile

tmp = tempfile.TemporaryDirectory()
os.environ.update(
    DATABASE_URL=f"sqlite+aiosqlite:///{tmp.name}/test.db",
    JWT_KEY=secrets.token_urlsafe(),
    VAULT_KEY=secrets.token_urlsafe(),
    MODE="development",
    DEMO_PASSWORD="test",
    OPENBLAS_NUM_THREADS="1",
)
