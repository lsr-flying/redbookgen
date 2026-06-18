#!/bin/bash

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "============================================"
echo "  小红书博客生成器 - 启动脚本"
echo "============================================"

# Kill any lingering processes on our ports
lsof -ti tcp:3001 | xargs kill -9 2>/dev/null
lsof -ti tcp:5173 -ti tcp:5174 | xargs kill -9 2>/dev/null

# Check .env
if ! grep -q "sk-" "$PROJECT_DIR/backend/.env" 2>/dev/null; then
  echo ""
  echo "⚠️  请先在 backend/.env 中配置 DEEPSEEK_API_KEY"
  echo "   格式: DEEPSEEK_API_KEY=sk-你的key"
  echo ""
  read -p "按 Enter 继续..."
fi

# Start backend
echo ""
echo "📦 启动后端服务..."
cd "$PROJECT_DIR/backend"
npm run dev &
BACKEND_PID=$!

# Start frontend
echo "📦 启动前端服务..."
cd "$PROJECT_DIR/frontend"
npm start &
FRONTEND_PID=$!

echo ""
echo "============================================"
echo "  ✅ 后端: http://localhost:3001"
echo "  ✅ 前端: http://localhost:5173"
echo "============================================"
echo ""
echo "按 Ctrl+C 停止所有服务"

trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; exit 0" SIGINT SIGTERM

wait
