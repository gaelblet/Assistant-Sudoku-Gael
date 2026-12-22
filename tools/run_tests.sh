#!/usr/bin/env bash
# Tests de l'exporteur de fixtures (Python 3.12, durée ≈ 2 min : trois exports réels).
set -euo pipefail
cd "$(dirname "$0")"
PYTHONDONTWRITEBYTECODE=1 exec python3 -m unittest discover -s tests -t . "$@"
