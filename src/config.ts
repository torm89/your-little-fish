/**
 * Settings, read and validated once at launch. Each field must match its
 * entry in appmeta/settings.json.
 */

import { STARVING } from "./core.ts";

export type Config = {
  /** How long each hunger level lasts: fed to starving takes STARVING of them. */
  readonly levelMs: number;
  /** How long the fish calls at one hunger level before it falls silent; see advance. */
  readonly callMs: number;
};

/** A whole-number setting; must match its field in appmeta/settings.json. */
type Field = { readonly key: string; readonly default: number; readonly min: number; readonly max: number };

const HOURS: Field = { key: "hunger_hours", default: 8, min: 1, max: 72 };
const MAX_CALL: Field = { key: "max_call_min", default: 10, min: 1, max: 1440 };
const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

/**
 * A field's value from stored settings. A missing value takes its default;
 * an invalid one takes its default too, and is named in `problems`.
 */
function read(values: Record<string, unknown> | null, field: Field, problems: string[]): number {
  const raw = values?.[field.key];
  if (typeof raw === "number" && Number.isInteger(raw) && raw >= field.min && raw <= field.max) return raw;
  if (raw !== undefined) problems.push(`${field.key}=${String(raw)} is not ${field.min}-${field.max}`);
  return field.default;
}

export function configFromSettings(values: Record<string, unknown> | null): { config: Config; problems: string[] } {
  const problems: string[] = [];
  const hours = read(values, HOURS, problems);
  const callMin = read(values, MAX_CALL, problems);
  return { config: { levelMs: (hours * HOUR_MS) / STARVING, callMs: callMin * MINUTE_MS }, problems };
}
