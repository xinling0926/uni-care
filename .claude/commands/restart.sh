#!/bin/bash
set -e

echo "=== Stopping existing processes ==="
pkill -f "uvicorn app.main:app" 2>/dev/null && echo "Backend stopped" || echo "Backend was not running"
pkill -f "next dev"             2>/dev/null && echo "Frontend stopped" || echo "Frontend was not running"
sleep 1

PROJECT_ROOT="${CLAUDE_PROJECT_DIR:-$(cd "$(dirname "$0")/../.." && pwd)}"

echo ""
echo "=== Starting backend ==="
cd "$PROJECT_ROOT/backend"
uvicorn app.main:app --reload --port 8000 > /tmp/unicare_backend.log 2>&1 &
echo "Backend PID: $!"

echo ""
echo "=== Starting frontend ==="
cd "$PROJECT_ROOT/frontend"
npm run dev > /tmp/unicare_frontend.log 2>&1 &
echo "Frontend PID: $!"

echo ""
echo "=== Waiting for services to start ==="
sleep 6

BACKEND_STATUS=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:8000/docs)
FRONTEND_STATUS=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000)

echo "Backend  http://localhost:8000/docs → HTTP $BACKEND_STATUS"
echo "Frontend http://localhost:3000      → HTTP $FRONTEND_STATUS"

if [ "$BACKEND_STATUS" = "200" ] || [ "$BACKEND_STATUS" = "301" ]; then
  echo "Backend  OK"
else
  echo "Backend  FAILED — check /tmp/unicare_backend.log"
fi

if [ "$FRONTEND_STATUS" = "200" ] || [ "$FRONTEND_STATUS" = "307" ] || [ "$FRONTEND_STATUS" = "308" ]; then
  echo "Frontend OK"
else
  echo "Frontend FAILED — check /tmp/unicare_frontend.log"
fi
