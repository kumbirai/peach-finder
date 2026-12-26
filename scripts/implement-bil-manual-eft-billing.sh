#!/usr/bin/env bash
# Implement billing pack 01 DDDs sequentially with grok-4.7-high by default.
# Usage and verification-plan format: pass --help; see implement_bil_driver.py.
# Creating this driver does not launch application implementation. Real runs
# commit verified stories locally; never push, deploy or activate production.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
exec python3 "$ROOT/scripts/implement_bil_driver.py" "$@"
