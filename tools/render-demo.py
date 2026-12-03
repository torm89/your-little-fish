"""Turns a recording into README pictures that look like the LED bar.

python tools/render-demo.py <recording.pkl> docs <s,s,s,s,s>: writes feeding.gif,
and levels.png from the screens at those seconds, starving to fed.
"""
import pickle
import sys
from pathlib import Path

from PIL import Image, ImageDraw

W, H = 72, 16
CELL = 8  # one LED, with its gap
LED = 6
PAD = 10
BG = (12, 12, 14)
UNLIT = (24, 24, 28)


def leds(raw):
    """One screen as LEDs: a lit square per pixel, a dim one where it is off."""
    img = Image.new("RGB", (W * CELL + 2 * PAD, H * CELL + 2 * PAD), BG)
    d = ImageDraw.Draw(img)
    for y in range(H):
        for x in range(W):
            i = (y * W + x) * 3
            b, g, r = raw[i], raw[i + 1], raw[i + 2]
            color = (r, g, b) if (r, g, b) != (0, 0, 0) else UNLIT
            x0, y0 = PAD + x * CELL + 1, PAD + y * CELL + 1
            d.rounded_rectangle((x0, y0, x0 + LED - 1, y0 + LED - 1), radius=1, fill=color)
    return img


frames = pickle.load(open(sys.argv[1], "rb"))
out = Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)

# Same screens in a row become one GIF frame, held for as long as they lasted.
shots, durations = [], []
for i, (t, raw) in enumerate(frames):
    end = frames[i + 1][0] if i + 1 < len(frames) else t + 1.5
    ms = max(20, round((end - t) * 1000 / 10) * 10)
    if shots and raw == shots[-1]:
        durations[-1] += ms
    else:
        shots.append(raw)
        durations.append(ms)
# Rest on the fed fish before the loop starts over.
durations[-1] += 1500
images = [leds(raw).convert("P", palette=Image.ADAPTIVE, colors=32) for raw in shots]
images[0].save(out / "feeding.gif", save_all=True, append_images=images[1:], duration=durations, loop=0, optimize=True)
print(f"feeding.gif: {len(images)} frames, {sum(durations) / 1000:.1f} s")


def at(seconds):
    return min(frames, key=lambda f: abs(f[0] - seconds))[1]


# One screen per hunger level, starving first, as the recording went: picked by time.
picks = [float(p) for p in sys.argv[3].split(",")]
rows = [leds(at(s)) for s in picks]
sheet = Image.new("RGB", (rows[0].width, sum(r.height for r in rows)), BG)
for i, r in enumerate(rows):
    sheet.paste(r, (0, i * r.height))
sheet.save(out / "levels.png", optimize=True)
print("levels.png")
