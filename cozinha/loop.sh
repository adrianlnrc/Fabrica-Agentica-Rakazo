#!/usr/bin/env bash
# Roda o Chef em loop (modo teste no Mac, no lugar do systemd timer). Pare criando $BASE/PARAR_LOOP.
# Merges rodam a cada volta; issues rodam em segundo plano (a trava evita duas rodadas de issues juntas).
INTERVALO="${INTERVALO:-60}"; BIN="$(cd "$(dirname "$0")" && pwd)"
export BASE="${BASE:-$HOME/cozinha}"
while [ ! -f "$BASE/PARAR_LOOP" ]; do
  "$BIN/chef.sh" merges || echo "$(date '+%F %T') merges saiu com erro $?"
  "$BIN/chef.sh" issues >> "$BASE/loop.log" 2>&1 &
  sleep "$INTERVALO"
done
wait
