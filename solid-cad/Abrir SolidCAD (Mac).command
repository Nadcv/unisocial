#!/bin/bash
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Falta o Node.js. Instale a versão LTS em https://nodejs.org e volte a abrir este ficheiro."
  read -r -p "Enter para fechar"
  exit 1
fi
exec node scripts/iniciar.mjs "$@"
