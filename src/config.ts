/**
 * Settings, read and validated once at launch. Each field must match its
 * entry in appmeta/settings.json.
 */

import { SPECIES, type Species } from "./core.ts";

export type Config = { readonly species: Species };

const ANIMAL = { key: "fish", default: "fish" as Species };

/**
 * The config from stored settings. A missing value takes its default; an
 * invalid one takes its default too, and is named in `problems`.
 */
export function configFromSettings(values: Record<string, unknown> | null): { config: Config; problems: string[] } {
  const raw = values?.[ANIMAL.key];
  const known = SPECIES.find((s) => s === raw);
  const problems = known === undefined && raw !== undefined ? [`${ANIMAL.key}=${String(raw)} is not an animal`] : [];
  return { config: { species: known ?? ANIMAL.default }, problems };
}
