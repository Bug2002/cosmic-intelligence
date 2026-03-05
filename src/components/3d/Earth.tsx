"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Sphere, Stars } from "@react-three/drei";
import * as THREE from "three";

export default function Earth() {
    const earthRef = useRef<THREE.Mesh>(null);
    const cloudsRef = useRef<THREE.Mesh>(null);

    useFrame(({ clock }) => {
        const elapsedTime = clock.getElapsedTime();
        if (earthRef.current) {
            earthRef.current.rotation.y = elapsedTime / 10;
        }
        if (cloudsRef.current) {
            cloudsRef.current.rotation.y = elapsedTime / 8;
        }
    });

    return (
        <>
            <ambientLight intensity={0.2} />
            <directionalLight position={[5, 3, 5]} intensity={1.5} color="#ffffff" />
            <pointLight position={[-5, -3, -5]} intensity={0.5} color="#00f0ff" />

            {/* Background Stars */}
            <Stars radius={100} depth={50} count={5000} factor={4} saturation={0} fade speed={1} />

            <group>
                {/* Core Earth Sphere - stylized dark neon theme */}
                <Sphere ref={earthRef} args={[2, 64, 64]}>
                    <meshStandardMaterial
                        color="#0b0f19"
                        emissive="#004466"
                        emissiveIntensity={0.2}
                        roughness={0.8}
                        metalness={0.2}
                        wireframe={true}
                        transparent
                        opacity={0.3}
                    />
                </Sphere>

                {/* Outer glowing shell/atmosphere */}
                <Sphere ref={cloudsRef} args={[2.05, 64, 64]}>
                    <meshPhongMaterial
                        color="#00f0ff"
                        transparent
                        opacity={0.1}
                        blending={THREE.AdditiveBlending}
                        side={THREE.BackSide}
                    />
                </Sphere>
            </group>
        </>
    );
}
