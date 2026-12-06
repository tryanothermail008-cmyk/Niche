#!/usr/bin/env bash
# ITECH TaxOps autopilot — intended for cron on a machine that stays up.
# Suggested crontab (07:30 WAT daily):
#   30 6 * * * cd /path/to/Niche && agent-ops/scripts/autopilot.sh >> agent-ops/logs/cron.log 2>&1
# Kill switch: touch agent-ops/.autopilot-kill  (remove the file to re-enable sending)
set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
mkdir -p agent-ops/logs
echo "=== autopilot $(date -u +%Y-%m-%dT%H:%M:%SZ) ==="
node agent-ops/src/cli.mjs autopilot "$@"
code=$?
echo "=== exit $code ==="
exit $code
