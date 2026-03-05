/**
 * Pass Prediction Engine (Phase 6.26)
 * Uses NASA/Heavens-Above style adaptive stepping algorithms.
 */
import * as satellite from 'satellite.js';
import { SatRec } from 'satellite.js';

export interface PassDetails {
    riseTime: Date;
    peakTime: Date;
    setTime: Date;
    maxElevation: number;
    durationSeconds: number;
}

/**
 * Calculates the satellite elevation relative to the observer at a specific time.
 */
export function getElevation(
    satrec: SatRec,
    date: Date,
    observerGd: { longitude: number; latitude: number; height: number }
): number | null {
    const pv = satellite.propagate(satrec, date);
    if (!pv || typeof pv.position !== 'object') return null;

    const gmst = satellite.gstime(date);
    const ecef = satellite.eciToEcf(pv.position, gmst);
    const lookAngles = satellite.ecfToLookAngles(observerGd, ecef);

    return satellite.degreesLat(lookAngles.elevation);
}

/**
 * Predicts the next visible pass for a satellite over a given location.
 * Uses adaptive stepping: 60-second coarse scan, then 1-second refinement.
 */
export function predictNextPass(
    satrec: SatRec,
    observerLatDeg: number,
    observerLonDeg: number,
    maxHours: number = 24
): PassDetails | null {
    const observerGd = {
        longitude: satellite.degreesToRadians(observerLonDeg),
        latitude: satellite.degreesToRadians(observerLatDeg),
        height: 0, // Assume sea level for basic prediction
    };

    const now = new Date();
    const endTime = now.getTime() + maxHours * 60 * 60 * 1000;

    let t = now.getTime();
    let isPassActive = false;
    let currentPass: Partial<PassDetails> = {};
    let peakElevation = -90;

    // Step 1: Coarse Scan (60s)
    while (t < endTime) {
        const date = new Date(t);
        const elevation = getElevation(satrec, date, observerGd);

        if (elevation === null) {
            t += 60 * 1000;
            continue;
        }

        if (elevation > 0 && !isPassActive) {
            // Horizon crossed upwards - we found a candidate!
            // Step 2: Refine the rise time (walk back in 1s steps)
            isPassActive = true;
            let refineT = t;
            while (refineT > t - 60000) {
                const stepEl = getElevation(satrec, new Date(refineT), observerGd);
                if (stepEl !== null && stepEl <= 0) break;
                refineT -= 1000;
            }
            currentPass.riseTime = new Date(refineT + 1000); // the moment it crossed > 0
            peakElevation = elevation;
            currentPass.peakTime = date;

            // Continue the coarse loop but switch to tracking the active pass
            t += 60 * 1000;
            continue;
        }

        if (isPassActive && elevation > 0) {
            // Track the peak
            if (elevation > peakElevation) {
                peakElevation = elevation;
                currentPass.peakTime = date;
            }
        }

        if (isPassActive && elevation <= 0) {
            // Horizon crossed downwards - pass is ending
            // Step 2: Refine the set time (walk back in 1s steps)
            let refineT = t;
            while (refineT > t - 60000) {
                const stepEl = getElevation(satrec, new Date(refineT), observerGd);
                if (stepEl !== null && stepEl > 0) break;
                refineT -= 1000;
            }
            currentPass.setTime = new Date(refineT + 1000); // the moment it dropped <= 0

            // Finalize and return
            if (currentPass.riseTime && currentPass.setTime && currentPass.peakTime) {
                return {
                    riseTime: currentPass.riseTime,
                    peakTime: currentPass.peakTime,
                    setTime: currentPass.setTime,
                    maxElevation: peakElevation,
                    durationSeconds: (currentPass.setTime.getTime() - currentPass.riseTime.getTime()) / 1000
                };
            }
            // If something went wrong, reset and keep looking
            isPassActive = false;
            currentPass = {};
        }

        t += 60 * 1000;
    }

    return null; // No pass found in window
}
