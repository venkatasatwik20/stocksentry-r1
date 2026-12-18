# STOCKSENTRY API for Render (the frontend is deployed separately on Vercel).
# Build from the repository root:  docker build -f FULL_CODE/deploy/Dockerfile .
# Build the derived data from the verified public pack rather than committing it.
FROM python:3.12-slim AS bundle
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/*
COPY FULL_CODE/detector/requirements.txt FULL_CODE/detector/requirements.txt
RUN pip install --no-cache-dir -r FULL_CODE/detector/requirements.txt
COPY FULL_CODE/detector FULL_CODE/detector
RUN python FULL_CODE/detector/tools/fetch_pack.py \
    && python FULL_CODE/detector/run_pipeline.py \
    && python FULL_CODE/detector/tools/build_bundle.py

FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app/FULL_CODE/backend
COPY FULL_CODE/backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY FULL_CODE/backend/ ./
COPY --from=bundle /app/FULL_CODE/backend/r1_bundle ./r1_bundle
# Tests are not needed at runtime. Build the database from the R1 serving bundle now,
# so the server starts in seconds with the data in place (no load at start-up).
RUN rm -rf tests \
    && STOCKSENTRY_ENV=test STOCKSENTRY_SEED_DEMO=false python -m app.services.r1_bundle

# Run as an unprivileged user that can write only this folder (the SQLite file lives here).
RUN useradd --system --uid 10001 --no-create-home stocksentry \
    && chown -R stocksentry /app/FULL_CODE/backend
USER stocksentry

ENV STOCKSENTRY_ENV=production PORT=8000
EXPOSE 8000
# Rate limits key on the right-most X-Forwarded-For entry, the one Render's proxy adds
# (app/security.py client_key). Uvicorn's own proxy trust stays off: with '*' it took the
# left-most entry, which any client can write.
ENV STOCKSENTRY_PROXY_HOPS=1
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT} --no-proxy-headers --no-server-header"]
