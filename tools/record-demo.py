"""Records the emulator's front screen while feeding a starving fish four pellets.

Run it with the app starving in a running emulator (dev --once, then
time advance 9h, then wait half a minute for the fish to sink).
Saves frames as (seconds, raw BGR bytes) in a pickle:
python tools/record-demo.py <out.pkl>
"""
import base64
import os
import pickle
import subprocess
import sys
import time
import urllib.request

SCREEN = "http://127.0.0.1:8640/api/screen?display=0"
# The emulator's CLI: on the PATH, or named by BUSY_EMULATOR.
CLI = os.environ.get("BUSY_EMULATOR", "busy-emulator")
PELLET = (0x66, 0xE0, 0xFF)  # BGR of #FFE066


def grab():
    with urllib.request.urlopen(SCREEN, timeout=5) as r:
        return base64.b64decode(r.read())


def has_pellet(raw):
    return any(tuple(raw[i:i + 3]) == PELLET for i in range(0, len(raw), 3))


frames = []
t0 = time.monotonic()
presses = 0
pellet_gone_at = None
pressed_at = None
done_at = None
while True:
    now = time.monotonic() - t0
    raw = grab()
    frames.append((now, raw))
    pellet = has_pellet(raw)
    if pressed_at is not None and not pellet and now - pressed_at > 1.0:
        # Eaten: the pellet left the screen.
        pellet_gone_at, pressed_at = now, None
        if presses == 4:
            done_at = now
    waiting = pressed_at is None and presses < 4
    first = presses == 0 and now > 3.0
    later = presses > 0 and pellet_gone_at is not None and now - pellet_gone_at > 1.2
    if waiting and (first or later):
        subprocess.Popen([CLI, "press", "start", "--json"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        presses += 1
        pressed_at = now
    if done_at is not None and now - done_at > 3.5:
        break
    if now > 60:
        print("gave up", file=sys.stderr)
        break
    time.sleep(0.03)

with open(sys.argv[1], "wb") as f:
    pickle.dump(frames, f)
print(f"{len(frames)} frames over {frames[-1][0]:.1f} s, {presses} presses")
