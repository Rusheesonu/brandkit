/**
 * Fetch design-token files from a public GitHub repo, pinned to a commit so every
 * citation stays valid after the repo moves on. No auth: raw.githubusercontent.com
 * for files, one unauthenticated API call to resolve the ref to a SHA.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { declarationsOf, formatOf, parseTokens, type Scope, type Token } from "./tokens.js";

export interface RepoSpec {
  repo: string; // owner/name
  ref?: string; // branch, tag or sha; default branch when omitted
  paths: string[];
}

export interface RepoToken extends Token {
  file: string;
  /** Permalink to the exact line at the pinned commit. */
  url: string;
}

export interface RepoTokens {
  repo: string;
  ref: string;
  sha: string | null;
  tokens: RepoToken[];
  warnings: string[];
}

/** "owner/name@ref:path/a.css,path/b.json" */
export function parseRepoSpec(spec: string): RepoSpec {
  const m = /^([\w.-]+\/[\w.-]+)(?:@([^:]+))?:(.+)$/.exec(spec.trim());
  if (!m) throw new Error(`Expected owner/name[@ref]:path[,path], got "${spec}"`);
  return { repo: m[1]!, ref: m[2], paths: m[3]!.split(",").map((p) => p.trim()).filter(Boolean) };
}

export interface FetchOptions {
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
  resolveSha?: (repo: string, ref: string) => Promise<string | null>;
}

/**
 * Fetch and parse the token files of one brand, which may span several repos (a site repo
 * plus its design system). Everything is fetched before anything is parsed, so a file can
 * reference variables declared in any other file of any repo in the set.
 */
export async function fetchSources(specs: RepoSpec[], opts: FetchOptions = {}): Promise<RepoTokens> {
  const f = opts.fetchImpl ?? fetch;
  const warnings: string[] = [];
  const pinned: { spec: RepoSpec; ref: string; sha: string | null }[] = [];
  for (const spec of specs) {
    const ref = spec.ref ?? "HEAD";
    const sha = opts.resolveSha ? await opts.resolveSha(spec.repo, ref) : await lsRemote(spec.repo, ref);
    if (!sha) warnings.push(`Could not pin ${spec.repo}@${ref} to a commit; citations use the ref name.`);
    pinned.push({ spec, ref, sha });
  }

  const files: { repo: string; at: string; file: string; format: NonNullable<ReturnType<typeof formatOf>>; text: string }[] = [];
  for (const { spec, ref, sha } of pinned) {
    const at = sha ?? ref;
    for (const file of spec.paths) {
      const format = formatOf(file);
      if (!format) {
        warnings.push(`${spec.repo}/${file}: unsupported file type`);
        continue;
      }
      const r = await f(`https://raw.githubusercontent.com/${spec.repo}/${at}/${file}`, { signal: opts.signal }).catch(() => null);
      if (!r?.ok) {
        warnings.push(`${spec.repo}/${file}: ${r?.status ?? "network error"}`);
        continue;
      }
      files.push({ repo: spec.repo, at, file, format, text: await r.text() });
    }
  }
  const scope: Scope = new Map();
  for (const x of files) for (const [k, v] of declarationsOf(x.text, x.format)) if (!scope.has(k)) scope.set(k, v);

  const tokens: RepoToken[] = [];
  for (const x of files)
    for (const t of parseTokens(x.text, x.format, { scope, fontFile: /font/i.test(x.file.split("/").pop()!) }))
      tokens.push({ ...t, file: specs.length > 1 ? `${x.repo}/${x.file}` : x.file, url: `https://github.com/${x.repo}/blob/${x.at}/${x.file}#L${t.line}` });
  if (!tokens.length) warnings.push("No color or font tokens found in the given files.");
  return {
    repo: pinned.map((p) => p.spec.repo).join(" + "),
    ref: pinned.map((p) => p.ref).join(" + "),
    sha: pinned.length === 1 ? pinned[0]!.sha : pinned.map((p) => p.sha?.slice(0, 12) ?? p.ref).join(" + "),
    tokens,
    warnings,
  };
}

/** One repo's token files. */
export function fetchRepoTokens(spec: RepoSpec, opts: FetchOptions = {}): Promise<RepoTokens> {
  return fetchSources([spec], opts);
}

/** Resolve a ref to a commit with git itself: no API rate limit, no auth. */
async function lsRemote(repo: string, ref: string): Promise<string | null> {
  if (/^[0-9a-f]{40}$/.test(ref)) return ref;
  try {
    const { stdout } = await promisify(execFile)("git", ["ls-remote", `https://github.com/${repo}`, ref], { timeout: 15_000 });
    return pickRef(stdout, ref);
  } catch {
    return null;
  }
}

/** ls-remote matches by suffix ("master" also hits "refs/heads/someone/master"): take the exact ref. */
export function pickRef(lsRemoteOutput: string, ref: string): string | null {
  const rows = lsRemoteOutput.split("\n").map((l) => l.split("\t"));
  const want = ref === "HEAD" ? ["HEAD"] : [`refs/heads/${ref}`, `refs/tags/${ref}^{}`, `refs/tags/${ref}`];
  for (const w of want) {
    const hit = rows.find((r) => r[1] === w && /^[0-9a-f]{40}$/.test(r[0] ?? ""));
    if (hit) return hit[0]!;
  }
  return null;
}
