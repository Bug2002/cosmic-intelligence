"use client";

import { useEffect, useRef, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useOrbitalStore } from "@/store/useOrbitalStore";
import { Activity, Satellite } from "lucide-react";

const vertexShader = `
    attribute vec3 position1;
    attribute vec3 color;
    uniform float uAlpha;
    varying vec3 vColor;
    
    void main() {
        // NASA Eyes trick: linearly interpolate between t0 and t1 exact physics frames
        vec3 finalPos = mix(position, position1, clamp(uAlpha, 0.0, 1.0));
        
        // Pass the calculated worker color into the fragment pipeline
        vColor = color;
        
        vec4 mvPosition = modelViewMatrix * vec4(finalPos, 1.0);
        
        // Hardware size attenuation for depth
        gl_PointSize = (2.2 / -mvPosition.z);
        gl_Position = projectionMatrix * mvPosition;
    }
`;

const fragmentShader = `
    varying vec3 vColor;
    void main() {
        // Discard fragments outside a perfect circle
        float dist = length(gl_PointCoord - vec2(0.5));
        if (dist > 0.5) discard;
        
        // Soft anti-aliased edge (0.6 max opacity)
        float alpha = smoothstep(0.5, 0.1, dist) * 0.5;
        gl_FragColor = vec4(vColor, alpha);
    }
`;

export function Constellation() {
    const pointsRef = useRef<THREE.Points>(null);
    const geometryRef = useRef<THREE.BufferGeometry>(null);
    const materialRef = useRef<THREE.ShaderMaterial>(null);

    const activeGroups = useOrbitalStore(s => s.activeGroups);
    const workerRef = useRef<Worker>(null);

    // Initialize Web Worker and listener
    useEffect(() => {
        const worker = new Worker(new URL('../../lib/workers/orbitalWorker.ts', import.meta.url));
        workerRef.current = worker;

        worker.onmessage = (e) => {
            const { type, message, positions0, positions1, colors, satnums, heatmapData, noradId, positions, count, timestamp, propagationMs } = e.data;

            if (type === 'STATUS') {
                useOrbitalStore.getState().setStatus(message);
            } else if (type === 'INIT_DONE') {
                useOrbitalStore.getState().setInitialized(true);
                // Hydrate initial groups upon boot
                const currentGroups = useOrbitalStore.getState().activeGroups;
                currentGroups.forEach(group => worker.postMessage({ type: 'LOAD_GROUP', group }));
            } else if (type === 'UPDATE') {
                const arr0 = new Float32Array(positions0);
                const arr1 = new Float32Array(positions1);
                const colArr = new Float32Array(colors);
                const satArr = new Float32Array(satnums);
                // Generate the anchor timestamp locally to avoid Worker/Main runtime drift
                useOrbitalStore.getState().setPositions(arr0, arr1, colArr, satArr, count, performance.now(), propagationMs || 0);
            } else if (type === 'HEATMAP_UPDATE') {
                const hmArr = new Float32Array(heatmapData);
                useOrbitalStore.getState().setHeatmapData(hmArr);
            } else if (type === 'GROUP_COUNTS') {
                useOrbitalStore.getState().setGroupCounts(e.data.counts);
                // Clear loading states
                const currentLoading = useOrbitalStore.getState().loadingGroups;
                currentLoading.forEach(g => useOrbitalStore.getState().setLoadingGroup(g, false));
            } else if (type === 'TELEMETRY_DATA') {
                useOrbitalStore.getState().setHoverTelemetry(e.data.data);
            } else if (type === 'PROJECTION_UPDATE') {
                if (noradId === useOrbitalStore.getState().projectedSatelliteId) {
                    const posArr = new Float32Array(positions);
                    useOrbitalStore.getState().setProjectedPath(posArr);
                }
            } else if (type === 'ERROR') {
                useOrbitalStore.getState().setStatus(`Error: ${message}`);
                // Clear loading states on error too
                const currentLoading = useOrbitalStore.getState().loadingGroups;
                currentLoading.forEach(g => useOrbitalStore.getState().setLoadingGroup(g, false));
            }
        };

        worker.postMessage({ type: 'INIT' });

        return () => {
            worker.postMessage({ type: 'STOP' });
            worker.terminate();
        };
    }, []);

    // Sync UI group toggles with Worker pipeline
    const prevActiveRef = useRef<string[]>([]);
    useEffect(() => {
        const worker = workerRef.current;
        if (!worker || !useOrbitalStore.getState().isInitialized) return;
        
        // Track what was added since last sync
        const newlyAdded = activeGroups.filter(g => !prevActiveRef.current.includes(g));
        newlyAdded.forEach(group => useOrbitalStore.getState().setLoadingGroup(group, true));
        prevActiveRef.current = activeGroups;

        worker.postMessage({ type: 'CLEAR_GROUP' });
        activeGroups.forEach(group => worker.postMessage({ type: 'LOAD_GROUP', group }));
    }, [activeGroups]);

    const uniforms = useMemo(() => ({
        uAlpha: { value: 0.0 }
    }), []);

    // Frame update loop - interpolates on the GPU at 60/120Hz while worker updates at 1Hz
    useFrame(() => {
        const { positions0, positions1, colors, count, timestamp } = useOrbitalStore.getState();
        if (!geometryRef.current || !materialRef.current || !positions0 || !positions1 || !colors || count === 0) return;

        // Upload new buffers ONLY if they aren't already attached
        // WebGL automatically manages this array buffer if we replace the attribute
        const currentCount = geometryRef.current.attributes.position?.count || 0;
        
        if (currentCount !== count) {
            geometryRef.current.setAttribute('position', new THREE.BufferAttribute(positions0, 3));
            geometryRef.current.setAttribute('position1', new THREE.BufferAttribute(positions1, 3));
            geometryRef.current.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        } else {
            // Hot swap buffers into the active attribute to avoid GC thrashing
            (geometryRef.current.attributes.position as THREE.BufferAttribute).array = positions0;
            (geometryRef.current.attributes.position as THREE.BufferAttribute).needsUpdate = true;
            
            (geometryRef.current.attributes.position1 as THREE.BufferAttribute).array = positions1;
            (geometryRef.current.attributes.position1 as THREE.BufferAttribute).needsUpdate = true;

            (geometryRef.current.attributes.color as THREE.BufferAttribute).array = colors;
            (geometryRef.current.attributes.color as THREE.BufferAttribute).needsUpdate = true;
        }
        
        // Calculate interpolation alpha (propagation interval is 1s / 1000ms)
        const ageMs = performance.now() - timestamp;
        materialRef.current.uniforms.uAlpha.value = ageMs / 1000.0;
        
        if (pointsRef.current) {
            pointsRef.current.geometry = geometryRef.current;
        }
    });

    const hoveredIndexRef = useRef<number | null>(null);

    const handlePointerMove = (e: any) => {
        e.stopPropagation();
        if (e.index !== undefined && e.index !== hoveredIndexRef.current) {
            hoveredIndexRef.current = e.index;
            const storeSatnums = useOrbitalStore.getState().satnums;
            if (storeSatnums && storeSatnums[e.index]) {
                const hoveredNoradId = storeSatnums[e.index];
                if (workerRef.current) {
                    workerRef.current.postMessage({
                        type: 'GET_TELEMETRY',
                        noradId: hoveredNoradId
                    });
                }
            }
        }
    };

    const handlePointerOut = (e: any) => {
        e.stopPropagation();
        hoveredIndexRef.current = null;
        useOrbitalStore.getState().setHoverTelemetry(null);
    };

    const handlePointerDown = (e: any) => {
        e.stopPropagation();
        if (e.index !== undefined) {
            const storeSatnums = useOrbitalStore.getState().satnums;
            if (storeSatnums && storeSatnums[e.index]) {
                const clickedNoradId = storeSatnums[e.index];
                useOrbitalStore.getState().setProjectedSatellite(clickedNoradId);
                
                if (workerRef.current) {
                    workerRef.current.postMessage({
                        type: 'PROJECT_SATELLITE',
                        noradId: clickedNoradId,
                        hours: 24
                    });
                }
            }
        }
    };

    return (
        <points 
            ref={pointsRef} 
            renderOrder={8} 
            onClick={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerOut={handlePointerOut}
        >
            <bufferGeometry ref={geometryRef} />
            <shaderMaterial
                ref={materialRef}
                vertexShader={vertexShader}
                fragmentShader={fragmentShader}
                uniforms={uniforms}
                transparent={true}
                depthWrite={false}
                blending={THREE.AdditiveBlending}
            />
        </points>
    );
}
