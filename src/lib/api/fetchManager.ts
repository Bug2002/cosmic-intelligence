/**
 * Resilient Production Fetch Architecture
 * Features:
 * 1. In-memory Stale-While-Revalidate Cache
 * 2. Exponential Backoff Retries (max 3)
 * 3. Strict Timeout Controls (AbortController)
 * 4. Observability Metrics
 */

import fs from 'fs';
import path from 'path';

type CacheEntry = {
    data: unknown;
    timestamp: number;
    revalidating: boolean;
};

// Persistent File-Based Cache System
const isVercel = process.env.VERCEL === '1';
const CACHE_DIR = isVercel ? '/tmp/cache' : path.join(process.cwd(), 'cache');

try {
    if (!fs.existsSync(CACHE_DIR)) {
        fs.mkdirSync(CACHE_DIR, { recursive: true });
    }
} catch (e) {
    console.warn("Could not create cache directory:", e);
}

function getCacheFilePath(key: string) {
    const safeKey = key.replace(/[^a-zA-Z0-9]/g, '_');
    return path.join(CACHE_DIR, `${safeKey}.json`);
}

function saveCache(key: string, entry: CacheEntry) {
    systemCache.set(key, entry);
    try {
        fs.writeFileSync(getCacheFilePath(key), JSON.stringify(entry), 'utf-8');
    } catch (err) {
        console.error('Failed to write persistent cache', err);
    }
}

function loadCache(key: string): CacheEntry | undefined {
    if (systemCache.has(key)) return systemCache.get(key);
    try {
        const filePath = getCacheFilePath(key);
        if (fs.existsSync(filePath)) {
            const data = fs.readFileSync(filePath, 'utf-8');
            const entry = JSON.parse(data);
            systemCache.set(key, entry);
            return entry;
        }
    } catch (err) {
        console.error('Failed to read persistent cache', err);
    }
    return undefined;
}

// Global Node Cache - Memory layer
const systemCache = new Map<string, CacheEntry>();

// Used strictly for runtime validation without killing the process
export let simulatedOutage = false;

export function toggleOutage() {
    simulatedOutage = !simulatedOutage;
    return simulatedOutage;
}

export async function fetchWithResilience<T>(
    url: string,
    options: {
        revalidate: number; // TTL in seconds
        retries?: number;
        timeoutMs?: number;
        headers?: Record<string, string>;
    }
): Promise<{ data: T; isFallback: boolean; timestamp: number }> {
    const { revalidate, retries = 2, timeoutMs = 12000, headers = {} } = options;
    const cacheKey = url;

    // Strip API keys for safe logging
    const safeUrl = url.replace(/api_key=[^&]+/, 'api_key=HIDDEN');

    const cached = loadCache(cacheKey);
    const now = Date.now();
    const isStale = cached ? (now - cached.timestamp) > revalidate * 1000 : true;

    // 1. Stale-While-Revalidate Pattern
    if (cached && isStale && !cached.revalidating) {
        cached.revalidating = true;
        console.log(`[Cache Stale] Background revalidating: ${safeUrl}`);

        // Fire background fetch, DO NOT await it.
        _executeFetch(url, retries, timeoutMs, headers)
            .then(freshData => {
                saveCache(cacheKey, { data: freshData, timestamp: Date.now(), revalidating: false });
                console.log(`[Cache Revalidated] Success: ${safeUrl}`);
            })
            .catch(err => {
                console.error(`[Cache Revalidation Failed] ${safeUrl} -> ${err.message}`);
                cached.revalidating = false;
            });

        // Instantly return old cache
        return { data: cached.data as T, isFallback: true, timestamp: cached.timestamp };
    }

    // 2. Cache Hit (Fresh)
    if (cached && !isStale) {
        return { data: cached.data as T, isFallback: false, timestamp: cached.timestamp };
    }

    // 3. Cache Miss - Must Fetch Synchronously
    console.log(`[Cache Miss] Synchronous fetch: ${safeUrl}`);
    try {
        if (simulatedOutage) {
            throw new Error('SIMULATED_UPSTREAM_OUTAGE');
        }
        const freshData = await _executeFetch(url, retries, timeoutMs, headers);
        saveCache(cacheKey, { data: freshData, timestamp: Date.now(), revalidating: false });
        return { data: freshData as T, isFallback: false, timestamp: Date.now() };
    } catch (error: unknown) {
        // 4. Absolute Failure - Rescue with Stale Cache regardless of TTL if exists
        if (cached) {
            console.warn(`[Upstream Fatal] ${safeUrl} failed. Serving expired cache as fallback.`);
            return { data: cached.data as T, isFallback: true, timestamp: cached.timestamp };
        }
        // 5. Total system failure (no cache, upstream dead)
        throw error;
    }
}

async function _executeFetch(url: string, retries: number, timeoutMs: number, headers: Record<string, string>): Promise<unknown> {
    if (simulatedOutage) {
        throw new Error('SIMULATED_UPSTREAM_OUTAGE');
    }
    let attempt = 0;
    let delay = 2000; // start with 2000ms for attempt 2

    while (attempt <= retries) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

        try {
            const response = await fetch(url, {
                signal: controller.signal,
                headers,
                cache: 'no-store' // Strictly avoid weird Next.js side-effects; we manage cache globally
            });
            clearTimeout(timeoutId);

            if (!response.ok) {
                const text = await response.text();
                throw new Error(`HTTP ${response.status}: ${text.substring(0, 100)}`);
            }

            const contentType = response.headers.get("content-type");
            if (contentType && !contentType.includes("application/json")) {
                throw new Error(`Invalid Content-Type: ${contentType}. Expected JSON.`);
            }

            return await response.json();
        } catch (err: unknown) {
            clearTimeout(timeoutId);

            const isAbortError = err instanceof Error && err.name === 'AbortError';

            if (attempt === retries) {
                const errMsg = err instanceof Error ? err.message : String(err);
                throw new Error(`Max retries (${retries}) reached. Final error: ${isAbortError ? 'This operation was aborted' : errMsg}`);
            }

            attempt++;
            console.log(`[Fetch Retry ${attempt}/${retries}] Delay ${delay}ms -> ${url.replace(/api_key=[^&]+/, 'api_key=HIDDEN')}`);
            await new Promise(res => setTimeout(res, delay));
            delay *= 2; // Exponential backoff (2000 -> 4000)
        }
    }
}

export function getSystemCacheStats() {
    return Array.from(systemCache.entries()).map(([key, value]) => ({
        url: key.replace(/api_key=[^&]+(&|$)/, 'api_key=HIDDEN$1'),
        timestamp: new Date(value.timestamp).toISOString(),
        isStale: (Date.now() - value.timestamp) > 3600 * 1000,
        revalidating: value.revalidating
    }));
}
