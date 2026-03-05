export const EARTH_RADIUS_KM = 6371;
export const ISS_ALTITUDE_KM = 408;

/**
 * Converts degrees to radians.
 */
export function toRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
}

/**
 * Converts radians to degrees.
 */
export function toDegrees(radians: number): number {
    return radians * (180 / Math.PI);
}

/**
 * Computes the great-circle surface distance between two coordinates using the Haversine formula.
 */
export function getSurfaceDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const dLat = toRadians(lat2 - lat1);
    const dLon = toRadians(lon2 - lon1);

    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return EARTH_RADIUS_KM * c;
}

/**
 * Calculates the angular separation from Zenith (0 degrees is straight up, 90 is directly on the horizon)
 * using the Law of Cosines extended to a spherical geometry mapping Earth's curve.
 */
export function getAngularSeparationDeg(surfaceDistanceKm: number, altitudeKm: number): number {
    if (surfaceDistanceKm === 0) return 0; // Directly overhead

    // Central angle subtended at Earth's center in radians
    const centralAngleRad = surfaceDistanceKm / EARTH_RADIUS_KM;

    const rOrbit = EARTH_RADIUS_KM + altitudeKm;

    // Slant distance from observer surface to the target object using Law of Cosines
    // d^2 = R^2 + (R+h)^2 - 2*R*(R+h)*cos(central)
    const slantDistanceSq =
        Math.pow(EARTH_RADIUS_KM, 2) +
        Math.pow(rOrbit, 2) -
        (2 * EARTH_RADIUS_KM * rOrbit * Math.cos(centralAngleRad));

    const slantDistance = Math.sqrt(slantDistanceSq);

    // Law of Sines to find Elevation Angle (from horizon)
    // sin(zenith) / (R+h) = sin(centralAngle) / slantDistance
    const sinZenith = (rOrbit * Math.sin(centralAngleRad)) / slantDistance;

    // Safety clamp to avoid floating-point errors pushing value beyond standard arcsin bounds
    const clampedSinZenith = Math.max(-1, Math.min(1, sinZenith));

    // Elevation above horizon in radians
    const elevationRad = Math.asin(clampedSinZenith);

    // Zenith angle (0 is overhead) = 90 - elevation in degrees
    const angularSeparationDeg = 90 - (elevationRad * (180 / Math.PI));

    return angularSeparationDeg;
}

/**
 * Computes initial bearing (heading) from point 1 to point 2 on a great circle.
 * Assumes latitudes and longitudes are in degrees.
 * Returns bearing in radians.
 */
export function getOrbitalBearing(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const lat1Rad = toRadians(lat1);
    const lon1Rad = toRadians(lon1);
    const lat2Rad = toRadians(lat2);
    const lon2Rad = toRadians(lon2);

    const y = Math.sin(lon2Rad - lon1Rad) * Math.cos(lat2Rad);
    const x = Math.cos(lat1Rad) * Math.sin(lat2Rad) - Math.sin(lat1Rad) * Math.cos(lat2Rad) * Math.cos(lon2Rad - lon1Rad);

    return Math.atan2(y, x); // radians
}

/**
 * Projects a new coordinate along a great circle given an initial coordinate, bearing, and distance.
 * Also compensates for Earth's rotation (15 degrees per hour westward).
 */
export function projectOrbitalPath(
    latDeg: number,
    lonDeg: number,
    bearingRad: number,
    velocityKmh: number,
    altitudeKm: number,
    projectedTimeMinutes: number
): { lat: number; lon: number } {
    const latRad = toRadians(latDeg);
    const lonRad = toRadians(lonDeg);

    const rOrbit = EARTH_RADIUS_KM + altitudeKm;
    const velocityKmS = velocityKmh / 3600;
    const timeSeconds = projectedTimeMinutes * 60;

    // Distance traveled along orbit
    const distanceKm = velocityKmS * timeSeconds;
    const angularDist = distanceKm / rOrbit;

    // New Latitude
    const pLatRad = Math.asin(
        Math.sin(latRad) * Math.cos(angularDist) +
        Math.cos(latRad) * Math.sin(angularDist) * Math.cos(bearingRad)
    );

    // New Longitude
    let pLonRad = lonRad + Math.atan2(
        Math.sin(bearingRad) * Math.sin(angularDist) * Math.cos(latRad),
        Math.cos(angularDist) - Math.sin(latRad) * Math.sin(pLatRad)
    );

    // Earth's rotation compensation
    // Earth rotates ~15 deg/hr to the East, meaning ground track shifts West.
    const earthRotationRad = toRadians(15 * (projectedTimeMinutes / 60));
    pLonRad -= earthRotationRad;

    // Normalize longitude between -180 and +180
    pLonRad = (pLonRad + 3 * Math.PI) % (2 * Math.PI) - Math.PI;

    return {
        lat: toDegrees(pLatRad),
        lon: toDegrees(pLonRad)
    };
}

export interface GeospatialResult {
    surfaceDistanceKm: number;
    angularSeparationDeg: number;
    withinSkyRegion: boolean;
    issLat: number;
    issLon: number;
    timestampUTC: string;
    velocityKmh: number;
    altitudeKm: number;
}

/**
 * Core processor for the Geospatial Pipeline
 * Enforces angular restrictions and strict Earth curvature math.
 */
export function evaluateOverheadConstellation(
    userLat: number,
    userLon: number,
    issLat: number,
    issLon: number,
    timestampS: number, // Unix format standard returned by WhereTheISS API natively
    velocityKmh: number,
    altitudeKm: number
): GeospatialResult {
    const surfaceDistanceKm = getSurfaceDistanceKm(userLat, userLon, issLat, issLon);
    const angularSeparationDeg = getAngularSeparationDeg(surfaceDistanceKm, altitudeKm);

    // Strict Orbital Proximity Constraints:
    // 1. Must be less than 1000km over the surface curve.
    // 2. Must not fall more than 15 degrees from straight-overhead Zenith.
    const withinSkyRegion = surfaceDistanceKm <= 1000 && angularSeparationDeg <= 15;

    return {
        surfaceDistanceKm,
        angularSeparationDeg,
        withinSkyRegion,
        issLat,
        issLon,
        timestampUTC: new Date(timestampS * 1000).toISOString(),
        velocityKmh,
        altitudeKm
    };
}
