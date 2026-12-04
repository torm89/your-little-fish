import { appsSettingsGet, audioPlay, displayDraw } from "@busy-app/busy-lib";
import { device } from "@shared/device";
import manifest from "./appmeta/manifest.json";
import { configFromSettings } from "./config.ts";
import { advance, feed, screen, soundPath, start, type State } from "./core.ts";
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

/** How often settings are read again: a change takes effect within this. */
const SETTINGS_EVERY_MS = 30_000;

function report(err: unknown): void {
  console.error(`${APP}: ${err instanceof Error ? err.message : String(err)}`);
}

/** The stored settings, or null when the read fails, which is reported. */
function readSettings(): Promise<Record<string, unknown> | null> {
  return appsSettingsGet(device, { app_id: APP }).then(
    (doc) => doc.values as Record<string, unknown>,
    (err: unknown) => {
      report(err);
      return null;
    },
  );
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
  let settingsTimer: ReturnType<typeof setTimeout> | undefined;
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
      if (settingsTimer !== undefined) clearTimeout(settingsTimer);
      // Not from inside this handler: with nothing left, unbinding stops the app on the spot.
      setTimeout(unbind, 0);
    }
  });

  void readSettings()
    .then((values) => {
      if (stopped) return;
      // A failed read at launch falls back to the defaults.
      let config = configFromSettings(values).config;
      let reported = "";
      const apply = (values: Record<string, unknown> | null): void => {
        const next = configFromSettings(values);
        // A bad value is reported when it appears, not on every read.
        const problems = next.problems.join("\n");
        if (problems !== reported) for (const problem of next.problems) report(new Error(`${problem}, using the default`));
        reported = problems;
        config = next.config;
      };
      apply(values);

      // Settings are read again and again: a change takes effect without a
      // restart. One read at a time; a failed one keeps the settings in use.
      const refresh = (): void => {
        settingsTimer = setTimeout(() => {
          settingsTimer = undefined;
          void readSettings()
            .then((values) => {
              if (!stopped && values !== null) apply(values);
            })
            .catch(report)
            .finally(() => {
              if (!stopped) refresh();
            });
        }, SETTINGS_EVERY_MS);
      };
      refresh();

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
        const next = advance(state, Date.now(), config);
        state = next.state;
        if (state.meals !== before.meals) saveZeroAt(state.zeroAt);
        // Every sound is shorter than the gap to the next, so none is stopped.
        if (next.sound) void audioPlay(device, { application_name: APP, path: soundPath(next.sound) }).catch(report);
        draw(state);
      }, TICK_MS);
    })
    .catch(report);
}

main();
