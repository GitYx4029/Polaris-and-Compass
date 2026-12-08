// Public data delivery is independent of repository visibility. Never put GitHub credentials here.
export const publicSiteOrigin = "https://a-share-pulse-lxy-0924.reagan-park-6434.chatgpt.site";
const repositoryBasePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "/Polaris-and-Compass";

export type SnapshotMetadata = { asOf: string; generatedAt: string;
  collection?: object; pending?: object };
export type SnapshotSource = "service" | "same-origin" | "cache";
export type VerifiedSnapshot<T> = { data: T; source: SnapshotSource; stale: boolean };

/** Keep the independent service first, but never make it a single point of failure. */
export function dataUrls(
  name: string,
  currentOrigin = typeof window === "undefined" ? "" : window.location.origin,
): string[] {
  const encoded = encodeURIComponent(name);
  const service = `${publicSiteOrigin}/api/data/${encoded}`;
  const published = `${repositoryBasePath}/data/${encoded}`;
  if (!currentOrigin) return [service, published];
  if (currentOrigin === publicSiteOrigin) return [`/api/data/${encoded}`, published];
  return [service, published];
}

export function isNewerSnapshot(candidate: SnapshotMetadata, current: SnapshotMetadata): boolean {
  const candidateTime=Date.parse(candidate.generatedAt),currentTime=Date.parse(current.generatedAt);
  const statusTime=(value:SnapshotMetadata)=>Date.parse((value.collection as {checkedAt?:string})?.checkedAt??(value.pending as {checkedAt?:string})?.checkedAt??value.generatedAt);
  return candidate.asOf > current.asOf ||
    (candidate.asOf === current.asOf && (candidateTime > currentTime ||
      (candidateTime===currentTime&&statusTime(candidate)>statusTime(current))));
}

export function readCachedSnapshot<T>(
  key: string,
  validate: (value: unknown) => void,
): T | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    validate(value);
    return value as T;
  } catch {
    return null;
  }
}

export function writeCachedSnapshot(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage quotas or privacy settings must not block verified network data.
  }
}

/**
 * Read every candidate in parallel, validate each payload, then select the newest
 * observation instead of whichever host happened to answer first. Publish each
 * verified improvement immediately; the slower host must not hold up rendering.
 */
export async function readVerifiedSnapshot<T extends SnapshotMetadata>(
  name: string,
  validate: (value: unknown) => void,
  options: {
    cached?: T | null;
    signal?: AbortSignal;
    timeoutMs?: number;
    fetcher?: typeof fetch;
    normalize?: (value: unknown) => T;
    onVerified?: (snapshot: VerifiedSnapshot<T>) => void;
  } = {},
): Promise<VerifiedSnapshot<T>> {
  const fetcher = options.fetcher ?? fetch;
  const timeoutMs = options.timeoutMs ?? 8000;
  let best: VerifiedSnapshot<T> | null = null;
  if (options.cached) {
    try {
      validate(options.cached);
      best = {data: options.cached, source: 'cache', stale: true};
    } catch { /* Never display a cache that no longer passes validation. */ }
  }
  const publish = () => {
    if (best && !options.signal?.aborted) options.onVerified?.(best);
  };
  publish();
  const attempts = dataUrls(name).map(async (url) => {
    const signals = [AbortSignal.timeout(timeoutMs)];
    if (options.signal) signals.push(options.signal);
    const response = await fetcher(url, {
      cache: "no-cache",
      signal: AbortSignal.any(signals),
    });
    if (!response.ok) throw new Error(`${name} HTTP ${response.status}`);
    const raw: unknown = await response.json();
    const value: unknown = options.normalize ? options.normalize(raw) : raw;
    validate(value);
    if (options.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const candidate = {
      data: value as T,
      source: url.includes("/api/data/") ? "service" as const : "same-origin" as const,
      stale: false,
    };
    if (!best || isNewerSnapshot(candidate.data, best.data) ||
      (best.source === 'cache' && !isNewerSnapshot(best.data,candidate.data) && candidate.data.asOf === best.data.asOf &&
        Date.parse(candidate.data.generatedAt) === Date.parse(best.data.generatedAt))) {
      best = candidate;
      publish();
    }
    return candidate;
  });
  const settled = await Promise.allSettled(attempts);
  if (options.signal?.aborted) throw new DOMException("Aborted", "AbortError");
  if (best) return best;
  const reasons = settled
    .filter((result) => result.status === "rejected")
    .map((result) => String(result.reason));
  throw new Error(`${name} 暂无可核验数据${reasons.length ? `：${reasons.join("；")}` : ""}`);
}
