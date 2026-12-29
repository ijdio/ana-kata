#!/usr/bin/env bash
# Ana Kata launcher for SteamOS (Game Mode or Desktop Mode).
# Serves the installed build on a private localhost port and opens it full screen in Chrome (Flatpak)
# in kiosk mode with its own profile. Exits, and stops the server, when Chrome closes or Steam sends TERM.
#
#   ANA_KATA_PARAMS="seed=3&hud=1"   extra URL parameters (or pass as the first argument)
#   ANA_KATA_DEBUG=9222              open Chrome's remote-debugging port (127.0.0.1 only)
# Log: ~/.local/state/ana-kata/launch.log
set -euo pipefail

HERE="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"
WEB="$HERE/web"
EXTRA="${1:-${ANA_KATA_PARAMS:-}}"
LOG="${XDG_STATE_HOME:-$HOME/.local/state}/ana-kata/launch.log"
mkdir -p "$(dirname "$LOG")"
exec >>"$LOG" 2>&1
echo "=== $(date -Is) launch, params='$EXTRA' debug='${ANA_KATA_DEBUG:-}'"

[ -f "$WEB/index.html" ] || { echo "missing $WEB/index.html"; exit 1; }

BROWSER=()
PROFILE_BASE=""
# --filesystem=/run/udev:ro: without it the Flatpak's Gamepad API sees no controller (verified on a Legion Go 2).
if flatpak info com.google.Chrome >/dev/null 2>&1; then
  BROWSER=(flatpak run --filesystem=/run/udev:ro com.google.Chrome)
  PROFILE_BASE="$HOME/.var/app/com.google.Chrome"
elif flatpak info org.chromium.Chromium >/dev/null 2>&1; then
  BROWSER=(flatpak run --filesystem=/run/udev:ro org.chromium.Chromium)
  PROFILE_BASE="$HOME/.var/app/org.chromium.Chromium"
elif command -v google-chrome >/dev/null 2>&1; then
  BROWSER=(google-chrome); PROFILE_BASE="$HOME/.local/share"
elif command -v chromium >/dev/null 2>&1; then
  BROWSER=(chromium); PROFILE_BASE="$HOME/.local/share"
else
  echo "No Chrome or Chromium found. Install Google Chrome (Flatpak) in Desktop Mode."
  exit 1
fi
# Separate profile: our flags always apply even if Chrome is already open; localStorage persists.
PROFILE="$PROFILE_BASE/ana-kata-profile"
mkdir -p "$PROFILE"

PORTFILE="$(mktemp)"
python3 "$HERE/serve.py" "$WEB" "$(dirname "$LOG")/reports.jsonl" >"$PORTFILE" 2>/dev/null &
SERVER=$!
# Steam's "Exit game" sends TERM here; `flatpak run` does not forward it, so end Chrome by its profile dir.
stop_browser() {
  local pids; pids=$(pgrep -f -- "--user-data-dir=$PROFILE" | tr '\n' ' ' || true)
  [ -n "$pids" ] || return 0
  echo "stopping browser: $pids"
  kill -TERM $pids 2>/dev/null || true
  for _ in $(seq 1 50); do pgrep -f -- "--user-data-dir=$PROFILE" >/dev/null || return 0; sleep 0.1; done
  echo "browser ignored TERM; killing"; pkill -KILL -f -- "--user-data-dir=$PROFILE" || true
}
cleanup() { stop_browser; kill "$SERVER" 2>/dev/null || true; rm -f "$PORTFILE"; echo "=== $(date -Is) exit"; }
trap cleanup EXIT
trap 'trap "" INT TERM HUP; echo "signal: stopping"; exit 0' INT TERM HUP
for _ in $(seq 1 50); do [ -s "$PORTFILE" ] && break; sleep 0.1; done
PORT="$(head -n1 "$PORTFILE")"
[ -n "$PORT" ] || { echo "local server did not start"; exit 1; }

URL="http://127.0.0.1:$PORT/index.html?kiosk=1${EXTRA:+&$EXTRA}"
echo "browser: ${BROWSER[*]}  url: $URL"

# Keep the screen awake and the device from sleeping while it plays.
INHIBIT=()
if command -v systemd-inhibit >/dev/null && systemd-inhibit --what=sleep:idle --who=ana-kata --why=probe true 2>/dev/null; then
  INHIBIT=(systemd-inhibit --what=sleep:idle --who=ana-kata --why="Ana Kata playing")
fi

DEBUG=()
[ -n "${ANA_KATA_DEBUG:-}" ] && DEBUG=(--remote-debugging-port="$ANA_KATA_DEBUG" --remote-allow-origins='*')

# The update flags matter: an outdated Flatpak Chrome shows a "Can't update Chrome" bubble that steals
# gamescope focus. WebGL2 needs no special GPU flags (ANGLE/GL is the default).
"${INHIBIT[@]}" "${BROWSER[@]}" \
  --user-data-dir="$PROFILE" \
  --app="$URL" --kiosk --start-fullscreen \
  --autoplay-policy=no-user-gesture-required \
  --no-first-run --no-default-browser-check --noerrdialogs --disable-session-crashed-bubble \
  --disable-translate --password-store=basic --hide-crash-restore-bubble \
  --check-for-update-interval=31536000 --disable-component-update --disable-background-networking \
  "${DEBUG[@]}" \
  &
CHILD=$!
wait "$CHILD" || echo "browser exited with $?"
