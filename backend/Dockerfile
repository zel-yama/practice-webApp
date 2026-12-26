# Production Dockerfile for the FastAPI backend
FROM python:3.12-slim

# Prevent Python from writing .pyc files and buffer stdout/stderr for clean container logs
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# Install dependencies first so Docker reuses this cached layer when only app code changes
COPY requirements.txt ./
RUN pip install --upgrade pip && pip install -r requirements.txt

# Copy Alembic config, migrations, application code, and helper scripts
COPY alembic.ini ./
COPY alembic ./alembic
COPY app ./app
COPY scripts ./scripts

# Run as a non-root user (container security best practice)
RUN adduser --disabled-password --gecos "" appuser \
    && chown -R appuser:appuser /app
USER appuser

EXPOSE 8000

# Container healthcheck using Python stdlib (no extra curl/wget binary required)
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=3)" || exit 1

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
