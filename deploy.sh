#!/bin/bash
set -euo pipefail

echo "=== Music Platform Deploy ==="

# Pull latest code
echo "[1/5] Pulling latest code..."
git pull origin main

# Check for .env
if [ ! -f .env ]; then
  echo "ERROR: .env file not found. Copy .env.production.template to .env and fill in values."
  exit 1
fi

# Build containers
echo "[2/5] Building containers..."
docker compose build

# Run migrations if alembic is configured
echo "[3/5] Running migrations..."
if [ -f alembic.ini ]; then
  docker compose run --rm backend alembic upgrade head
else
  echo "  No alembic.ini found, skipping migrations."
fi

# Start/restart services
echo "[4/5] Starting services..."
docker compose up -d

# Show status
echo "[5/5] Status:"
docker compose ps

echo ""
echo "=== Deploy complete ==="
echo "Site should be live at https://$(grep DOMAIN .env | cut -d= -f2)"
