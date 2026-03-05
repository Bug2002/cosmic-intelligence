"use client";

import React, { useMemo } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Sphere } from "@react-three/drei";
import * as THREE from "three";

// --- CORE MATHEMATICS (Unchanged, Pure Truth) ---
function latLonToVector3(lat: number, lon: number, radius: number): THREE.Vector3 {
    // Standard ECEF conversion with +90 longitude phase shift to align 
    // web mercator textures to standard 3D polar coordinates.
    const phi = (90 - lat) * (Math.PI / 180);
    const theta = (lon + 90) * (Math.PI / 180);

    return new THREE.Vector3(
        -(radius * Math.sin(phi) * Math.cos(theta)),
        radius * Math.cos(phi),
        radius * Math.sin(phi) * Math.sin(theta)
    );
}

// Fixed dimensions
const R_EARTH = 2.0;
const R_ISS = 2.65; // High clearance visual radius

export default function MinimalOrbitalTest() {
    // 1. Static input data (Houston, TX roughly for ISS test)
    const testLat = 29.7604;
    const testLon = -95.3698;

    // 2. Compute absolute static position once. 
    // No React state, no re-renders, no useFrame loop.
    const staticIssPos = useMemo(() => {
        return latLonToVector3(testLat, testLon, R_ISS);
    }, [testLat, testLon]);

    return (
        <div className="w-full h-screen bg-black relative flex items-center justify-center">
            {/* UI Overlay verifying isolation */}
            <div className="absolute top-8 left-8 z-10 text-white font-mono text-xs max-w-sm bg-black/60 p-4 border border-white/20 backdrop-blur-md rounded">
                <h1 className="text-green-400 font-bold mb-2 uppercase tracking-widest">Minimal Orbital Test Live</h1>
                <ul className="space-y-1 mb-4 text-white/70">
                    <li>- Atmosphere: DISABLED</li>
                    <li>- Live API: DISABLED</li>
                    <li>- useFrame Logic: DISABLED</li>
                    <li>- Trail / HUD: DISABLED</li>
                    <li>- Additive/Normal Blending: DISABLED</li>
                    <li>- Rotation: DISABLED</li>
                </ul>
                <p className="text-blue-300">Target Lat: {testLat}</p>
                <p className="text-blue-300">Target Lon: {testLon}</p>
                <p className="text-blue-300 mt-2">Vector Magnitude: {staticIssPos.length().toFixed(2)} (R_ISS = 2.65)</p>
            </div>

            {/* Pure, stripped-down R3F Canvas */}
            <Canvas
                camera={{ position: [0, 0, 8], fov: 45, near: 0.1, far: 100 }}
                gl={{ antialias: true, alpha: false, toneMapping: THREE.NoToneMapping }}
            >
                {/* Basic definitive lighting */}
                <ambientLight intensity={0.5} />
                <directionalLight position={[10, 10, 10]} intensity={1.5} />

                {/* The Origin Group (ECEF Base Frame) */}
                <group>
                    {/* 1. The Core Earth Mesh - Solid, wireframe to prove geometry bounds */}
                    <mesh>
                        <sphereGeometry args={[R_EARTH, 64, 64]} />
                        <meshStandardMaterial color="#0b162c" wireframe={true} />
                    </mesh>

                    {/* 2. The Static ISS Marker (Tactical Overlay) */}
                    <mesh position={staticIssPos} renderOrder={999}>
                        <sphereGeometry args={[0.05, 16, 16]} />
                        <meshBasicMaterial color="#00ff99" depthTest={false} depthWrite={false} />
                    </mesh>

                    {/* 3. Orbit Track Line (Visual proof of the mathematical trajectory arc) */}
                    <mesh rotation={[0, 0, 0]}>
                        <torusGeometry args={[R_ISS, 0.005, 8, 128]} />
                        <meshBasicMaterial color="#ffffff" transparent opacity={0.2} />
                    </mesh>
                </group>

                {/* Unconstrained Camera Controls */}
                <OrbitControls
                    enableZoom={true}
                    minDistance={3.0}
                    maxDistance={15.0}
                    autoRotate={false}
                />
            </Canvas>
        </div>
    );
}
