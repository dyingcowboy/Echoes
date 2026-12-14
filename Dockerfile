FROM --platform=$BUILDPLATFORM node:24-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS web-build
WORKDIR /app/web
RUN npm install --global pnpm@10.14.0
COPY web/package.json web/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY web/index.html web/tsconfig.json web/vite.config.ts ./
COPY web/src/ src/
COPY web/public/ public/
COPY prototype/press/ /app/prototype/press/
COPY prototype/study-shelf/prints.jpg /app/prototype/study-shelf/prints.jpg
RUN pnpm run build

FROM python:3.14-slim-bookworm@sha256:b295aff0442bf828c71e01c8e6f4eab2076635fd84acc31099132efda6baffb7 AS python-base

FROM python-base AS python-build
WORKDIR /app/server
RUN pip install --no-cache-dir uv==0.11.7
COPY server/pyproject.toml server/uv.lock ./
ENV UV_PROJECT_ENVIRONMENT=/opt/venv UV_PYTHON_DOWNLOADS=never
RUN uv sync --locked --no-dev --no-install-project --no-cache --python /usr/local/bin/python

FROM python-base
WORKDIR /app
ENV PATH="/opt/venv/bin:${PATH}" \
    HOME=/home/echoes \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    ECHOES_HOSTS=localhost,127.0.0.1,app
RUN groupadd --gid 10001 echoes && useradd --uid 10001 --gid echoes --create-home --home-dir /home/echoes echoes
COPY --chmod=755 <<'SH' /usr/local/bin/echoes-start
#!/bin/sh
set -eu
if [ -n "${PGPASSWORD_FILE:-}" ]; then
    PGPASSWORD=$(cat "$PGPASSWORD_FILE")
    export PGPASSWORD
fi
exec "$@"
SH
COPY --from=python-build /opt/venv /opt/venv
COPY --from=web-build /app/web/dist/ web/dist/
COPY server/echoes/ server/echoes/
COPY releases/0.24/Echoes-Web-0.24.html releases/0.24/
USER echoes:echoes
EXPOSE 8765
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
    CMD ["python", "-c", "from urllib.request import urlopen; urlopen('http://127.0.0.1:8765/health', timeout=3).close()"]
ENTRYPOINT ["/usr/local/bin/echoes-start"]
CMD ["python", "-m", "uvicorn", "echoes.api:app", "--app-dir", "server", "--host", "0.0.0.0", "--port", "8765"]
