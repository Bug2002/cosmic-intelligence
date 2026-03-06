"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { useOrbitalStore } from "@/store/useOrbitalStore";

const R_EARTH = 2.0;
const EARTH_RADIUS_KM = 6371;

export function OrbitalShells() {
    const activeGroups = useOrbitalStore(s => s.activeGroups);

    const showStarlinkShell = activeGroups.includes('starlink');
    const showGeoShell = activeGroups.includes('geo');

    // Starlink typically at 550km
    const starlinkAlt = 550;
    const starlinkRadius = R_EARTH + (starlinkAlt / EARTH_RADIUS_KM) * R_EARTH;

    // GEO at 35,786km
    const geoAlt = 35786;
    const geoRadius = R_EARTH + (geoAlt / EARTH_RADIUS_KM) * R_EARTH;

    return (
        <group>
            {/* LEO Shell (Starlink) */}
            {showStarlinkShell && (
                <mesh rotation={[Math.PI / 2, 0, 0]}>
                    <ringGeometry args={[starlinkRadius - 0.002, starlinkRadius + 0.002, 128]} />
                    <meshBasicMaterial 
                        color="#00ffff" 
                        transparent={true} 
                        opacity={0.05} 
                        side={THREE.DoubleSide}
                        depthWrite={false}
                    />
                </mesh>
            )}

            {/* GEO Belt Shell */}
            {showGeoShell && (
                <mesh rotation={[Math.PI / 2, 0, 0]}>
                    <ringGeometry args={[geoRadius - 0.01, geoRadius + 0.01, 256]} />
                    <meshBasicMaterial 
                        color="#ff9900" 
                        transparent={true} 
                        opacity={0.08} 
                        side={THREE.DoubleSide}
                        depthWrite={false}
                    />
                </mesh>
            )}

            {/* Subtle Latitude Grid Lines for GEO belt context could be added here */}
        </group>
    );
}
