#!/usr/bin/env bash
# CI determinístico local (o mesmo que o GitHub Actions roda). Vermelho aqui = nada segue.
set -euo pipefail
cd "$(dirname "$0")/.."
python3 -m py_compile server.py
python3 -m unittest discover -s tests -q
for f in static/*.js verify/*.mjs; do node --check "$f"; done
if grep -rInE "(ghp_|github_pat_|sk-ant-|AKIA[0-9A-Z]{16})" --exclude-dir=.git --exclude=check.sh . ; then echo "segredo no repositório"; exit 1; fi
echo "check ok"
