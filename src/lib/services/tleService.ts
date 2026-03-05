/**
 * TLE Propagation Service (Phase 6.23)
 * Provides satellite.js SGP4 propagation utilities.
 * Used as a shared module — actual fetching and arc computation
 * happens in GeoEarthPreview.tsx via dynamic import to avoid SSR issues.
 */

import * as satellite from 'satellite.js';
import * as THREE from 'three';

/**
 * Convert an ECI position (km) to a Three.js Vector3 in globe scene units.
 * Scene uses R_EARTH = 2.0 for a real Earth radius of ~6371 km.
 * Axis mapping: ECI (x, y, z) → scene (x, z, -y) to align with Three.js coordinate conventions.
 */
export function eciToSceneVector(
    eciPos: { x: number; y: number; z: number },
    gmst: number,
    R_ISS: number
): THREE.Vector3 {
    const ecef = satellite.eciToEcf(eciPos, gmst);
    return new THREE.Vector3(ecef.x, ecef.z, -ecef.y).normalize().multiplyScalar(R_ISS);
}

/**
 * Get just the current ISS position in scene space from TLE propagation.
 */
export function propagateCurrentPosition(
    line1: string,
    line2: string,
    R_ISS: number
): THREE.Vector3 | null {
    const satrec = satellite.twoline2satrec(line1, line2);
    const now = new Date();
    const posAndVel = satellite.propagate(satrec, now);
    if (typeof posAndVel.position !== 'object') return null;

    const gmst = satellite.gstime(now);
    return eciToSceneVector(posAndVel.position, gmst, R_ISS);
}
