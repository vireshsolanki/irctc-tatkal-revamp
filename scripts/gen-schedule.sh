#!/usr/bin/env bash
# Regenerates the scheduled_actions cron block in
# infra/terraform/envs/prod/60-compute/test.auto.tfvars so the pre-warm
# scale-up and post-window scale-down fire for real during THIS test
# session, instead of trusting the resource exists without ever seeing it
# actually execute. Run this shortly before `terraform apply` on 60-compute
# during Stage 1/Stage 2 of the load-test plan.
#
# Usage: scripts/gen-schedule.sh [lead-minutes] [window-minutes]
#   lead-minutes   minutes from now until scale-up fires (default 8)
#   window-minutes duration of the scale-up window (default 90, matching the
#                  real 10:00-11:30 IST Tatkal window)
set -euo pipefail

LEAD_MIN="${1:-8}"
WINDOW_MIN="${2:-90}"

scale_up=$(date -u -d "+${LEAD_MIN} minutes" +"%M %H %d %m ? %Y")
scale_down=$(date -u -d "+$((LEAD_MIN + WINDOW_MIN)) minutes" +"%M %H %d %m ? %Y")

TFVARS="$(dirname "$0")/../infra/terraform/envs/prod/60-compute/test.auto.tfvars"

python3 - "$TFVARS" "$scale_up" "$scale_down" <<'PY'
import re, sys
path, scale_up, scale_down = sys.argv[1:4]
with open(path) as f:
    content = f.read()
content = re.sub(
    r'schedule\s*=\s*"cron\([^)]*\)"([^\n]*\n\s*min_capacity = 10)',
    f'schedule     = "cron({scale_up})"' + r'\1',
    content,
)
content = re.sub(
    r'schedule\s*=\s*"cron\([^)]*\)"([^\n]*\n\s*min_capacity = 2)',
    f'schedule     = "cron({scale_down})"' + r'\1',
    content,
)
with open(path, 'w') as f:
    f.write(content)
PY

echo "window-scale-up:   cron($scale_up)"
echo "window-scale-down: cron($scale_down)"
