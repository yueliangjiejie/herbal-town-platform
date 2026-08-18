#!/usr/bin/env bash
set -euo pipefail

# 本草药膳小镇 — 统一开发环境启动脚本
# 用法: ./dev.sh start|stop|status|logs

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
PID_DIR="$ROOT_DIR/.dev-pids"
LOG_DIR="$ROOT_DIR/.dev-logs"
PYTHON="${PYTHON:-/Users/yguyg/.workbuddy/binaries/python/envs/tcm-backend/bin/python3}"
NODE_BIN="${NODE_BIN:-/Users/yguyg/.workbuddy/binaries/node/versions/22.22.2/bin}"
NPM="$NODE_BIN/npm"
NPX="$NODE_BIN/npx"

mkdir -p "$PID_DIR" "$LOG_DIR"

# 端口定义
PORT_API=8000       # FastAPI 后端
PORT_CLINIC=5173    # Vue 医馆前端
PORT_TOWN=5174      # AI Town 前端 (Vite)
PORT_CANVAS=8099    # Canvas 漫游 (静态)
PORT_OLLAMA=11434   # Ollama
PORT_CONVEX=3210    # Convex 实时后端 (Docker)
PORT_PREVIEW=8088   # 本机生产等价预览 (Caddy)
PREVIEW_ORIGIN="http://127.0.0.1:$PORT_PREVIEW"

check_port() {
  local port=$1 name=$2
  if curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$port/" 2>/dev/null | grep -qE '^[2345]'; then
    echo "  ✓ $name (:$port) — 运行中"
    return 0
  else
    echo "  ✗ $name (:$port) — 未响应"
    return 1
  fi
}

check_ollama() {
  if curl -s http://127.0.0.1:$PORT_OLLAMA/api/version 2>/dev/null | grep -q version; then
    local models
    models=$(curl -s http://127.0.0.1:$PORT_OLLAMA/api/tags 2>/dev/null | "$PYTHON" -c "import sys,json; d=json.load(sys.stdin); print(len(d.get('models',[])))" 2>/dev/null || echo "0")
    echo "  ✓ Ollama (:$PORT_OLLAMA) — 运行中, $models 个模型"
  else
    echo "  ✗ Ollama (:$PORT_OLLAMA) — 未运行 (NPC对话将降级为知识库回退)"
  fi
}

cmd_start() {
  echo "🚀 启动本草药膳小镇开发环境..."
  echo ""

  # 1. FastAPI 后端
  if [ -f "$PID_DIR/api.pid" ] && kill -0 "$(cat "$PID_DIR/api.pid")" 2>/dev/null; then
    echo "  ℹ FastAPI 已在运行"
  else
    echo "  → 启动 FastAPI 后端 (:$PORT_API)..."
    cd "$ROOT_DIR/clinic/backend"
    "$PYTHON" -c "from app.seed import seed; seed()" 2>/dev/null || true
    "$PYTHON" -m uvicorn app.main:app --host 0.0.0.0 --port "$PORT_API" > "$LOG_DIR/api.log" 2>&1 &
    echo $! > "$PID_DIR/api.pid"
    sleep 2
  fi

  # 2. Vue 医馆前端
  if [ -f "$PID_DIR/clinic.pid" ] && kill -0 "$(cat "$PID_DIR/clinic.pid")" 2>/dev/null; then
    echo "  ℹ Vue 医馆已在运行"
  else
    echo "  → 启动 Vue 医馆前端 (:$PORT_CLINIC)..."
    cd "$ROOT_DIR/clinic/frontend"
    "$NPM" run dev -- --port "$PORT_CLINIC" > "$LOG_DIR/clinic.log" 2>&1 &
    echo $! > "$PID_DIR/clinic.pid"
    sleep 1
  fi

  # 3. Canvas 漫游 (静态)
  if [ -f "$PID_DIR/canvas.pid" ] && kill -0 "$(cat "$PID_DIR/canvas.pid")" 2>/dev/null; then
    echo "  ℹ Canvas 漫游已在运行"
  else
    echo "  → 启动 Canvas 漫游 (:$PORT_CANVAS)..."
    cd "$ROOT_DIR/ai-town/public/canvas-town"
    "$PYTHON" -m http.server "$PORT_CANVAS" > "$LOG_DIR/canvas.log" 2>&1 &
    echo $! > "$PID_DIR/canvas.pid"
    sleep 1
  fi

  echo ""
  sleep 3
  cmd_status
}

cmd_preview() {
  echo "🏙️ 启动本机生产等价预览 (http://127.0.0.1:$PORT_PREVIEW)..."
  echo ""

  if ! command -v caddy >/dev/null 2>&1; then
    echo "  ✗ 未找到 caddy，请先安装: brew install caddy"
    exit 1
  fi
  if [ ! -d "$ROOT_DIR/ai-town/dist" ] || [ ! -d "$ROOT_DIR/clinic/frontend/dist" ]; then
    echo "  ✗ 缺少构建产物，请先执行: ./deployment/build-production.sh"
    exit 1
  fi

  # 1. FastAPI 后端：预览模式必须注入 CLINIC_FRONTEND_URL，
  #    否则小镇"进入经方医馆"的一次性票据会错误跳回 127.0.0.1:3000。
  if [ -f "$PID_DIR/api.pid" ] && kill -0 "$(cat "$PID_DIR/api.pid")" 2>/dev/null; then
    echo "  → 重启 FastAPI 以注入 CLINIC_FRONTEND_URL=$PREVIEW_ORIGIN ..."
    kill "$(cat "$PID_DIR/api.pid")" 2>/dev/null || true
    sleep 1
  fi
  echo "  → 启动 FastAPI 后端 (:$PORT_API, CLINIC_FRONTEND_URL=$PREVIEW_ORIGIN)..."
  cd "$ROOT_DIR/clinic/backend"
  CLINIC_FRONTEND_URL="$PREVIEW_ORIGIN" \
    "$PYTHON" -m uvicorn app.main:app --host 0.0.0.0 --port "$PORT_API" > "$LOG_DIR/api.log" 2>&1 &
  echo $! > "$PID_DIR/api.pid"
  sleep 2

  # 2. Convex 实时后端 (Docker)：小镇实时地图/NPC 依赖 127.0.0.1:3210
  if curl -s -o /dev/null "http://127.0.0.1:$PORT_CONVEX/version" 2>/dev/null; then
    echo "  ✓ Convex (:$PORT_CONVEX) — 运行中"
  elif command -v docker >/dev/null 2>&1 && docker start ai-town-backend-1 >/dev/null 2>&1; then
    echo "  → 已启动 Convex 容器 ai-town-backend-1 (:$PORT_CONVEX)"
    sleep 3
  else
    echo "  ⚠ Convex (:$PORT_CONVEX) 不可用；实时小镇/NPC 对话将无法加载"
    echo "    提示: colima start && docker start ai-town-backend-1"
  fi

  # 3. Caddy 网关
  if [ -f "$PID_DIR/caddy.pid" ] && kill -0 "$(cat "$PID_DIR/caddy.pid")" 2>/dev/null; then
    echo "  ℹ Caddy 预览网关已在运行"
  else
    echo "  → 启动 Caddy 预览网关 (:$PORT_PREVIEW)..."
    cd "$ROOT_DIR"
    TOWN_DIST="$ROOT_DIR/ai-town/dist" \
      CLINIC_DIST="$ROOT_DIR/clinic/frontend/dist" \
      TCM_API_UPSTREAM="http://127.0.0.1:$PORT_API" \
      caddy run --config deployment/Caddyfile.local --adapter caddyfile > "$LOG_DIR/caddy-local.log" 2>&1 &
    echo $! > "$PID_DIR/caddy.pid"
    sleep 2
  fi

  echo ""
  sleep 1
  cmd_status
}

cmd_stop() {
  echo "🛑 停止开发环境..."
  for name in api clinic canvas caddy; do
    if [ -f "$PID_DIR/$name.pid" ]; then
      local pid
      pid=$(cat "$PID_DIR/$name.pid")
      if kill -0 "$pid" 2>/dev/null; then
        kill "$pid" 2>/dev/null || true
        echo "  ✓ 停止 $name (PID $pid)"
      fi
      rm -f "$PID_DIR/$name.pid"
    fi
  done
  echo ""
}

cmd_status() {
  echo "📊 服务状态:"
  echo ""
  check_port $PORT_API "FastAPI 后端" || true
  check_port $PORT_CLINIC "Vue 医馆前端" || true
  check_port $PORT_CANVAS "Canvas 漫游" || true
  check_port $PORT_CONVEX "Convex 实时后端" || true
  check_port $PORT_PREVIEW "Caddy 预览网关" || true
  check_ollama
  echo ""
  echo "🔗 入口地址:"
  echo "  本机生产等价预览:  http://127.0.0.1:$PORT_PREVIEW/  (./dev.sh preview)"
  echo "  小镇漫游:  http://127.0.0.1:$PORT_CANVAS/"
  echo "  医馆前端:  http://127.0.0.1:$PORT_CLINIC/"
  echo "  API 网关:  http://127.0.0.1:$PORT_API/health"
  echo ""
}

cmd_logs() {
  local name=${1:-api}
  local log_file="$LOG_DIR/$name.log"
  if [ -f "$log_file" ]; then
    tail -50 "$log_file"
  else
    echo "无 $name 日志文件。可用: api, clinic, canvas, caddy-local"
  fi
}

case "${1:-}" in
  start)  cmd_start ;;
  preview) cmd_preview ;;
  stop)   cmd_stop ;;
  status) cmd_status ;;
  logs)   cmd_logs "${2:-}" ;;
  *)      echo "用法: $0 {start|preview|stop|status|logs [name]}"; exit 1 ;;
esac
