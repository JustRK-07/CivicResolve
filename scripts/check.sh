#!/bin/bash
set -eu
uv run ruff format >/dev/null
uv run ruff check --fix
npm run format >/dev/null
npm test
