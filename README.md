# 🐠 nemo, a fish to feed

A fork of [Invizabel/nemo](https://github.com/Invizabel/nemo), the aquarium for the BUSY Bar.

The difference: the clownfish **swims at random** and **gets hungry**. Keep it fed.

![A starving fish is fed four pellets, one press of START each, and the frame goes from blinking red to green](docs/feeding.gif)

*A starving fish, fed four times. Recorded in the BUSY Bar Emulator.*

## 🍤 Feeding

- ▶️ Press **START**: a food pellet falls in and slowly sinks.
- 🐠 A hungry fish spots it, chases it and eats it, with a soft pop.
- 🟢 Each pellet takes one level of hunger off. A starving fish needs four.
- 🙅 A fed fish turns food down: the pellet sinks to the sand and dissolves.

## 🎨 Hunger at a glance

The frame shows how hungry the fish is. From fed to starving takes 8 hours by default.

![The five hunger levels, from starving to fed](docs/levels.png)

| Frame | Fish | Swims |
| --- | --- | --- |
| 🔴 blinking | starving | lies near the sand |
| 🔴 red | very hungry | slow, stays low |
| 🟠 orange | hungrier | slower, rests more |
| 🟡 yellow | hungry | as usual |
| 🟢 green | fed | lively, quick darts |

⏱️ Hunger keeps counting while the app is closed.

## 🌊 How it swims

- 🎞️ The tail beats side to side, in step with speed.
- ↩️ It turns around instead of swimming backwards.
- 💪 A hungry fish still hurries for food, but more slowly.

⚙️ Setting: `hunger_hours`, the hours from fed to starving (1 to 72).

🎨 Pixel art by invizabel. ⚖️ GPL-3.0, like the original.
