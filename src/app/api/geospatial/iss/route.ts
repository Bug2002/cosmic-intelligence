import { NextResponse } from 'next/server';
import { getISSVector } from '@/lib/services/issService';
import { evaluateOverheadConstellation, getOrbitalBearing, projectOrbitalPath, getSurfaceDistanceKm, getAngularSeparationDeg } from '@/lib/math/geospatial';

export async function POST(req: Request) {
    try {
        const body = await req.json();

        const { userLat, userLon } = body;

        if (userLat === undefined || userLon === undefined) {
            return NextResponse.json({ error: "Missing userLat or userLon" }, { status: 400 });
        }

        if (typeof userLat !== 'number' || typeof userLon !== 'number') {
            return NextResponse.json({ error: "Coordinates must be numbers" }, { status: 400 });
        }

        if (isNaN(userLat) || isNaN(userLon)) {
            return NextResponse.json({ error: "Coordinates cannot be NaN" }, { status: 400 });
        }

        if (userLat < -90 || userLat > 90) {
            return NextResponse.json({ error: "Latitude must be between -90 and 90" }, { status: 400 });
        }
        if (userLon < -180 || userLon > 180) {
            return NextResponse.json({ error: "Longitude must be between -180 and 180" }, { status: 400 });
        }

        // Fetch ISS position with full fallback chain (live → cache → TLE propagation)
        const issVector = await getISSVector();
        const currentIss = issVector.current;
        const previousIss = issVector.previous;
        const telemetrySource = issVector.source; // 'live' | 'cache' | 'tle-propagation'

        const result = evaluateOverheadConstellation(
            userLat,
            userLon,
            currentIss.latitude,
            currentIss.longitude,
            currentIss.timestamp,
            currentIss.velocity,
            currentIss.altitude
        );

        let nextPassEta = null;
        const projectedTrajectory: { lat: number; lon: number }[] = [];

        const bearingRad = getOrbitalBearing(
            previousIss.latitude, previousIss.longitude,
            currentIss.latitude, currentIss.longitude
        );

        for (let forwardMin = 1; forwardMin <= 90; forwardMin++) {
            const projectedPoint = projectOrbitalPath(
                currentIss.latitude,
                currentIss.longitude,
                bearingRad,
                currentIss.velocity,
                currentIss.altitude,
                forwardMin
            );

            if (forwardMin <= 15) {
                projectedTrajectory.push({ lat: projectedPoint.lat, lon: projectedPoint.lon });
            }

            if (!result.withinSkyRegion && !nextPassEta) {
                const projectedDistanceKm = getSurfaceDistanceKm(userLat, userLon, projectedPoint.lat, projectedPoint.lon);
                const projectedSeparation = getAngularSeparationDeg(projectedDistanceKm, currentIss.altitude);

                if (projectedSeparation <= 15) {
                    const etaComponentH = Math.floor(forwardMin / 60);
                    const etaComponentM = forwardMin % 60;
                    nextPassEta = `~${etaComponentH > 0 ? `${etaComponentH}h ` : ''}${etaComponentM}m 00s`;
                }
            }
        }

        return NextResponse.json({
            userLat,
            userLon,
            issLat: result.issLat,
            issLon: result.issLon,
            surfaceDistanceKm: parseFloat(result.surfaceDistanceKm.toFixed(2)),
            angularSeparationDeg: parseFloat(result.angularSeparationDeg.toFixed(2)),
            withinSkyRegion: result.withinSkyRegion,
            timestampUTC: result.timestampUTC,
            nextPassEta: nextPassEta,
            issVisibility: currentIss.visibility,
            projectedTrajectory: projectedTrajectory,
            telemetrySource: telemetrySource
        });

    } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        console.error("[Geospatial API Error]", msg);
        // Return a graceful degraded response instead of 500 to prevent UI crash
        return NextResponse.json({
            error: msg || "Failed to process geospatial request.",
            telemetrySource: 'unavailable',
            status: 'degraded'
        }, { status: 200 });
    }
}
