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
    # Hermetic: optional providers stay off so tests never call external APIs.
    SARVAM_API_KEY="",
    OCR_SPACE_KEY="",
    CMD_API_KEY="",
    ORCH_LLM_URL="",
    LANGFUSE_HOST="",
    LANGFUSE_PUBLIC_KEY="",
    LANGFUSE_SECRET_KEY="",
    LOCAL_LLM="",
    MODEL_VERSION="",
    WHISPER_PATH="",
    E5_PATH="",
    E5_VERSION="",
)
