"use client";

import { useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Sphere, Line } from "@react-three/drei";
import * as THREE from "three";

type PlanetProps = {
    name: string;
    color: string;
    radius: number;
    distance: number;
    speed: number;
    onClick: (name: string) => void;
};

function Planet({ name, color, radius, distance, speed, onClick }: PlanetProps) {
    const planetRef = useRef<THREE.Group>(null);

    // Orbit path points
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= 64; i++) {
        const angle = (i / 64) * 2 * Math.PI;
        points.push(new THREE.Vector3(Math.cos(angle) * distance, 0, Math.sin(angle) * distance));
    }

    useFrame(({ clock }) => {
        if (planetRef.current) {
            const t = clock.getElapsedTime() * speed;
            planetRef.current.position.x = Math.cos(t) * distance;
            planetRef.current.position.z = Math.sin(t) * distance;

            // Local rotation
            if (planetRef.current.children[0]) {
                planetRef.current.children[0].rotation.y += 0.01;
            }
        }
    });

    return (
        <group>
            <Line points={points} color="#ffffff" opacity={0.1} transparent lineWidth={1} />
            <group ref={planetRef} onClick={(e) => { e.stopPropagation(); onClick(name); }}>
                <Sphere args={[radius, 32, 32]}>
                    <meshStandardMaterial
                        color={color}
                        roughness={0.7}
                        metalness={0.2}
                        emissive={color}
                        emissiveIntensity={0.2}
                    />
                </Sphere>
            </group>
        </group>
    );
}

export default function SolarSystem({ onSelectPlanet }: { onSelectPlanet: (name: string) => void }) {
    const sunRef = useRef<THREE.Mesh>(null);

    useFrame(({ clock }) => {
        if (sunRef.current) {
            sunRef.current.rotation.y = clock.getElapsedTime() * 0.05;
        }
    });

    return (
        <>
            <ambientLight intensity={0.1} />
            <pointLight position={[0, 0, 0]} intensity={2} color="#ffddaa" distance={50} decay={2} />

            {/* The Sun */}
            <Sphere ref={sunRef} args={[1.5, 32, 32]} position={[0, 0, 0]}>
                <meshBasicMaterial color="#ffaa00" />
            </Sphere>

            {/* Planets */}
            <Planet name="Mercury" color="#a8a8a8" radius={0.2} distance={2.5} speed={0.8} onClick={onSelectPlanet} />
            <Planet name="Venus" color="#e3bb76" radius={0.3} distance={3.5} speed={0.6} onClick={onSelectPlanet} />
            <Planet name="Earth" color="#00f0ff" radius={0.35} distance={4.8} speed={0.4} onClick={onSelectPlanet} />
            <Planet name="Mars" color="#ef4444" radius={0.25} distance={6.0} speed={0.3} onClick={onSelectPlanet} />
            <Planet name="Jupiter" color="#c88b3a" radius={0.8} distance={8.5} speed={0.15} onClick={onSelectPlanet} />
            <Planet name="Saturn" color="#eaddb8" radius={0.7} distance={11.0} speed={0.1} onClick={onSelectPlanet} />
        </>
    );
}
