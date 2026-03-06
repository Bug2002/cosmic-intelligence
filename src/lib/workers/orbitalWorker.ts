import * as satellite from 'satellite.js';

const R_EARTH = 2.0;
const EARTH_RADIUS_KM = 6371.0;
const PROPAGATION_STEP_MS = 1000;
const HEATMAP_INTERVAL_MS = 5000;

interface CelestrakTLE {
    OBJECT_NAME: string;
    NORAD_CAT_ID: number;
    TLE_LINE1: string;
    TLE_LINE2: string;
}

// State
let isRunning = false;
let loopInterval: NodeJS.Timeout | null = null;
let satrecs: satellite.SatRec[] = [];
let lastHeatmapTime = 0;

const tleCache = new Map<string, CelestrakTLE[]>();
const activeGroups = new Set<string>();
// Map group subsets to their source group keys for colorization
const satrecGroupColorMap = new Map<string, string>();

// GROUP_URLS must be built at runtime using self.location.origin because:
// Web Workers resolve relative URLs from the worker script's own location
// (e.g., /_next/static/chunks/...), NOT from the page's origin.
// Without this, /api/tle/starlink resolves to a broken path inside the worker.
function getGroupUrl(group: string): string | null {
    const origin = self.location.origin; // e.g., http://localhost:3000
    const map: Record<string, string> = {
        'starlink': `${origin}/api/tle/starlink`,
        'gps': `${origin}/api/tle/gps`,
        'weather': `${origin}/api/tle/weather`,
        'iss': `${origin}/api/tle/stations`,
        'defense': `${origin}/api/tle/military`,
        'communication': `${origin}/api/tle/intelsat`,
        'observation': `${origin}/api/tle/resource`,
        'scientific': `${origin}/api/tle/cubesat`,
        'geo': `${origin}/api/tle/geo`
    };
    return map[group] ?? null;
}

async function fetchWithRetry(url: string, retries = 3, backoff = 1000): Promise<Response> {
    try {
        const res = await fetch(url);
        if (res.ok) return res;
        if (retries > 0 && res.status >= 500) {
            await new Promise(r => setTimeout(r, backoff));
            return fetchWithRetry(url, retries - 1, backoff * 2);
        }
        throw new Error(`Fetch failed: ${res.status}`);
    } catch (err) {
        if (retries > 0) {
            await new Promise(r => setTimeout(r, backoff));
            return fetchWithRetry(url, retries - 1, backoff * 2);
        }
        throw err;
    }
}

self.onmessage = async (e) => {
    const { type, group, noradId, hours } = e.data;

    if (type === 'INIT') {
        // Start the loop empty
        self.postMessage({ type: 'STATUS', message: 'Orbital Engine Ready' });
        self.postMessage({ type: 'INIT_DONE', count: 0 });
        startLoop();
    } else if (type === 'PROJECT_SATELLITE' && noradId) {
        computeProjection(noradId, hours || 24);
    } else if (type === 'GET_TELEMETRY' && noradId) {
        exportTelemetry(noradId);
    } else if (type === 'TOGGLE_GROUP' && group) {
        if (activeGroups.has(group)) {
            activeGroups.delete(group);
            rebuildSatrecs();
        } else {
            await loadGroup(group);
        }
    } else if (type === 'LOAD_GROUP' && group) {
        if (!activeGroups.has(group)) {
            await loadGroup(group);
        }
    } else if (type === 'CLEAR_GROUP') {
        activeGroups.clear();
        rebuildSatrecs();
    } else if (type === 'STOP') {
        stopLoop();
    }
};

async function loadGroup(group: string) {
    const url = getGroupUrl(group);
    if (!url) {
        self.postMessage({ type: 'ERROR', message: `Unknown group: ${group}` });
        return;
    }

    try {
        self.postMessage({ type: 'STATUS', message: `Synchronizing ${group.toUpperCase()}...` });
        
        // Use cache if available
        if (!tleCache.has(group)) {
            console.log(`[Worker] Fetching TLEs for group "${group}" from: ${url}`);
            
            const res = await fetchWithRetry(url);
            
            // Validate response content-type before parsing JSON
            const contentType = res.headers.get('content-type') ?? '';
            if (!contentType.includes('application/json')) {
                throw new Error(`Unexpected content-type from ${url}: ${contentType}`);
            }
            
            const tles = await res.json() as CelestrakTLE[];
            
            if (!Array.isArray(tles)) {
                throw new Error(`Expected array from ${url}, got: ${typeof tles}`);
            }
            
            console.log(`[Worker] Loaded ${tles.length} TLEs for group "${group}"`);
            tleCache.set(group, tles);
        }

        self.postMessage({ type: 'STATUS', message: `Processing ${group.toUpperCase()} telemetry...` });
        activeGroups.add(group);
        rebuildSatrecs();
    } catch (err) {
        console.error(`[Worker] loadGroup("${group}") failed:`, err);
        self.postMessage({ type: 'ERROR', message: `Link failed for ${group}: ${err}` });
    }
}


function rebuildSatrecs() {
    satrecs = [];
    let totalCount = 0;

    // To prevent duplicate satellites if multiple groups overlap, track by NORAD ID
    const seenIds = new Set<number>();
    const counts: Record<string, number> = {};

    satrecGroupColorMap.clear();

    for (const group of activeGroups) {
        let groupCount = 0;
        const tles = tleCache.get(group) || [];
        for (let i = 0; i < tles.length; i++) {
            const tle = tles[i];
            
            // Phase 6.29 - Performance Safety: Streaming Limit 
            // In a full production NORAD system we'd use frustum culling, but for now we clamp max size.
            if (satrecs.length >= 25000) break; 
            
            if (!seenIds.has(tle.NORAD_CAT_ID)) {
                seenIds.add(tle.NORAD_CAT_ID);
                try {
                    const satrec = satellite.twoline2satrec(tle.TLE_LINE1, tle.TLE_LINE2);
                    if (satrec && satrec.satnum !== undefined) {
                        satrecs.push(satrec);
                        satrecGroupColorMap.set(String(satrec.satnum), group);
                        totalCount++;
                        groupCount++;
                    }
                } catch {
                    // Ignore malformed TLEs
                }
            }
        }
        counts[group] = groupCount;
    }

    const formattedCount = new Intl.NumberFormat('en-US').format(totalCount);
    self.postMessage({ type: 'STATUS', message: `Tracking ${formattedCount} orbital targets` });
    self.postMessage({ type: 'INIT_DONE', count: totalCount });
    self.postMessage({ type: 'GROUP_COUNTS', counts });
}

function exportTelemetry(noradId: number) {
    const satrec = satrecs.find(s => String(s.satnum) === String(noradId));
    if (!satrec) return;

    const t0 = new Date();
    try {
        const pv = satellite.propagate(satrec, t0);
        if (pv.position && pv.velocity && typeof pv.position !== 'boolean' && typeof pv.velocity !== 'boolean') {
            const gmst = satellite.gstime(t0);
            const gd = satellite.eciToGeodetic(pv.position as satellite.EciVec3<number>, gmst);
            const vEcf = pv.velocity as satellite.EciVec3<number>;
            
            // Velocity magnitude in km/s
            const vel = Math.sqrt(vEcf.x*vEcf.x + vEcf.y*vEcf.y + vEcf.z*vEcf.z);
            
            // Inclination comes directly from satrec (radians to degrees)
            const incl = (satrec as any).inclo * (180 / Math.PI);

            (self as any).postMessage({
                type: 'TELEMETRY_DATA',
                data: {
                    id: noradId,
                    altitude: gd.height.toFixed(1),
                    velocity: vel.toFixed(2),
                    inclination: incl.toFixed(1)
                }
            });
        }
    } catch {
        // Drop bad math
    }
}

function computeProjection(noradId: number, hours: number) {
    const satrec = satrecs.find(s => String(s.satnum) === String(noradId));
    if (!satrec) {
        // We can't project what wasn't loaded in the engine
        return;
    }

    const t0 = new Date();
    const minutes = Math.floor(hours * 60);
    const positions = new Float32Array((minutes + 1) * 3);
    
    let validCount = 0;
    const scale = R_EARTH / EARTH_RADIUS_KM;

    for (let t = 0; t <= minutes; t++) {
        const futureTime = new Date(t0.getTime() + t * 60000);
        const gmst = satellite.gstime(futureTime);
        
        try {
            const pv = satellite.propagate(satrec, futureTime);
            if (pv.position && typeof pv.position !== 'boolean') {
                const ecef = satellite.eciToEcf(pv.position as satellite.EciVec3<number>, gmst);
                
                const idx = validCount * 3;
                positions[idx] = ecef.x * scale;
                positions[idx + 1] = ecef.z * scale;
                positions[idx + 2] = -ecef.y * scale;
                
                validCount++;
            }
        } catch {
            // Drop invalid steps
        }
    }

    if (validCount > 0) {
        const buf = positions.slice(0, validCount * 3).buffer;
        
        (self as any).postMessage({
            type: 'PROJECTION_UPDATE',
            noradId,
            positions: buf,
            count: validCount
        }, [buf]);
    }
}

function startLoop() {
    if (isRunning) return;
    isRunning = true;
    propagateStep(); // Force immediate tick
    loopInterval = setInterval(propagateStep, PROPAGATION_STEP_MS);
}

function stopLoop() {
    isRunning = false;
    if (loopInterval) clearInterval(loopInterval);
    loopInterval = null;
}

function propagateStep() {
    if (satrecs.length === 0) {
        // Avoid sending empty buffers repeatedly, but we should clear once
        // Actually, just send an empty buffer so the geometry shrinks.
        const buf0 = new ArrayBuffer(0);
        const buf1 = new ArrayBuffer(0);
        (self as any).postMessage({
            type: 'UPDATE',
            positions0: buf0,
            positions1: buf1,
            count: 0,
            timestamp: performance.now()
        }, [buf0, buf1]);
        return;
    }

    const t0 = new Date();
    const t1 = new Date(t0.getTime() + PROPAGATION_STEP_MS);
    
    const nowMs = performance.now();
    const shouldUpdateHeatmap = (nowMs - lastHeatmapTime) > HEATMAP_INTERVAL_MS;
    let heatmapData: Float32Array | null = shouldUpdateHeatmap ? new Float32Array(180 * 360) : null;
    
    const gmst0 = satellite.gstime(t0);
    const gmst1 = satellite.gstime(t1);
    
    const positions0 = new Float32Array(satrecs.length * 3);
    const positions1 = new Float32Array(satrecs.length * 3);
    const colors = new Float32Array(satrecs.length * 3);
    const satnums = new Float32Array(satrecs.length);
    
    let validCount = 0;
    const scale = R_EARTH / EARTH_RADIUS_KM;
    
    for (let i = 0; i < satrecs.length; i++) {
        const satrec = satrecs[i];
        try {
            const pv0 = satellite.propagate(satrec, t0);
            const pv1 = satellite.propagate(satrec, t1);
            
            if (pv0.position && typeof pv0.position !== 'boolean' && pv1.position && typeof pv1.position !== 'boolean') {
                const ecef0 = satellite.eciToEcf(pv0.position as satellite.EciVec3<number>, gmst0);
                const ecef1 = satellite.eciToEcf(pv1.position as satellite.EciVec3<number>, gmst1);
                
                const idx = validCount * 3;
                
                positions0[idx] = ecef0.x * scale;
                positions0[idx + 1] = ecef0.z * scale;
                positions0[idx + 2] = -ecef0.y * scale;

                positions1[idx] = ecef1.x * scale;
                positions1[idx + 1] = ecef1.z * scale;
                positions1[idx + 2] = -ecef1.y * scale;
                
                // Colorize based on tactical grouping
                const group = satrecGroupColorMap.get(String(satrec.satnum));
                
                // Starlink -> Cyan
                let r = 0.0, g = 1.0, b = 0.8; 
                
                if (group === 'defense') {
                    // Military -> Red
                    r = 1.0; g = 0.1; b = 0.1;   
                } else if (group === 'iss' || group === 'weather') {
                    // ISS & Weather -> Green
                    r = 0.0; g = 1.0; b = 0.4;   
                } else if (group === 'gps') {
                    // GPS -> Blue
                    r = 0.2; g = 0.4; b = 1.0;   
                } else if (group === 'communication') {
                    // Communication -> Purple
                    r = 0.8; g = 0.2; b = 1.0;
                } else if (group === 'observation') {
                    // Earth Observation -> Yellow
                    r = 1.0; g = 0.9; b = 0.1;
                } else if (group === 'geo') {
                    // Geostationary -> Orange
                    r = 1.0; g = 0.5; b = 0.0;
                } else if (group === 'scientific') {
                    // CubeSats -> White
                    r = 0.9; g = 0.9; b = 1.0;
                }

                colors[idx] = r;
                colors[idx + 1] = g;
                colors[idx + 2] = b;

                // Heatmap spatial density aggregation (5s throttle)
                if (shouldUpdateHeatmap && heatmapData) {
                    const lat = Math.atan2(ecef0.z, Math.sqrt(ecef0.x * ecef0.x + ecef0.y * ecef0.y));
                    const lon = Math.atan2(ecef0.y, ecef0.x);
                    
                    let latIdx = Math.floor((lat + Math.PI / 2) * (180 / Math.PI));
                    let lonIdx = Math.floor((lon + Math.PI) * (360 / (2 * Math.PI)));
                    
                    latIdx = Math.max(0, Math.min(179, latIdx));
                    lonIdx = Math.max(0, Math.min(359, lonIdx));
                    
                    heatmapData[latIdx * 360 + lonIdx]++;
                }

                satnums[validCount] = Number(satrec.satnum);
                validCount++;
            }
        } catch {
            // Drop invalid frames silently
        }
    }
    
    const propagationEndMs = performance.now();
    const propagationDuration = propagationEndMs - nowMs;

    if (validCount > 0) {
        const buf0 = positions0.slice(0, validCount * 3).buffer;
        const buf1 = positions1.slice(0, validCount * 3).buffer;
        const colBuf = colors.slice(0, validCount * 3).buffer;
        const satBuf = satnums.slice(0, validCount).buffer;
        
        (self as any).postMessage({
            type: 'UPDATE',
            positions0: buf0,
            positions1: buf1,
            colors: colBuf,
            satnums: satBuf,
            count: validCount,
            timestamp: performance.now(),
            propagationMs: propagationDuration
        }, [buf0, buf1, colBuf, satBuf]);
        
        if (shouldUpdateHeatmap && heatmapData) {
            let maxCount = 0;
            for (let j = 0; j < heatmapData.length; j++) {
                if (heatmapData[j] > maxCount) maxCount = heatmapData[j];
            }
            if (maxCount > 0) {
                for (let j = 0; j < heatmapData.length; j++) {
                    heatmapData[j] /= maxCount; // Normalize globally
                }
            }
            const hmBuf = heatmapData.buffer;
            (self as any).postMessage({
                type: 'HEATMAP_UPDATE',
                heatmapData: hmBuf
            }, [hmBuf]);
            lastHeatmapTime = nowMs;
        }
    }
}
