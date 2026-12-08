import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import type { Fetcher, SiteSnapshot } from "./types.js";

/** Replays a recorded SiteSnapshot (.json or .json.gz) instead of loading the live site. */
export class SnapshotFetcher implements Fetcher {
  readonly name = "snapshot";
  constructor(private source: string | SiteSnapshot) {}

  async fetch(): Promise<SiteSnapshot> {
    if (typeof this.source !== "string") return structuredClone(this.source);
    const raw = await readFile(this.source);
    const text = this.source.endsWith(".gz") ? gunzipSync(raw).toString("utf8") : raw.toString("utf8");
    return JSON.parse(text) as SiteSnapshot;
  }
}
