/**
 * Settings, read and validated once at launch. Each field must match its
 * entry in appmeta/settings.json.
 */

import { STARVING } from "./core.ts";

export type Config = {
  /** How long each hunger level lasts: fed to starving takes STARVING of them. */
  readonly levelMs: number;
};

const HOURS = { key: "hunger_hours", default: 8, min: 1, max: 72 };
const HOUR_MS = 60 * 60 * 1000;

/**
 * The config from stored settings. A missing value takes its default; an
 * invalid one takes its default too, and is named in `problems`.
 */
export function configFromSettings(values: Record<string, unknown> | null): { config: Config; problems: string[] } {
  const raw = values?.[HOURS.key];
  const ok = typeof raw === "number" && Number.isInteger(raw) && raw >= HOURS.min && raw <= HOURS.max;
  const problems = !ok && raw !== undefined ? [`${HOURS.key}=${String(raw)} is not ${HOURS.min}-${HOURS.max}`] : [];
  const hours = ok ? raw : HOURS.default;
  return { config: { levelMs: (hours * HOUR_MS) / STARVING }, problems };
}
