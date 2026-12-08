#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

SSH_JUMP="${SSH_JUMP:-p1}"
SSH_TARGET="${SSH_TARGET:-root@103.102.146.197}"
REMOTE_DIR="${REMOTE_DIR:-/home/neuxbane/prod/ai.uajy.ac.id}"
CONTAINER="${CONTAINER:-ai-uajy}"

echo "[1/4] Verifying local build (tsc -b && vite build)..."
npm run build

echo "[2/4] Syncing project files to ${SSH_TARGET}:${REMOTE_DIR}..."
tar -czf - \
  Dockerfile \
  docker-compose.yml \
  .dockerignore \
  index.html \
  package.json \
  package-lock.json \
  tsconfig.json \
  tsconfig.app.json \
  tsconfig.node.json \
  vite.config.ts \
  server.ts \
  public \
  src \
  server \
  | ssh -J "$SSH_JUMP" "$SSH_TARGET" "mkdir -p '$REMOTE_DIR' && tar -xzf - -C '$REMOTE_DIR'"

echo "[3/4] Rebuilding and restarting ${CONTAINER} via docker compose..."
ssh -J "$SSH_JUMP" "$SSH_TARGET" "cd '$REMOTE_DIR' && docker compose up -d --build"

echo "[4/4] Verifying live Express + WebSocket + UI endpoints..."
sleep 2
ssh -J "$SSH_JUMP" "$SSH_TARGET" "docker exec '$CONTAINER' node -e \"Promise.all([fetch('http://127.0.0.1:5173/').then(r=>r.text()), fetch('http://127.0.0.1:5173/api/gemini/config').then(r=>r.text())]).then(([h,c])=>{console.log('HTML:', (h.match(/index-[^\\\"]+\\.js/)||['none'])[0]); console.log('CONFIG:', c);})\""
