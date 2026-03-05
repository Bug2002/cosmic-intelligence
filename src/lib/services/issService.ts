import { fetchWithResilience } from '../api/nasa';

// ISS API Response Type mapping
export interface ISSPayload {
    name: string;
    id: number;
    latitude: number;
    longitude: number;
    altitude: number;
    velocity: number;
    visibility: string;
    footprint: number;
    timestamp: number;
    daynum: number;
    solar_lat: number;
    solar_lon: number;
    units: string;
}

const ISS_ENDPOINT = "https://api.wheretheiss.at/v1/satellites/25544";
const ISS_POSITIONS_ENDPOINT = "https://api.wheretheiss.at/v1/satellites/25544/positions";
const CACHE_TTL_MS = 10000; // 10 seconds strict limit

// Global memory cache
let cachedISSPayload: ISSPayload | null = null;
let cachedPreviousPayload: ISSPayload | null = null;
let lastFetchTime = 0;

// Global Promise lock to prevent concurrent user stampedes
let currentFetchPromise: Promise<{ current: ISSPayload, previous: ISSPayload }> | null = null;

/**
 * Service to retrieve ISS position and vector globally.
 * Implements a strict 10s TTL and a Global Promise Lock to ensure 
 * 100 concurrent users will at most trigger 1 HTTP request to WheretheISS.
 */
export async function getISSVector(): Promise<{ current: ISSPayload, previous: ISSPayload }> {
    const now = Date.now();

    // 1. Return valid cache immediately
    if (cachedISSPayload && cachedPreviousPayload && (now - lastFetchTime < CACHE_TTL_MS)) {
        return { current: cachedISSPayload, previous: cachedPreviousPayload };
    }

    // 2. Return the existing Promise if an upstream request is currently pending
    if (currentFetchPromise) {
        return currentFetchPromise;
    }

    // 3. Initiate a new upstream request and lock it
    currentFetchPromise = (async () => {
        try {
            console.log(`[ISS SERVICE] Pulling new vector payload. Last fetch was ${now - lastFetchTime}ms ago.`);

            // Request 2 timestamps: current and T-60s
            const tsCurrent = Math.floor(now / 1000);
            const tsPrevious = tsCurrent - 60;
            const targetUrl = `${ISS_POSITIONS_ENDPOINT}?timestamps=${tsCurrent},${tsPrevious}`;

            // Using existing resilient edge handler to handle 503 timeouts cleanly
            const response = await fetchWithResilience<ISSPayload[]>(targetUrl, {
                revalidate: 10,  // Instruct the global fetch manager strictly to TTL 10 seconds
                headers: {
                    'Accept': 'application/json'
                }
            });

            if (!response || !response.data) {
                throw new Error("Null response from ISS edge resilience.");
            }

            const issDataArray = response.data;

            if (!Array.isArray(issDataArray) || issDataArray.length < 2) {
                throw new Error("Malformed JSON payload array received from ISS positions endpoint.");
            }

            const currentData = issDataArray[0];
            const previousData = issDataArray[1];

            // Strict payload validation: Only accept if latitude/longitude exist
            if (typeof currentData.latitude !== "number" || typeof currentData.longitude !== "number") {
                throw new Error("Malformed JSON payload coordinates received from ISS endpoint.");
            }

            // Update valid global cache
            cachedISSPayload = currentData as ISSPayload;
            cachedPreviousPayload = previousData as ISSPayload;
            lastFetchTime = Date.now();

            return { current: cachedISSPayload, previous: cachedPreviousPayload };

        } catch (error) {
            console.error("[ISS SERVICE ERROR]", error);

            // On failure, if we have old cache, return the stale cache instead of exploding.
            if (cachedISSPayload && cachedPreviousPayload) {
                console.warn("[ISS SERVICE] Upstream failed. Serving stale ISS cache fallback.");
                return { current: cachedISSPayload, previous: cachedPreviousPayload };
            }
            throw error;
        } finally {
            // Unmount promise lock when request is resolved or rejected
            currentFetchPromise = null;
        }
    })();

    return currentFetchPromise;
}
