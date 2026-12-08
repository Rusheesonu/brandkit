import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile, readdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

/**
 * Two things are cached:
 *   kits/<domain>.json     the last full kit per domain (get_brand, brand:// resources)
 *   llm/<hash>.json        model outputs keyed by task + model + content hash
 * so re-running an unchanged site costs nothing. Swap in any backend (Supabase,
 * Redis, KV) by implementing Cache.
 */
export interface Cache {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T): Promise<void>;
  list(prefix: string): Promise<string[]>;
}

export function sha256(input: string | Buffer): string {
  return createHash("sha256").update(input).digest("hex");
}

export function defaultCacheDir(): string {
  return process.env.BRANDKIT_CACHE_DIR ?? path.join(os.homedir(), ".cache", "brandkit");
}

export class FileCache implements Cache {
  constructor(private dir: string = defaultCacheDir()) {}

  private file(key: string) {
    const safe = key.replace(/[^a-z0-9._/-]/gi, "_").replace(/\.\.+/g, ".");
    return path.join(this.dir, `${safe}.json`);
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      return JSON.parse(await readFile(this.file(key), "utf8")) as T;
    } catch {
      return null;
    }
  }

  async set<T>(key: string, value: T): Promise<void> {
    const f = this.file(key);
    await mkdir(path.dirname(f), { recursive: true });
    await writeFile(f, JSON.stringify(value, null, 2));
  }

  async list(prefix: string): Promise<string[]> {
    try {
      const files = await readdir(path.join(this.dir, prefix));
      return files.filter((f) => f.endsWith(".json")).map((f) => `${prefix}/${f.slice(0, -5)}`);
    } catch {
      return [];
    }
  }
}

export class MemoryCache implements Cache {
  private m = new Map<string, unknown>();
  async get<T>(key: string) {
    return (this.m.get(key) as T) ?? null;
  }
  async set<T>(key: string, value: T) {
    this.m.set(key, structuredClone(value));
  }
  async list(prefix: string) {
    return [...this.m.keys()].filter((k) => k.startsWith(`${prefix}/`));
  }
}
