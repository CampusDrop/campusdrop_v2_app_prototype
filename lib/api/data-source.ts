import type { ApiClient } from "./client";
import type { ApiMode } from "./config";

/**
 * A deliberate boundary: screens can ask for one source, while future feature
 * repositories choose either fixture-backed demo data or the real API client.
 * This foundation intentionally adds no feature repository or endpoint model.
 */
export type PrototypeDataSource =
  | { mode: "demo" }
  | { mode: "real"; client: ApiClient };

export function createPrototypeDataSource(mode: ApiMode, client: ApiClient): PrototypeDataSource {
  return mode === "real" ? { mode, client } : { mode };
}
