#!/bin/bash
# Starts the Ashwin desk device on a Raspberry Pi: the Next.js frontend on 127.0.0.1, then Chromium in kiosk mode.
# Run from the desktop session (labwc autostart), not over SSH, so Chromium can reach the display.
set -u

FRONTEND_DIR="${ASHWIN_FRONTEND_DIR:-$HOME/ashwin-frontend}"
NODE_BIN="${ASHWIN_NODE_BIN:-$HOME/miniforge3/envs/node/bin}"
PORT="${ASHWIN_PORT:-3000}"
KIOSK_PATH="${ASHWIN_KIOSK_PATH:-/device}"
LOG="${ASHWIN_LOG:-$HOME/ashwin-frontend.log}"
URL="http://127.0.0.1:${PORT}"

export PATH="$NODE_BIN:$PATH"
# Turns on the kiosk-only Wi-Fi settings API (/api/wifi), which drives nmcli on this device.
export KIOSK_WIFI=1

cd "$FRONTEND_DIR" || { echo "No frontend at $FRONTEND_DIR" >&2; exit 1; }

if ! curl -sf "$URL" >/dev/null; then
  nohup npm run start -- -H 127.0.0.1 -p "$PORT" >"$LOG" 2>&1 &
fi

for _ in $(seq 1 60); do
  curl -sf "$URL" >/dev/null && break
  sleep 1
done

# --use-fake-ui-for-media-stream grants the microphone without a prompt (push-to-talk needs it),
# --autoplay-policy lets Ashwin speak without anyone tapping the screen first.
exec chromium --kiosk --noerrdialogs --disable-infobars --no-first-run --disable-session-crashed-bubble \
  --use-fake-ui-for-media-stream --autoplay-policy=no-user-gesture-required \
  --user-data-dir="$HOME/.ashwin-chromium" --ozone-platform=wayland --password-store=basic \
  --overscroll-history-navigation=0 --disable-pinch "http://localhost:${PORT}${KIOSK_PATH}"
