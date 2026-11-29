#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND_HOST="${BACKEND_HOST:-127.0.0.1}"
BACKEND_PORT="${BACKEND_PORT:-8000}"
FRONTEND_HOST="${FRONTEND_HOST:-127.0.0.1}"
FRONTEND_PORT="${FRONTEND_PORT:-3000}"

# Load optional .env from repository root
if [[ -f "${ROOT_DIR}/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "${ROOT_DIR}/.env"
  set +a
fi

for bin in uv bun; do
  if ! command -v "${bin}" >/dev/null 2>&1; then
    echo "Error: '${bin}' is required but not found in PATH." >&2
    exit 1
  fi
done

BACKEND_PID=""
FRONTEND_PID=""

cleanup() {
  local exit_code=$?
  trap - INT TERM EXIT
  echo ""
  echo "Shutting down RehaBridge stack..."
  if [[ -n "${FRONTEND_PID}" ]] && kill -0 "${FRONTEND_PID}" 2>/dev/null; then
    kill "${FRONTEND_PID}" 2>/dev/null || true
    wait "${FRONTEND_PID}" 2>/dev/null || true
  fi
  if [[ -n "${BACKEND_PID}" ]] && kill -0 "${BACKEND_PID}" 2>/dev/null; then
    kill "${BACKEND_PID}" 2>/dev/null || true
    wait "${BACKEND_PID}" 2>/dev/null || true
  fi
  exit "${exit_code}"
}
trap cleanup INT TERM EXIT

echo "Starting FastAPI backend on http://${BACKEND_HOST}:${BACKEND_PORT} ..."
(
  cd "${ROOT_DIR}/backend"
  exec uv run uvicorn app.main:app --reload --host "${BACKEND_HOST}" --port "${BACKEND_PORT}"
) &
BACKEND_PID=$!

# Wait for backend health endpoint before starting frontend (bypass any HTTP proxy for localhost)
HEALTH_URL="http://${BACKEND_HOST}:${BACKEND_PORT}/api/health"
for _ in $(seq 1 30); do
  if ! kill -0 "${BACKEND_PID}" 2>/dev/null; then
    echo "Error: Backend exited unexpectedly." >&2
    exit 1
  fi
  if curl --noproxy '*' -fsS --max-time 1 "${HEALTH_URL}" >/dev/null 2>&1; then
    break
  fi
  sleep 0.5
done

echo "Starting Next.js frontend on http://${FRONTEND_HOST}:${FRONTEND_PORT} ..."
(
  cd "${ROOT_DIR}/frontend"
  export INTERNAL_API_URL="http://${BACKEND_HOST}:${BACKEND_PORT}"
  export NEXT_PUBLIC_API_URL="http://${BACKEND_HOST}:${BACKEND_PORT}"
  exec bunx next dev -H "${FRONTEND_HOST}" -p "${FRONTEND_PORT}"
) &
FRONTEND_PID=$!

echo ""
echo "RehaBridge stack is running:"
echo "  Frontend UI : http://${FRONTEND_HOST}:${FRONTEND_PORT}"
echo "  Product Docs: http://${FRONTEND_HOST}:${FRONTEND_PORT}/docs"
echo "  FastAPI Docs: http://${BACKEND_HOST}:${BACKEND_PORT}/docs"
echo "  API Health  : ${HEALTH_URL}"
echo ""
echo "Press Ctrl+C to stop both services."

wait -n "${BACKEND_PID}" "${FRONTEND_PID}"
