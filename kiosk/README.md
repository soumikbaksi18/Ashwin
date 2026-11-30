# Raspberry Pi desk device

The Ashwin device screen (`/device`) runs on a Raspberry Pi with a 7" 1024×600 touch screen. It was set up on a Pi 5 with Raspberry Pi OS (Debian 13) and labwc on Wayland. The FastAPI backend runs on another machine on the same network, usually the doctor's laptop, which also shows `/dashboard`.

## Parts

| Part | Notes |
|---|---|
| Raspberry Pi 4/5 + 7" DSI touch screen | Runs Chromium in kiosk mode on `/device` |
| Microphone | A USB mic, or a ReSpeaker 2-Mic HAT. Push-to-talk with a close mic beats any array in a noisy OPD. |
| Speaker | A 3 W speaker on a USB or I2S amp. Use a wired one rather than Bluetooth (see Wi-Fi below). |
| Two arcade buttons (optional) | Blue **Nasatya** (doctor) and orange **Dasra** (patient). See below. |
| 58 mm thermal printer (optional) | Prints `/slip/<id>` from Chromium's print dialog |

### Physical buttons without firmware

The device screen already treats the keyboard as the two buttons: press **D** for Nasatya (doctor), and **P** or **Space** for Dasra (patient). One press starts a hands-free conversation; pressing the listening speaker's key again pauses it.

To get real arcade buttons, wire them to a cheap USB arcade encoder (a "zero-delay USB encoder") and map one button to `D` and the other to `P`. The browser sees an ordinary keyboard, so no GPIO code or drivers are needed. This is also the laptop fallback: two keys stand in for the two buttons, running the same backend.

## Install

```bash
# On the Pi: install Node without sudo (any Node ≥ 20 works)
~/miniforge3/bin/conda create -y -n node -c conda-forge nodejs=22

# From your laptop: copy the frontend and build it with the backend's address
rsync -a --delete --exclude node_modules --exclude .next frontend/ pi@raspberrypi.local:~/ashwin-frontend/
ssh pi@raspberrypi.local 'export PATH=$HOME/miniforge3/envs/node/bin:$PATH; cd ~/ashwin-frontend &&
  echo NEXT_PUBLIC_API_URL=http://<laptop-ip>:8000 > .env.production.local && npm ci && npm run build'

# Copy the launcher and start it with the desktop
scp kiosk/start-ashwin.sh pi@raspberrypi.local:~/
ssh pi@raspberrypi.local 'chmod +x ~/start-ashwin.sh && echo "~/start-ashwin.sh &" >> ~/.config/labwc/autostart'
```

The backend's `CORS_ORIGINS` must include the origin the Pi's browser uses. The default `http://localhost:3000` already matches the kiosk. If you also open the dashboard from another machine, add that machine's origin, for example `["http://localhost:3000","http://<laptop-ip>:3000"]`.

The launcher reads these environment variables: `ASHWIN_FRONTEND_DIR`, `ASHWIN_NODE_BIN`, `ASHWIN_PORT`, `ASHWIN_KIOSK_PATH` (default `/device`) and `ASHWIN_LOG`.

## Wi-Fi settings

Menu → **Wi-Fi** lists nearby networks, with their band so you can pick 5 GHz, and joins one. Secured networks you haven't joined before ask for the password on an on-screen keyboard.

How it works:

- The kiosk's own Next server exposes `GET /api/wifi` (scan) and `POST /api/wifi/connect`, which run `nmcli` on the Pi.
- These endpoints only answer when two things are true: the server was started with `KIOSK_WIFI=1` (the launcher sets it), and the request comes from `localhost`. Anywhere else they return 404 and the menu item is hidden.

The backend's IP is baked into the frontend at build time (`NEXT_PUBLIC_API_URL`). After moving the Pi to another network, make sure that address is reachable from there, or rebuild with the new one.

Bring a phone hotspot to demos and put the Pi and the laptop on it. On a Pi, 2.4 GHz Wi-Fi shares the radio with Bluetooth, so a Bluetooth speaker can stutter. Prefer 5 GHz and a wired speaker.
