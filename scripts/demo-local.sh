#!/bin/sh
# Disposable local rehearsal. Only the application is bound to a host port.
set -eu
cd "$(dirname "$0")/.."
export DEMO_COOKIE_SECRET DEMO_DB_PASSWORD
DEMO_COOKIE_SECRET=$(openssl rand -hex 32)
DEMO_DB_PASSWORD=$(openssl rand -hex 24)
demo_compose() {
  docker compose -p court-relay-demo -f compose.demo.yml "$@"
}

case "${1:-up}" in
  prepare)
    demo_compose pull db
    demo_compose build web
    echo "Images ready. Run scripts/demo-local.sh up to rehearse."
    exit 0
    ;;
  down)
    demo_compose down
    exit 0
    ;;
  up) ;;
  *) echo "Usage: scripts/demo-local.sh [prepare|up|down]" >&2; exit 2 ;;
esac

existing=$(demo_compose ps --all --quiet)
if [ -n "$existing" ]; then
  demo_compose ps --all
  echo "Existing rehearsal left intact. Run scripts/demo-local.sh down before starting a fresh demo."
  exit 0
fi
demo_compose up --wait --wait-timeout 70 --no-build --pull never
echo "Open http://127.0.0.1:4877 in a fresh browser profile."
echo "Run scripts/demo-local.sh down to discard this rehearsal."
