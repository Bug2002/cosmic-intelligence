import { fetchWithResilience } from '../api/nasa';
import * as satellite from 'satellite.js';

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

export interface ISSVector {
    current: ISSPayload;
    previous: ISSPayload;
    source: 'live' | 'cache' | 'tle-propagation';
}

const ISS_POSITIONS_ENDPOINT = "https://api.wheretheiss.at/v1/satellites/25544/positions";
const CACHE_TTL_MS = 10000; // 10 seconds strict limit

// ISS TLE for fallback propagation (updated frequently in production via the /stations group)
// This is used ONLY when WhereTheISS API is completely unavailable
const ISS_TLE_LINE1 = "1 25544U 98067A   26064.77024645  .00007682  00000+0  15013-3 0  9998";
const ISS_TLE_LINE2 = "2 25544  51.6317  91.7338 0008144 160.7168 199.4130 15.48462755555720";

// Global memory cache
let cachedISSPayload: ISSPayload | null = null;
let cachedPreviousPayload: ISSPayload | null = null;
let lastFetchTime = 0;

// Global Promise lock to prevent concurrent user stampedes
let currentFetchPromise: Promise<ISSVector> | null = null;

/**
 * Propagates ISS position from TLE data using satellite.js SGP4.
 * Used as a fallback when the live API is unavailable.
 */
function propagateISSFromTLE(now: Date): { latitude: number; longitude: number; altitude: number; velocity: number } | null {
    try {
        const satrec = satellite.twoline2satrec(ISS_TLE_LINE1, ISS_TLE_LINE2);
        const posVel = satellite.propagate(satrec, now);
        if (!posVel || !posVel.position || typeof posVel.position === 'boolean') return null;

        const gmst = satellite.gstime(now);
        const geo = satellite.eciToGeodetic(posVel.position as satellite.EciVec3<number>, gmst);

        const latDeg = satellite.degreesLat(geo.latitude);
        const lonDeg = satellite.degreesLong(geo.longitude);
        const altKm = geo.height;

        // Approximate orbital velocity from velocity vector
        let velocity = 7.66; // default ISS velocity km/s
        if (posVel.velocity && typeof posVel.velocity !== 'boolean') {
            const vel = posVel.velocity as satellite.EciVec3<number>;
            velocity = Math.sqrt(vel.x * vel.x + vel.y * vel.y + vel.z * vel.z);
        }

        return { latitude: latDeg, longitude: lonDeg, altitude: altKm, velocity };
    } catch (e) {
        console.error("[ISS TLE FALLBACK] Propagation failed:", e);
        return null;
    }
}

/**
 * Builds a synthetic ISSPayload from TLE propagation.
 */
function buildTLEPayload(now: Date, offsetSeconds: number = 0): ISSPayload | null {
    const targetDate = new Date(now.getTime() - offsetSeconds * 1000);
    const pos = propagateISSFromTLE(targetDate);
    if (!pos) return null;

    return {
        name: "ISS",
        id: 25544,
        latitude: pos.latitude,
        longitude: pos.longitude,
        altitude: pos.altitude,
        velocity: pos.velocity,
        visibility: "daylight",
        footprint: 4500,
        timestamp: Math.floor(targetDate.getTime() / 1000),
        daynum: 0,
        solar_lat: 0,
        solar_lon: 0,
        units: "kilometers"
    };
}

/**
 * Service to retrieve ISS position and vector globally.
 * Implements: 20s timeout, 3-attempt retry, stale cache fallback, TLE propagation fallback.
 */
export async function getISSVector(): Promise<ISSVector> {
    const now = Date.now();

    // 1. Return valid cache immediately
    if (cachedISSPayload && cachedPreviousPayload && (now - lastFetchTime < CACHE_TTL_MS)) {
        return { current: cachedISSPayload, previous: cachedPreviousPayload, source: 'live' };
    }

    // 2. Return the existing Promise if an upstream request is currently pending
    if (currentFetchPromise) {
        return currentFetchPromise;
    }

    // 3. Initiate a new upstream request and lock it
    currentFetchPromise = (async (): Promise<ISSVector> => {
        try {
            console.log(`[ISS SERVICE] Pulling new vector payload. Last fetch was ${now - lastFetchTime}ms ago.`);

            // Request 2 timestamps: current and T-60s
            const tsCurrent = Math.floor(now / 1000);
            const tsPrevious = tsCurrent - 60;
            const targetUrl = `${ISS_POSITIONS_ENDPOINT}?timestamps=${tsCurrent},${tsPrevious}`;

            // 20s timeout to match ISS API cold-start reality
            const response = await fetchWithResilience<ISSPayload[]>(targetUrl, {
                revalidate: 10,
                retries: 2,
                timeoutMs: 20000,
                headers: { 'Accept': 'application/json' }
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

            if (typeof currentData.latitude !== "number" || typeof currentData.longitude !== "number") {
                throw new Error("Malformed JSON payload coordinates received from ISS endpoint.");
            }

            // Update valid global cache
            cachedISSPayload = currentData as ISSPayload;
            cachedPreviousPayload = previousData as ISSPayload;
            lastFetchTime = Date.now();

            return { current: cachedISSPayload, previous: cachedPreviousPayload, source: 'live' };

        } catch (error) {
            console.error("[ISS SERVICE ERROR]", error);

            // Fallback 1: Serve stale API cache if available
            if (cachedISSPayload && cachedPreviousPayload) {
                console.warn("[ISS SERVICE] Upstream failed. Serving stale ISS cache fallback.");
                return { current: cachedISSPayload, previous: cachedPreviousPayload, source: 'cache' };
            }

            // Fallback 2: Use TLE propagation via satellite.js
            console.warn("[ISS SERVICE] No cache available. Falling back to TLE SGP4 propagation.");
            const nowDate = new Date();
            const currentTLE = buildTLEPayload(nowDate, 0);
            const previousTLE = buildTLEPayload(nowDate, 60);

            if (currentTLE && previousTLE) {
                // Cache this so subsequent requests within 10s use it
                cachedISSPayload = currentTLE;
                cachedPreviousPayload = previousTLE;
                lastFetchTime = Date.now();
                return { current: currentTLE, previous: previousTLE, source: 'tle-propagation' };
            }

            throw error;
        } finally {
            currentFetchPromise = null;
        }
    })();

    return currentFetchPromise;
}
