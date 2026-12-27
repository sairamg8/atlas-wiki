#!/usr/bin/env bash
# Run once in the checkout which should receive updates.
set -euo pipefail
root=$(git rev-parse --show-toplevel)
units="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
mkdir -p "$units"
cat > "$units/atlas-upstream.service" <<UNIT
[Unit]
Description=Check for a newer AFFiNE release (dry run only)
[Service]
Type=oneshot
WorkingDirectory=$root
ExecStart=/usr/bin/bash tools/atlas/scheduled.sh
TimeoutStartSec=2h
Nice=10
UNIT
cat > "$units/atlas-upstream.timer" <<'UNIT'
[Unit]
Description=Daily AFFiNE release check
[Timer]
OnCalendar=*-*-* 09:00:00
Persistent=true
[Install]
WantedBy=timers.target
UNIT
systemctl --user daemon-reload
systemctl --user enable --now atlas-upstream.timer
systemctl --user list-timers atlas-upstream.timer
