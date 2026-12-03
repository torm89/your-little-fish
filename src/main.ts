import { appsSettingsGet, audioPlay, displayDraw } from "@busy-app/busy-lib";
import { device } from "@shared/device";
import manifest from "./appmeta/manifest.json";
import { configFromSettings } from "./config.ts";
import { feed, screen, start, step, type State } from "./core.ts";
import { elements, WATER, type Element } from "./view.ts";

/** The name the app draws under; the device clears elements by this id. */
const APP = manifest.id;

/**
 * How often the fish moves. Only elements that changed are sent, so most
 * ticks send nothing.
 */
const TICK_MS = 50;

/** Where `zeroAt`, the one number behind hunger, is kept between launches. */
const HUNGER_KEY = "zeroAt";
const EAT_SOUND = "sounds/eat.snd";

function report(err: unknown): void {
  console.error(`${APP}: ${err instanceof Error ? err.message : String(err)}`);
}

/**
 * When hunger was last zero, from storage. Missing, the fish starts fed;
 * unreadable or in the future, it is reported and starts fed too.
 */
function loadZeroAt(now: number): number {
  const raw = localStorage.getItem(HUNGER_KEY);
  if (raw === null) return now;
  const value = Number(raw);
  if (!Number.isFinite(value) || value > now) {
    report(new Error(`stored ${HUNGER_KEY}=${raw} is not a past time, starting fed`));
    return now;
  }
  return value;
}

function saveZeroAt(zeroAt: number): void {
  try {
    localStorage.setItem(HUNGER_KEY, String(zeroAt));
  } catch (err) {
    report(err);
  }
}

/**
 * Sends screens to the device: one request in flight at most, the latest
 * screen wins, and only elements that changed since the last draw go out.
 * The water goes with the first draw. A failed send forgets what is on the
 * device, so the next one goes out in full.
 */
function createDisplay() {
  const sent = new Map<string, string>();
  let waterShown = false;
  let wanted: Element[] | null = null;
  let busy = false;

  async function flush(): Promise<void> {
    while (wanted) {
      const next = wanted;
      wanted = null;
      const changed = next
        .map((element) => ({ element, key: JSON.stringify(element) }))
        .filter(({ element, key }) => sent.get(element.id) !== key);
      if (changed.length === 0 && waterShown) continue;
      const out = changed.map((c) => c.element);
      try {
        await displayDraw(device, { application_name: APP, priority: 50, elements: waterShown ? out : [WATER, ...out] });
        waterShown = true;
        for (const { element, key } of changed) sent.set(element.id, key);
      } catch (err) {
        waterShown = false;
        sent.clear();
        report(err);
      }
    }
  }

  return {
    show(next: Element[]): void {
      wanted = next;
      if (busy) return;
      busy = true;
      void flush().finally(() => {
        busy = false;
      });
    },
  };
}

function main(): void {
  const display = createDisplay();
  let timer: ReturnType<typeof setInterval> | undefined;
  let stopped = false;
  /** START presses not yet turned into pellets: the next tick drops them in. */
  let feeds = 0;

  // The listener is bound first and keeps the app alive while settings load.
  const unbind = listen("input", (event) => {
    if (stopped || event.action !== "short") return;
    if (event.key === "start") {
      feeds++;
    } else if (event.key === "back") {
      stopped = true;
      if (timer !== undefined) clearInterval(timer);
      // Not from inside this handler: with nothing left, unbinding stops the app on the spot.
      setTimeout(unbind, 0);
    }
  });

  // A failed read is reported and falls back to the defaults, never silently.
  void appsSettingsGet(device, { app_id: APP })
    .then(
      (doc) => doc.values as Record<string, unknown>,
      (err: unknown) => {
        report(err);
        return null;
      },
    )
    .then((values) => {
      if (stopped) return;
      const { config, problems } = configFromSettings(values);
      for (const problem of problems) report(new Error(`${problem}, using the default`));

      const now = Date.now();
      const zeroAt = loadZeroAt(now);
      saveZeroAt(zeroAt);
      let state = start(now, now, zeroAt);
      let shown = "";
      const draw = (s: State): void => {
        const next = screen(s, config.levelMs);
        const key = JSON.stringify(next);
        if (key === shown) return;
        shown = key;
        display.show(elements(next));
      };
      draw(state);

      timer = setInterval(() => {
        const before = state;
        for (; feeds > 0; feeds--) state = feed(state);
        state = step(state, Date.now(), config.levelMs);
        if (state.meals !== before.meals) {
          saveZeroAt(state.zeroAt);
          void audioPlay(device, { application_name: APP, path: EAT_SOUND }).catch(report);
        }
        draw(state);
      }, TICK_MS);
    })
    .catch(report);
}

main();
