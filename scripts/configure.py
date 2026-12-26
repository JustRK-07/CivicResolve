import secrets
from pathlib import Path

if not Path(".env").exists():
    with open(".env", "x") as file:
        Path(".env").chmod(0o600)
        for line in Path(".env.example").read_text().splitlines():
            print(
                line + (secrets.token_urlsafe(32) if line.endswith("=") else ""),
                file=file,
            )
