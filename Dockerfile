# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim AS ui
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY contracts/bellandur-v1/ /app/contracts/bellandur-v1/
COPY data/processed/sensitivity.json /app/data/processed/
COPY frontend/ ./
RUN npm run build && test -s dist/index.html && test -s dist/basemap/buildings.geojson

FROM python:3.12-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PORT=8000
WORKDIR /app
COPY requirements.txt ./
RUN python -m pip install --no-cache-dir -r requirements.txt && python -m pip check
COPY backend/ backend/
COPY contracts/ contracts/
COPY data/processed/ data/processed/
RUN sha256sum -c <<'HASHES'
b620dec1dff983bf8616f5a1c816147ca3f8740989462ba7083d4d8303a43aaa  data/processed/bellandur.json
a5bd9ee87afe4e0b3e755aa77eeab42a61772ed2b8d81d035a2e14bc8923ea45  data/processed/emergency-sites.json
1bb91a0c0edd9e05b5fe9efc0eb6a820893676e6411edfd60424142a4835adaf  data/processed/healthcare-reference.geojson
f324698ab5587ce3663ae565673dcf843aa7b4f861944be135142dc807a619a6  data/processed/network.json
9912d6c2b2d71d6fc67e2b3d074028c97f7dc4a78327dd7d92d3d091a10bba2a  data/processed/sensitivity.json
HASHES
COPY --from=ui /app/frontend/dist/ frontend/dist/
USER 10001:10001
RUN python -c "from backend.main import app; assert any(r.name == 'dashboard' for r in app.routes)"
EXPOSE 8000
CMD ["sh", "-c", "exec python -m uvicorn backend.main:app --host 0.0.0.0 --port \"$PORT\" --workers 1"]
