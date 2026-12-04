# 🐠 Your Little Fish

A little clownfish that lives on your BUSY Bar. It **swims at random** and **gets hungry**. Keep it fed.

![A starving fish is fed four pellets, one press of START each, and the frame goes from blinking red to green](docs/feeding.gif)

*A starving fish, fed four times. Recorded in the BUSY Bar Emulator.*

## 🍤 Feeding

- ▶️ Press **START**: a food pellet falls in and slowly sinks.
- 🐠 A hungry fish spots it, chases it and eats it, with a soft pop.
- 🟢 Each pellet takes one level of hunger off. A starving fish needs four.
- 🙅 A fed fish turns food down: the pellet sinks to the sand and dissolves.

## 🎨 Hunger at a glance

The frame shows how hungry the fish is. From fed to starving takes 8 hours by default.

| Frame | Fish | Swims |
| --- | --- | --- |
| 🔴 blinking | starving | lies near the sand |
| 🔴 red | very hungry | slow, stays low |
| 🟠 orange | hungrier | slower, rests more |
| 🟡 yellow | hungry | as usual |
| 🟢 green | fed | lively, quick darts |

⏱️ Hunger keeps counting while the app is closed.

## 🔔 Calling for food

A hungry fish calls with a marimba knock, the same as [Alerter](https://github.com/torm89/busybar-alerter)'s. The hungrier, the more knocks and the more often:

| Fish | Knocks | Again every |
| --- | --- | --- |
| hungry | 1 | 30 min |
| hungrier | 2 | 10 min |
| very hungry | 3 | 3 min |
| starving | 4 | 1 min |

- ⏫ Getting hungrier calls at once.
- 🤫 At each level it calls for 10 minutes, then falls silent until it gets hungrier.
- 🍽️ Feeding never chimes: just the pop.

## 🌊 How it swims

- 🎞️ The tail beats side to side, in step with speed.
- ↩️ It turns around instead of swimming backwards.
- 💪 A hungry fish still hurries for food, but more slowly.

⚙️ Settings:

- `hunger_hours`: the hours from fed to starving (1 to 72).
- `max_call_min`: the minutes the fish calls at each hunger level (1 to 1440).

🍴 Forked from [nemo](https://github.com/Invizabel/nemo) by invizabel, an aquarium with a fish on a fixed path. The fish and the aquarium are invizabel's pixel art. ⚖️ GPL-3.0, like the original.
