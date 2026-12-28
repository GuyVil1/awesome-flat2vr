#!/usr/bin/env bash
# Cron entry point (Daemon card SC-6488). The Daemon cron runner kills a command after 25 min
# (exit 124), and a full run can take longer (killed 2026-12-24/25/26/28, SC-8553). Start
# daily.sh in its own session so it outlives that limit; the card then only sees "started".
# Failures still alert: run.mjs pings Healthchecks /fail (check flat2vr-discovery), and a run
# that never finishes leaves the check DOWN after its grace. Log: ~/.local/state/flat2vr-bot/daily.log
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
state="$HOME/.local/state/flat2vr-bot"
mkdir -p "$state"
{ echo; echo "== $(date -u +%FT%TZ) daily-detached start"; } >>"$state/daily.log"
setsid -f "$here/daily.sh" "$@" >>"$state/daily.log" 2>&1 </dev/null
echo "started daily.sh detached; log: $state/daily.log"
