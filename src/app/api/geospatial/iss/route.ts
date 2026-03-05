import { NextResponse } from 'next/server';
import { getISSVector } from '@/lib/services/issService';
import { evaluateOverheadConstellation, getOrbitalBearing, projectOrbitalPath, getSurfaceDistanceKm, getAngularSeparationDeg } from '@/lib/math/geospatial';

export async function POST(req: Request) {
    try {
        const body = await req.json();

        const { userLat, userLon } = body;

        // 1. Validate Types
        if (userLat === undefined || userLon === undefined) {
            return NextResponse.json({ error: "Missing userLat or userLon" }, { status: 400 });
        }

        if (typeof userLat !== 'number' || typeof userLon !== 'number') {
            return NextResponse.json({ error: "Coordinates must be numbers" }, { status: 400 });
        }

        if (isNaN(userLat) || isNaN(userLon)) {
            return NextResponse.json({ error: "Coordinates cannot be NaN" }, { status: 400 });
        }

        // 2. Validate Coordinate Bounds
        if (userLat < -90 || userLat > 90) {
            return NextResponse.json({ error: "Latitude must be between -90 and 90" }, { status: 400 });
        }
        if (userLon < -180 || userLon > 180) {
            return NextResponse.json({ error: "Longitude must be between -180 and 180" }, { status: 400 });
        }

        // 3. Fetch shared global ISS position vector
        const issVector = await getISSVector();
        const currentIss = issVector.current;
        const previousIss = issVector.previous;

        // 4. Compute Geometry
        const result = evaluateOverheadConstellation(
            userLat,
            userLon,
            currentIss.latitude,
            currentIss.longitude,
            currentIss.timestamp,
            currentIss.velocity,
            currentIss.altitude
        );

        // 5. Intelligent Forward Projection: Next 90 Minutes (Next Pass Engine)
        let nextPassEta = null;
        const projectedTrajectory: { lat: number; lon: number }[] = [];

        // Establish heading vector from T-60 tracking payload
        const bearingRad = getOrbitalBearing(
            previousIss.latitude, previousIss.longitude,
            currentIss.latitude, currentIss.longitude
        );

        // Conduct a minute-by-minute orbital sweep prediction
        for (let forwardMin = 1; forwardMin <= 90; forwardMin++) {
            const projectedPoint = projectOrbitalPath(
                currentIss.latitude,
                currentIss.longitude,
                bearingRad,
                currentIss.velocity,
                currentIss.altitude,
                forwardMin
            );

            // Capture the 15-minute active projection window for the 3D Arc
            if (forwardMin <= 15) {
                projectedTrajectory.push({ lat: projectedPoint.lat, lon: projectedPoint.lon });
            }

            if (!result.withinSkyRegion && !nextPassEta) {
                const projectedDistanceKm = getSurfaceDistanceKm(userLat, userLon, projectedPoint.lat, projectedPoint.lon);
                const projectedSeparation = getAngularSeparationDeg(projectedDistanceKm, currentIss.altitude);

                // Threshold cross detection
                if (projectedSeparation <= 15) {
                    const etaComponentH = Math.floor(forwardMin / 60);
                    const etaComponentM = forwardMin % 60;
                    nextPassEta = `~${etaComponentH > 0 ? `${etaComponentH}h ` : ''}${etaComponentM}m 00s`;
                }
            }
        }

        // 6. Return sanitized payload mapped to client requirements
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
            projectedTrajectory: projectedTrajectory
        });

    } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        console.error("[Geospatial API Error]", msg);
        return NextResponse.json({ error: msg || "Failed to process geospatial request." }, { status: 500 });
    }
}
