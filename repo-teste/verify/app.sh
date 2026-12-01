#!/usr/bin/env bash
# Sobe, checa e derruba a Loja Mini. Uso: verify/app.sh start|doctor|stop [porta]
set -u
PORT="${2:-8765}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PIDFILE="$ROOT/verify/.app.pid"
case "${1:-}" in
  start)
    "$0" stop "$PORT" >/dev/null 2>&1
    if curl -fsS "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1; then
      echo "FALHOU: a porta $PORT já está ocupada por outro processo (PID $(lsof -tiTCP:$PORT -sTCP:LISTEN 2>/dev/null | tr '\n' ' ')). Use outra porta: verify/app.sh start 8766"; exit 1
    fi
    (cd "$ROOT" && nohup python3 server.py --port "$PORT" >"$ROOT/verify/.app.log" 2>&1 & echo $! >"$PIDFILE")
    for _ in $(seq 1 100); do
      curl -fsS "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1 && { echo "OK http://127.0.0.1:$PORT"; exit 0; }
      sleep 0.1
    done
    echo "FALHOU ao subir. Log:"; tail -20 "$ROOT/verify/.app.log"; exit 1 ;;
  doctor)
    curl -fsS "http://127.0.0.1:$PORT/api/health" && echo && curl -fsS "http://127.0.0.1:$PORT/api/products" | head -c 300 && echo ;;
  stop)
    [ -f "$PIDFILE" ] && kill "$(cat "$PIDFILE")" 2>/dev/null; rm -f "$PIDFILE"
    # No macOS o python3 pode rodar num processo filho: derruba também quem escuta a porta com server.py.
    for pid in $(lsof -tiTCP:"$PORT" -sTCP:LISTEN 2>/dev/null); do
      ps -o command= -p "$pid" | grep -q "server.py" && kill "$pid" 2>/dev/null
    done
    echo "parado" ;;
  *) echo "uso: verify/app.sh start|doctor|stop [porta]"; exit 2 ;;
esac
