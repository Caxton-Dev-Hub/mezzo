#!/bin/bash

# Start all dev services in one command
# Usage: ./start-dev.sh

set -e

echo "🚀 Starting Mezzo dev environment..."

# Start Docker containers (databases)
echo "📦 Starting Docker containers (PostgreSQL, Redis, MinIO)..."
docker compose up postgres redis minio -d

# Wait for containers to be ready
sleep 2

echo "✅ Docker containers started"

# Start API dev server
echo "🔵 Starting API (port 3000)..."
cd /home/user/Desktop/projects/mezzo/apps/api
npm run start:dev &
API_PID=$!

# Start Web dev server
echo "🟢 Starting Web (port 3001)..."
cd /home/user/Desktop/projects/mezzo/apps/web
npm run dev &
WEB_PID=$!

# Start Charge dev server
echo "🟡 Starting Charge (port 3002)..."
cd /home/user/Desktop/projects/mezzo/apps/charge
npm run dev &
CHARGE_PID=$!

echo ""
echo "✨ All services started!"
echo ""
echo "📍 Endpoints:"
echo "   API:    http://localhost:3000"
echo "   Web:    http://localhost:3001"
echo "   Charge: http://localhost:3002"
echo ""
echo "Press Ctrl+C to stop all services..."
echo ""

# Wait for all processes
wait $API_PID $WEB_PID $CHARGE_PID

echo "All services stopped."
