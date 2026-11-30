import { appsSettingsGet, displayDraw } from "@busy-app/busy-lib";
import { device } from "@shared/device";
import manifest from "./appmeta/manifest.json";
import { configFromSettings } from "./config.ts";
import { sameScreen, screen, start, step, type Screen, type State } from "./core.ts";
import { animal, WATER } from "./view.ts";

/** The name the app draws under; the device clears elements by this id. */
const APP = manifest.id;

/**
 * How often the animal moves. Only a change of whole pixels or of sprite
 * is sent, so most ticks send nothing.
 */
const TICK_MS = 50;

function report(err: unknown): void {
  console.error(`${APP}: ${err instanceof Error ? err.message : String(err)}`);
}

/**
 * Sends screens to the device: one request in flight at most, and the
 * latest screen wins, so a slow device skips frames instead of piling them
 * up. The water goes out once; after a failed send it goes out again.
 */
function createDisplay() {
  let wanted: Screen | null = null;
  let waterShown = false;
  let busy = false;

  async function flush(): Promise<void> {
    while (wanted) {
      const next = wanted;
      wanted = null;
      const elements = waterShown ? [animal(next)] : [WATER, animal(next)];
      try {
        await displayDraw(device, { application_name: APP, priority: 50, elements });
        waterShown = true;
      } catch (err) {
        waterShown = false;
        report(err);
      }
    }
  }

  return {
    show(next: Screen): void {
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

  // The listener is bound first and keeps the app alive while settings load.
  const unbind = listen("input", (event) => {
    if (stopped || event.key !== "back" || event.action !== "short") return;
    stopped = true;
    if (timer !== undefined) clearInterval(timer);
    // Not from inside this handler: with nothing left, unbinding stops the app on the spot.
    setTimeout(unbind, 0);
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

      let state: State = start(config.species, Date.now());
      let shown = screen(state);
      let last = Date.now();
      display.show(shown);

      timer = setInterval(() => {
        const now = Date.now();
        state = step(state, now - last);
        last = now;
        const next = screen(state);
        if (sameScreen(next, shown)) return;
        shown = next;
        display.show(next);
      }, TICK_MS);
    })
    .catch(report);
}

main();
