# ==============================================================================
# Travel Monitor 2.0 Multi-Stage Dockerfile
# Stage 1: Build React TypeScript Frontend
# Stage 2: Production Python FastAPI + Chromium Web Scraper Runtime
# ==============================================================================

# ----------------- Stage 1: Frontend Build -----------------
FROM node:20-alpine AS frontend-builder
WORKDIR /build

COPY frontend/package*.json ./
RUN npm ci

COPY frontend/ ./
RUN npm run build

# ----------------- Stage 2: Production App -----------------
FROM python:3.11-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8080

# Install minimal runtime tools (Playwright Chromium runs in GitHub Actions cron, not in web container)
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    git \
    && rm -rf /var/lib/apt/lists/*

# Install Python dependencies
COPY backend/requirements.txt /app/backend/
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r /app/backend/requirements.txt

# Copy compressed SQLite fallback (unpacked lazily on boot ONLY when SQLite is configured)
COPY travel_monitor_v2.db.gz.* /app/

# Copy Backend, Scripts, and Built Frontend Assets before volatile hourly site/ rebuilds
COPY backend /app/backend
COPY scripts /app/scripts
COPY --from=frontend-builder /build/dist /app/frontend/dist
COPY site /app/site

EXPOSE 8080

WORKDIR /app/backend
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8080} --workers 1"]

