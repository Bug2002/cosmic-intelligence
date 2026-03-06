"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { Line } from "@react-three/drei";
import { useOrbitalStore } from "@/store/useOrbitalStore";

export function OrbitalProjectionPath() {
    const showProjection = useOrbitalStore(s => s.showProjection);
    const projectedPath = useOrbitalStore(s => s.projectedPath);

    const points = useMemo(() => {
        if (!projectedPath) return [];
        const pts: THREE.Vector3[] = [];
        // The Float32Array contains `[x, y, z]` for every 1 minute into the future
        for (let i = 0; i < projectedPath.length; i += 3) {
            pts.push(new THREE.Vector3(projectedPath[i], projectedPath[i+1], projectedPath[i+2]));
        }
        return pts;
    }, [projectedPath]);

    if (!showProjection || points.length === 0) return null;

    // Segment the massive 24-hour sweep mathematically 
    // 0 -> 90 mins (Immediate active orbit cycle)
    const pointsImmediate = points.slice(0, 91);
    
    // 90 -> 1440 mins (The remaining 22+ hour predictive mesh)
    const pointsPredictive = points.slice(90);

    return (
        <group>
            {/* Immediate 90-Minute Tactical Flight Path */}
            {pointsImmediate.length > 1 && (
                <Line
                    points={pointsImmediate}
                    color="#00ffff"
                    lineWidth={2.5}
                    transparent={true}
                    opacity={0.9}
                    renderOrder={10}
                />
            )}
            
            {/* Extended 24-Hour Projected Orbit Shell */}
            {pointsPredictive.length > 1 && (
                <Line
                    points={pointsPredictive}
                    color="#ffffff"
                    lineWidth={1.5}
                    dashed={true}
                    dashSize={0.5}
                    gapSize={0.5}
                    transparent={true}
                    opacity={0.2}
                    renderOrder={9}
                />
            )}
        </group>
    );
}
