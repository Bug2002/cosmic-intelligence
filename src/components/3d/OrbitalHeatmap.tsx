"use client";

import { useEffect, useRef, useMemo } from "react";
import * as THREE from "three";
import { useOrbitalStore } from "@/store/useOrbitalStore";

const vertexShader = `
    varying vec2 vUv;
    void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
`;

const fragmentShader = `
    uniform sampler2D uHeatmap;
    varying vec2 vUv;

    void main() {
        // Read the normalized density value from the red channel
        float d = texture2D(uHeatmap, vUv).r;
        
        // Intensity Threshold to slice off zero-noise outer edges
        if (d < 0.01) discard;

        // Space Age Heatmap Gradient: Deep Blue -> Emerald -> Sun Yellow -> Magma Red
        vec3 color = vec3(0.0);
        
        color = mix(vec3(0.0, 0.1, 0.8), vec3(0.0, 0.8, 1.0), smoothstep(0.01, 0.2, d));  // Deep Blue to Cyan
        color = mix(color, vec3(0.2, 1.0, 0.2), smoothstep(0.2, 0.5, d));                 // Cyan to Emerald
        color = mix(color, vec3(1.0, 0.8, 0.0), smoothstep(0.5, 0.8, d));                 // Emerald to Yellow
        color = mix(color, vec3(1.0, 0.1, 0.0), smoothstep(0.8, 1.0, d));                 // Yellow to Red
        
        // Alpha scale ramps sharply to make dense centers opaque and borders volumetric
        float alpha = d * 0.8;
        
        gl_FragColor = vec4(color, alpha);
    }
`;

export function OrbitalHeatmap() {
    const showHeatmap = useOrbitalStore(s => s.showHeatmap);
    const heatmapData = useOrbitalStore(s => s.heatmapData);
    
    const materialRef = useRef<THREE.ShaderMaterial>(null);
    const textureRef = useRef<THREE.DataTexture | null>(null);

    // Default black texture mapping to avoid WebGL compiler complaints before worker boot
    const initialData = useMemo(() => new Float32Array(180 * 360), []);

    useEffect(() => {
        if (!materialRef.current) return;
        
        if (!textureRef.current) {
            textureRef.current = new THREE.DataTexture(
                initialData, 
                360, 
                180, 
                THREE.RedFormat, 
                THREE.FloatType
            );
            // Flip Y is often required since geographic lat/lon aligns inversely to WebGL UV maps
            textureRef.current.flipY = true;
            textureRef.current.needsUpdate = true;
            materialRef.current.uniforms.uHeatmap.value = textureRef.current;
        }

        if (heatmapData) {
            // Directly hot-swap the 180x360 typed array array into the existing GPU texture space
            textureRef.current.image.data = heatmapData;
            textureRef.current.needsUpdate = true;
        }
    }, [heatmapData, initialData]);

    if (!showHeatmap) return null;

    const uniforms = {
        uHeatmap: { value: null }
    };

    return (
        <mesh renderOrder={6}>
            <sphereGeometry args={[2.002, 64, 64]} />
            <shaderMaterial
                ref={materialRef}
                vertexShader={vertexShader}
                fragmentShader={fragmentShader}
                uniforms={uniforms}
                transparent={true}
                depthWrite={false}
                blending={THREE.AdditiveBlending}
            />
        </mesh>
    );
}
