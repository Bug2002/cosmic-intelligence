"use client";

import { useState, useRef, useMemo, useEffect } from "react";
import { Canvas, useFrame, useThree, createPortal } from "@react-three/fiber";
import { Sphere, OrbitControls, Html, Stars, Line, Trail } from "@react-three/drei";
import * as THREE from "three";
import { X, MapPin, Activity, Clock, Moon } from "lucide-react";
import * as topojson from "topojson-client";
import * as d3 from "d3-geo";
import { Constellation } from "./Constellation";
import { OrbitalHeatmap } from "./OrbitalHeatmap";
import { OrbitalProjectionPath } from "./OrbitalProjectionPath";
import { OrbitalShells } from "./OrbitalShells";
import { useOrbitalStore } from "@/store/useOrbitalStore";
import { Info, Loader2, Network, Shield, Eye, Settings, Terminal } from "lucide-react";

interface GeoEarthPreviewProps {
    userLat: number;
    userLon: number;
    issLat: number;
    issLon: number;
    withinSkyRegion: boolean;
    motionStatus: string;
    proximityLabel: string;
    surfaceDistanceKm: number;
    angularSeparationDeg: number;
    timestampUTC: string;
    issVisibility?: string;
    projectedTrajectory?: { lat: number; lon: number }[];
    onSatrecLoaded?: (satrec: import('satellite.js').SatRec) => void;
}

// Convert Lat/Lon to 3D Cartesian coordinates for a given sphere radius
function latLonToVector3(lat: number, lon: number, radius: number): THREE.Vector3 {
    const phi = (90 - lat) * (Math.PI / 180);
    const theta = (lon + 90) * (Math.PI / 180);

    return new THREE.Vector3(
        -(radius * Math.sin(phi) * Math.cos(theta)),
        radius * Math.cos(phi),
        radius * Math.sin(phi) * Math.sin(theta)
    );
}

// Calculate the exact position of the Sun based on UTC time for accurate Day/Night terminator and rotation
// Returns [sunLat, sunLon]
function getSolarPosition(date: Date): [number, number] {
    const now = date.getTime();
    // Days since J2000.0 (Jan 1, 2000 12:00 UTC)
    const d = (now - Date.UTC(2000, 0, 1, 12, 0, 0)) / 86400000;

    // Mean anomaly of the sun
    const g = (357.529 + 0.98560028 * d) % 360;
    const gRad = g * Math.PI / 180;

    // Ecliptic longitude of the sun
    const q = (280.459 + 0.98564736 * d) % 360;
    const l = (q + 1.915 * Math.sin(gRad) + 0.020 * Math.sin(2 * gRad)) % 360;
    const lRad = l * Math.PI / 180;

    // Obliquity of the ecliptic (tilt of Earth's axis)
    const e = 23.439 - 0.00000036 * d;
    const eRad = e * Math.PI / 180;

    // Sun's declination (latitude)
    const sunLat = Math.asin(Math.sin(eRad) * Math.sin(lRad)) * 180 / Math.PI;

    // True solar time / GHA (Greenwich Hour Angle)
    // 1 hour = 15 degrees. UTC 12:00 = sun directly over prime meridian (0 lon)
    const utcHours = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
    let sunLon = 180 - (utcHours * 15);
    if (sunLon < -180) sunLon += 360;
    if (sunLon > 180) sunLon -= 360;

    return [sunLat, sunLon];
}

// Helper to determine if a location is currently in daylight and sunrise/sunset ETAs
function getLocalSolarContext(userLat: number, userLon: number, sunLat: number, sunLon: number): { isDay: boolean, label: string } {
    // Spherical law of cosines to find angular distance from user to sun
    const lat1 = userLat * Math.PI / 180;
    const lat2 = sunLat * Math.PI / 180;
    const deltaLon = (sunLon - userLon) * Math.PI / 180;

    const angularDist = Math.acos(Math.sin(lat1) * Math.sin(lat2) + Math.cos(lat1) * Math.cos(lat2) * Math.cos(deltaLon));
    const distDeg = angularDist * 180 / Math.PI;

    // 90 degrees = sunset/sunrise boundary (terminator). 
    // < 90 = day, > 90 = night. (We use 90.83 to account for refraction)
    const isDay = distDeg < 90.83;

    // Very rough ETA to next terminator crossing (15 deg per hour)
    let hoursToTerminator = 0;
    if (isDay) {
        // Distance to the trailing terminator (sunset)
        // Assume sun moves west at 15deg/hr.
        const lonDiff = (sunLon - userLon + 360) % 360; // Sun's relative position east
        hoursToTerminator = (180 - lonDiff) / 15; // Rough approx
        if (hoursToTerminator < 0) hoursToTerminator += 24;
    } else {
        // Distance to the leading terminator (sunrise)
        const lonDiff = (userLon - sunLon + 360) % 360;
        hoursToTerminator = (180 - lonDiff) / 15;
        if (hoursToTerminator < 0) hoursToTerminator += 24;
    }

    const hrs = Math.floor(hoursToTerminator);
    const mins = Math.floor((hoursToTerminator - hrs) * 60);

    // Constrain nonsense math on extreme polar latitudes
    if (Math.abs(userLat) > 65) return { isDay, label: isDay ? "Polar Day" : "Polar Night" };

    return {
        isDay,
        label: isDay ? `Sunset in ~${hrs}h ${mins}m` : `Sunrise in ~${hrs}h ${mins}m`
    };
}

function CountryOutlines({ radius }: { radius: number }) {
    const [geometry, setGeometry] = useState<THREE.BufferGeometry | null>(null);
    const [landTexture, setLandTexture] = useState<THREE.CanvasTexture | null>(null);

    useEffect(() => {
        fetch('/countries-110m.json')
            .then(res => res.json())
            .then(topology => {
                const geojson = topojson.feature(topology, topology.objects.countries) as unknown as { features: Array<{ geometry: { type: string; coordinates: number[][][] | number[][][][] } }> };

                // 1. Build 3D Line Segments for crisp borders
                const points: THREE.Vector3[] = [];
                geojson.features.forEach((feature) => {
                    const type = feature.geometry.type;
                    const coordinates = feature.geometry.coordinates;

                    const parseLineString = (coords: number[][]) => {
                        for (let i = 0; i < coords.length - 1; i++) {
                            if (coords[i] && coords[i + 1]) {
                                points.push(latLonToVector3(coords[i][1], coords[i][0], radius + 0.005));
                                points.push(latLonToVector3(coords[i + 1][1], coords[i + 1][0], radius + 0.005));
                            }
                        }
                    };

                    if (type === 'Polygon') {
                        (coordinates as number[][][]).forEach(parseLineString);
                    } else if (type === 'MultiPolygon') {
                        (coordinates as number[][][][]).forEach((polygon) => polygon.forEach(parseLineString));
                    }
                });

                const geom = new THREE.BufferGeometry().setFromPoints(points);
                setGeometry(geom);

                // 2. Generate lightweight Canvas texture for subtle landmass fill
                const canvas = document.createElement('canvas');
                canvas.width = 2048;
                canvas.height = 1024;
                const ctx = canvas.getContext('2d');
                if (ctx) {
                    // Create deep ocean radial gradient
                    const gradient = ctx.createRadialGradient(1024, 512, 0, 1024, 512, 1024);
                    gradient.addColorStop(0, '#0b162c');
                    gradient.addColorStop(1, '#070b18');

                    ctx.fillStyle = gradient;
                    ctx.fillRect(0, 0, 2048, 1024);

                    const projection = d3.geoEquirectangular().translate([1024, 512]).scale(2048 / (2 * Math.PI));
                    const path = d3.geoPath(projection, ctx);

                    ctx.beginPath();
                    path(geojson as unknown as d3.GeoPermissibleObjects);
                    // Use a slightly lighter fill with a very soft rim approach
                    ctx.fillStyle = 'rgba(19, 41, 77, 0.8)'; // #13294d highlight equivalent
                    // Add subtle shadow for rim lighting effect
                    ctx.shadowColor = '#0e1f3a';
                    ctx.shadowBlur = 10;
                    ctx.fill();

                    // Phase 6.2 Dual Stroke - Dark Understroke
                    ctx.lineWidth = 1.6;
                    ctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
                    ctx.stroke();

                    const texture = new THREE.CanvasTexture(canvas);
                    // Standardize offset to match the +90deg rotation in latLonToVector3
                    texture.wrapS = THREE.RepeatWrapping;
                    texture.offset.x = 0.25;
                    setLandTexture(texture);
                }
            })
            .catch(console.error);
    }, [radius]);

    return (
        <group>
            {/* Base Sphere - Phong controlled shading, no PBR overbrightening */}
            <Sphere args={[radius, 64, 32]}>
                <meshPhongMaterial
                    color="#0b162c"
                    map={landTexture || undefined}
                    specular="#000000"
                    shininess={5}
                    transparent
                    opacity={landTexture ? 0.98 : 0.85}
                />
            </Sphere>

            {/* Cool Grey Faint Graticule */}
            <Sphere args={[radius + 0.002, 36, 18]}>
                <meshBasicMaterial
                    color="#9fb3c8"
                    wireframe={true}
                    transparent
                    opacity={0.05}
                />
            </Sphere>

            {/* Crisp 3D Country Outlines */}
            {geometry && (
                <lineSegments geometry={geometry}>
                    <lineBasicMaterial color="rgba(120,180,255,0.35)" transparent opacity={0.6} />
                </lineSegments>
            )}
        </group>
    );
}

/**
 * NASA Cinematic Atmospheric Glow Shell
 * Renders a faint blue BackSide sphere just outside the Earth surface —
 * the same technique used in NASA Eyes on the Earth / Eyes on the Solar System.
 * Zero performance overhead: single mesh, no lighting, no shadow.
 */
function AtmosphericGlow({ radius }: { radius: number }) {
    return (
        <>
            {/* Primary outer glow — soft cerulean halo */}
            <Sphere args={[radius + 0.06, 64, 64]} renderOrder={2}>
                <meshBasicMaterial
                    color="#3bbcff"
                    transparent
                    opacity={0.10}
                    side={THREE.BackSide}
                    depthWrite={false}
                />
            </Sphere>
            {/* Inner limb brightening — subtler fringe right above Earth's surface */}
            <Sphere args={[radius + 0.022, 64, 64]} renderOrder={3}>
                <meshBasicMaterial
                    color="#7fd4ff"
                    transparent
                    opacity={0.06}
                    side={THREE.BackSide}
                    depthWrite={false}
                />
            </Sphere>
        </>
    );
}

// Phase 6.20: Day/Night Terminator Shader Overlay
// Renders a transparent sphere using procedural GLSL to blend:
//   Phase 1 (day): no tint    Phase 2 (twilight): warm-purple mix    Phase 3 (night): deep navy vignette
const terminatorVertexShader = `
    varying vec3 vNormal;
    varying vec3 vWorldPos;
    void main() {
        vNormal = normalize(normalMatrix * normal);
        vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);

    }
`;

const terminatorFragmentShader = `
    uniform vec3 uSunDirection;  // Normalized direction FROM earth center TO sun
    uniform float uTime;         // Elapsed time for subtle shimmer
    varying vec3 vWorldPos;
    void main() {
        vec3 norm = normalize(vWorldPos);
        float sunDot = dot(norm, normalize(uSunDirection));
        
        // Smooth twilight zone: -0.12 to +0.12 is the terminator band
        float terminator = smoothstep(-0.12, 0.12, sunDot);
        
        // Night color: deep space blue, deeper near the anti-solar point
        vec3 nightColor = vec3(0.02, 0.03, 0.08);
        
        // Twilight color: warm orange-purple blend, subtly animated with hue shimmer
        float shimmer = sin(uTime * 0.4) * 0.025; // Very slow 0.4Hz pulse
        vec3 twilightColor = vec3(0.15 + shimmer, 0.06, 0.18 - shimmer);
        
        vec3 color = mix(nightColor, twilightColor, smoothstep(-0.12, 0.0, sunDot));
        color = mix(color, vec3(0.0), terminator); // Transparent on day side

        // Variable night opacity: deepen toward the anti-solar center, lighter near terminator
        // This removes the "overlay sphere" feeling and adds perceived atmospheric depth
        float nightDepth = smoothstep(-1.0, -0.2, sunDot); // 0.0 near terminator, 1.0 at max night
        float alpha = (1.0 - terminator) * mix(0.35, 0.55, nightDepth);
        
        gl_FragColor = vec4(color, alpha);
    }
`;

function TerminatorOverlay({ radius, sunPos }: { radius: number, sunPos: THREE.Vector3 }) {
    const matRef = useRef<THREE.ShaderMaterial>(null);
    const sunDirRef = useRef(new THREE.Vector3());

    useFrame(({ clock }) => {
        if (matRef.current) {
            sunDirRef.current.copy(sunPos).normalize();
            matRef.current.uniforms.uSunDirection.value = sunDirRef.current;
            matRef.current.uniforms.uTime.value = clock.elapsedTime;
        }
    });

    return (
        <mesh renderOrder={4}>
            <sphereGeometry args={[radius + 0.001, 64, 64]} />
            <shaderMaterial
                ref={matRef}
                vertexShader={terminatorVertexShader}
                fragmentShader={terminatorFragmentShader}
                uniforms={{
                    uSunDirection: { value: sunPos.clone().normalize() },
                    uTime: { value: 0 }
                }}
                transparent={true}
                depthWrite={false}
                side={THREE.FrontSide}
            />
        </mesh>
    );
}

// Phase 6.23: Upgraded to TLE-Driven SGP4 Propagation
// Arc points are now computed from real CelesTrak TLE data via satellite.js,
// producing accurate past/future orbital tracks that match the live ISS position.
// Falls back to parametric inclination math if TLE fetch fails.

import type { SatRec } from 'satellite.js';

// ---- Fallback parametric constants (used only if TLE unavailable) ----
const ISS_INCLINATION_RAD = 51.6 * (Math.PI / 180);
const ORBIT_SEGMENTS_FALLBACK = 256;
const ORBIT_PERIOD_MIN = 92;

// ---- TLE-powered arc state (shared across renders) ----
interface OrbitArcData {
    pastArc: THREE.Vector3[];
    futureArc: THREE.Vector3[];
    ticks: Array<{ pos: THREE.Vector3; normal: THREE.Vector3 }>;
}

let cachedTle: { line1: string; line2: string } | null = null;
let tleLoadedAt = 0;
const TLE_REFRESH_MS = 2 * 60 * 60 * 1000; // 2 hours

async function ensureTle() {
    const now = Date.now();
    if (cachedTle && now - tleLoadedAt < TLE_REFRESH_MS) return cachedTle;
    try {
        const res = await fetch('/api/tle');
        if (!res.ok) throw new Error('TLE fetch failed');
        const data = await res.json();
        cachedTle = { line1: data.line1, line2: data.line2 };
        tleLoadedAt = now;
        return cachedTle;
    } catch (e) {
        console.warn('[OrbitalTrajectory] TLE unavailable, using parametric fallback:', e);
        return null;
    }
}

function buildArcFromTle(
    satrec: SatRec,
    R_ISS: number,
    import_satellite: typeof import('satellite.js')
): OrbitArcData {
    const { propagate, gstime, eciToEcf } = import_satellite;
    const now = new Date();
    const past: THREE.Vector3[] = [];
    const future: THREE.Vector3[] = [];
    const STEP_SEC = 30;
    const MINUTES = 90;

    const ecefToScene = (eci: { x: number; y: number; z: number }, date: Date) => {
        const gms = gstime(date);
        const ecef = eciToEcf(eci, gms);
        return new THREE.Vector3(ecef.x, ecef.z, -ecef.y).normalize().multiplyScalar(R_ISS);
    };

    const isValidVector = (v: THREE.Vector3) => !isNaN(v.x) && !isNaN(v.y) && !isNaN(v.z);

    // Past arc: last 90 minutes
    for (let t = -MINUTES * 60; t <= 0; t += STEP_SEC) {
        const date = new Date(now.getTime() + t * 1000);
        const pv = propagate(satrec, date);
        if (typeof pv.position === 'object') {
            const vec = ecefToScene(pv.position, date);
            if (isValidVector(vec)) past.push(vec);
        }
    }

    // Future arc: next 90 minutes
    for (let t = 0; t <= MINUTES * 60; t += STEP_SEC) {
        const date = new Date(now.getTime() + t * 1000);
        const pv = propagate(satrec, date);
        if (typeof pv.position === 'object') {
            const vec = ecefToScene(pv.position, date);
            if (isValidVector(vec)) future.push(vec);
        }
    }

    // 5-minute tick marks on the future arc only
    const tickStep = Math.round((5 * 60) / STEP_SEC);
    const ticks: OrbitArcData['ticks'] = [];
    for (let i = tickStep; i < future.length; i += tickStep) {
        const p = future[i];
        const next = future[Math.min(i + 1, future.length - 1)];
        const tangent = next.clone().sub(p).normalize();
        const normal = p.clone().normalize().cross(tangent).normalize().multiplyScalar(0.04);
        ticks.push({ pos: p, normal });
    }

    return { pastArc: past, futureArc: future, ticks };
}

function buildArcParametric(issVec: THREE.Vector3, radius: number): OrbitArcData {
    const issNorm = issVec.clone().normalize();
    const issLon = Math.atan2(issNorm.z, -issNorm.x);
    const N = ORBIT_SEGMENTS_FALLBACK;
    const allPoints: THREE.Vector3[] = [];

    for (let i = 0; i <= N; i++) {
        const t = (i / N) * Math.PI * 2;
        const x = radius * Math.cos(t);
        const y = radius * Math.sin(t) * Math.sin(ISS_INCLINATION_RAD);
        const z = radius * Math.sin(t) * Math.cos(ISS_INCLINATION_RAD);
        allPoints.push(new THREE.Vector3(
            x * Math.cos(issLon) + z * Math.sin(issLon),
            y,
            -x * Math.sin(issLon) + z * Math.cos(issLon)
        ));
    }

    let closestIdx = 0, closestDist = Infinity;
    allPoints.forEach((p, i) => {
        const d = p.distanceTo(issVec);
        if (d < closestDist) { closestDist = d; closestIdx = i; }
    });

    const futSeg = Math.round((15 / ORBIT_PERIOD_MIN) * N);
    const pastFrom = (closestIdx + futSeg + 1) % N;

    const slice = (from: number, to: number) => {
        const pts: THREE.Vector3[] = [];
        let i = from;
        while (i !== to) { pts.push(allPoints[i]); i = (i + 1) % N; }
        pts.push(allPoints[to]);
        return pts;
    };

    const tickStep = Math.round((5 / ORBIT_PERIOD_MIN) * N);
    const ticks: OrbitArcData['ticks'] = [];
    for (let i = 0; i < N; i += tickStep) {
        const p = allPoints[i];
        const next = allPoints[(i + 1) % N];
        const tangent = next.clone().sub(p).normalize();
        const normal = p.clone().normalize().cross(tangent).normalize().multiplyScalar(0.04);
        ticks.push({ pos: p, normal });
    }

    return {
        pastArc: slice(pastFrom, closestIdx),
        futureArc: slice(closestIdx, (closestIdx + futSeg) % N),
        ticks
    };
}

/**
 * Phase 6.25 (Fixed): Two-System Ephemeris Architecture
 *
 * System 1 — Arc visualization (static, computed once at TLE load):
 *   Runs propagate() at 30s intervals over ±90 min → pastArc + futureArc geometry.
 *   This never needs to update per-frame.
 *
 * System 2 — Live ISS position (dynamic, updated every frame):
 *   The caller receives `satrec` + the satellite module and calls
 *   propagate(satrec, new Date()) inside useFrame. This gives an exact
 *   current-timestamp position that moves smoothly every tick.
 *
 * The two systems share the same TLE — so arc and marker are always aligned —
 * but the marker is NEVER derived from arc geometry (which is a static snapshot).
 */

type SatelliteModule = typeof import('satellite.js');

interface ArcResult {
    arcData: OrbitArcData | null;
    satrec: SatRec | null;           // Live propagation handle
    satModule: SatelliteModule | null; // satellite.js module (for useFrame)
    R_ISS_LOCAL: number;             // radius to use in live propagation
}

function useOrbitalArc(radius: number, issVec: THREE.Vector3, onSatrecLoaded?: (satrec: import('satellite.js').SatRec) => void): ArcResult {
    const [result, setResult] = useState<ArcResult>({
        arcData: null,
        satrec: null,
        satModule: null,
        R_ISS_LOCAL: radius
    });

    useEffect(() => {
        let cancelled = false;
        (async () => {
            const tle = await ensureTle();
            if (cancelled) return;
            if (tle) {
                const sat = await import('satellite.js');
                if (cancelled) return;
                const satrec = sat.twoline2satrec(tle.line1, tle.line2);
                if (onSatrecLoaded) onSatrecLoaded(satrec);
                const arcData = buildArcFromTle(satrec, radius, sat);
                // Expose satrec + sat module for live per-frame propagation in useFrame
                setResult({ arcData, satrec, satModule: sat, R_ISS_LOCAL: radius });
            } else {
                // Fallback: no TLE, arc is parametric, live position from API lat/lon
                const arcData = buildArcParametric(issVec, radius);
                setResult({ arcData, satrec: null, satModule: null, R_ISS_LOCAL: radius });
            }
        })();
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [radius]);

    return result;
}


/**
 * OrbitalTrajectory Renderer (Phase 6.25 — Stable)
 * Visual hierarchy: past ghost (0.08) → future 15-min arc (0.75/2.0px)
 * The GLSL flow animation approach was blocked by the project's react-hooks/immutability linter rule.
 * The future arc uses the standard drei Line component which is fully linter-compatible.
 */
function OrbitalTrajectory({ arcData, issVec, radius, withinSkyRegion }: {
    arcData: OrbitArcData | null;
    issVec: THREE.Vector3;
    radius: number;
    withinSkyRegion: boolean;
}) {
    const futureColor = withinSkyRegion ? '#00ff66' : '#aaccff';
    const data = arcData ?? buildArcParametric(issVec, radius);
    const pts15 = data.futureArc.slice(0, Math.round(data.futureArc.length * (15 / 90)));

    // PHASE 6.27: Ground Track Projection
    const R_SURFACE = 2.001; // Rest slightly above the Earth radius (2.0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const groundTrackPts = useMemo(() => pts15.map(p => p.clone().normalize().multiplyScalar(R_SURFACE)), [pts15.length, pts15[0]?.x]);

    return (
        <group>
            {/* Past orbital arc — nearly invisible structural ghost */}
            {data.pastArc.length > 1 && (
                <Line
                    points={data.pastArc}
                    color="#2a3a4a"
                    lineWidth={0.35}
                    transparent
                    opacity={0.08}
                    renderOrder={6}
                />
            )}

            {/* 15-min future arc (In Space) — dominant primary focus */}
            {pts15.length > 1 && (
                <Line
                    points={pts15}
                    color={futureColor}
                    lineWidth={2.0}
                    transparent
                    opacity={0.75}
                    renderOrder={7}
                />
            )}

            {/* PHASE 6.27: Ground Track Projection (On Earth Surface) */}
            {groundTrackPts.length > 1 && (
                <Line
                    points={groundTrackPts}
                    color={futureColor}
                    lineWidth={1.0}
                    transparent
                    opacity={0.4}
                    dashed={true}
                    dashScale={30}
                    dashSize={2}
                    dashOffset={0}
                    renderOrder={6}
                    depthTest={true}
                />
            )}
        </group>
    );
}

/**
 * Phase 6.27: Dynamic ISS Visibility Footprint
 * Calculates the exact line-of-sight tangent circle on the Earth's surface (~2200km radius).
 * NASA formula: visibility_radius = √((R + h)² − R²) -> angle = acos(R / (R + h))
 */
function VisibilityFootprint({ issMarkerRef }: { issMarkerRef: React.RefObject<THREE.Mesh | null> }) {
    const groupRef = useRef<THREE.Group>(null);

    // Preconstruct the spherical footprint ring exactly at the North Pole (0,1,0)
    const points = useMemo(() => {
        const R_EARTH = 2;
        const R_SURFACE = R_EARTH + 0.002; // Very slightly elevated to prevent z-fighting with the globe
        const altitude = 408;
        const earthRadiusKm = 6371;

        // Angle alpha from Earth center to the tangent horizon: cos(a) = R / (R + h)
        const alpha = Math.acos(earthRadiusKm / (earthRadiusKm + altitude)); // ~0.348 radians

        const N = new THREE.Vector3(0, 1, 0); // North pole normal
        const V = new THREE.Vector3(1, 0, 0); // Orthogonal axis X
        const U = new THREE.Vector3(0, 0, 1); // Orthogonal axis Z

        const pts: THREE.Vector3[] = [];
        const segments = 128;
        const cosA = Math.cos(alpha);
        const sinA = Math.sin(alpha);

        for (let i = 0; i <= segments; i++) {
            const theta = (i / segments) * Math.PI * 2;
            const p = new THREE.Vector3()
                .copy(N).multiplyScalar(cosA)
                .add(V.clone().multiplyScalar(sinA * Math.cos(theta)))
                .add(U.clone().multiplyScalar(sinA * Math.sin(theta)))
                .multiplyScalar(R_SURFACE);
            pts.push(p);
        }
        return pts;
    }, []);

    // Frame-sync the footprint overlay to slide smoothly precisely below the ISS tracking marker
    useFrame(() => {
        if (!groupRef.current || !issMarkerRef.current) return;
        const targetDir = issMarkerRef.current.position.clone().normalize();
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), targetDir);
        groupRef.current.quaternion.copy(q);
    });

    return (
        <group ref={groupRef}>
            <Line
                points={points}
                color="#00f6ff"
                lineWidth={1.5}
                transparent
                opacity={0.3}
                dashed={true}
                dashScale={20}
                dashSize={1.5}
                dashOffset={0}
                renderOrder={5}
                depthTest={true}
            />
            {/* Soft inner glow masking the coverage area */}
            <mesh renderOrder={4} position={[0, 2.001 * Math.cos(0.348), 0]} rotation={[-Math.PI / 2, 0, 0]}>
                {/* Math: radius of the flat slice of the sphere at angle alpha */}
                <circleGeometry args={[2.001 * Math.sin(0.348), 64]} />
                <meshBasicMaterial color="#00f6ff" transparent opacity={0.03} side={THREE.DoubleSide} depthTest={true} depthWrite={false} />
            </mesh>
        </group>
    );
}

// HUD Overlay System for Tactical Markers (Phase 6.18)
// This creates a secondary scene and manually executes gl.clearDepth() to guarantee 
// perfect optical rendering of HUD elements over the 3D globe surface without z-fighting.
function HudOverlay({ children, solarPosition, nightModeEnabled }: { children: React.ReactNode, solarPosition: THREE.Vector3, nightModeEnabled: boolean }) {
    const { gl, camera, scene } = useThree();
    const [hudScene] = useState(() => new THREE.Scene());

    useFrame(() => {
        gl.clear();
        gl.render(scene, camera);
        gl.clearDepth(); // The definitive fix to rendering clipping
        gl.render(hudScene, camera);
    }, 1);

    return createPortal(
        <>
            <ambientLight intensity={nightModeEnabled ? 0.03 : 0.12} />
            <directionalLight position={solarPosition} intensity={nightModeEnabled ? 0.6 : 0.75} color="#cfe6ff" castShadow={false} />
            <directionalLight position={[-10, -5, 5]} intensity={nightModeEnabled ? 0.03 : 0.08} color="#4477aa" />
            {children}
        </>,
        hudScene
    );
}

function Scene({ userLat, userLon, issLat, issLon, withinSkyRegion, userCountry, onSelectTarget, solarPosition, setSolarPosition, setSolarContext, selectedTarget, nightModeEnabled, onSatrecLoaded }: GeoEarthPreviewProps & { userCountry: string, onSelectTarget: React.Dispatch<React.SetStateAction<string | null>>, solarPosition: THREE.Vector3, setSolarPosition: React.Dispatch<React.SetStateAction<THREE.Vector3>>, setSolarContext: React.Dispatch<React.SetStateAction<{ isDay: boolean, label: string }>>, selectedTarget: string | null, nightModeEnabled: boolean }) {
    const earthGroupRef = useRef<THREE.Group>(null);
    const issMarkerRef = useRef<THREE.Mesh>(null);
    const userMarkerRef = useRef<THREE.Mesh>(null);
    const pulseRingRef = useRef<THREE.Mesh>(null);

    const [isUserHovered, setIsUserHovered] = useState(false);
    const [isIssHovered, setIsIssHovered] = useState(false);
    // Phase 6.20: Smooth opacity as a ref (no re-render). Actual visual read via state updated sparingly.
    const issOpacityRef = useRef(1.0);
    const [issOpacityDisplay, setIssOpacityDisplay] = useState(1.0);

    // Click Intent State - Native Raycasting (Layer 1)
    const { camera, gl, scene: threeScene } = useThree();

    useEffect(() => {
        const domElement = gl.domElement;
        let startX = 0, startY = 0;

        const onPointerDown = (e: PointerEvent) => {
            domElement.setPointerCapture(e.pointerId);
            startX = e.clientX;
            startY = e.clientY;
        };

        const onPointerUp = (e: PointerEvent) => {
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;

            if (dx * dx + dy * dy < 9) { // strict 3px drag radius
                const rect = domElement.getBoundingClientRect();
                const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
                const y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

                const raycaster = new THREE.Raycaster();
                raycaster.layers.set(1); // Exclusively target Layer 1 (interactive entities)
                raycaster.setFromCamera(new THREE.Vector2(x, y), camera);

                const intersects = raycaster.intersectObjects(threeScene.children, true);
                if (intersects.length > 0) {
                    const obj = intersects[0].object;
                    if (obj.userData?.targetId) {
                        console.log(`${obj.userData.targetId} SELECTED`);
                        onSelectTarget(obj.userData.targetId);
                    }
                }
            }
        };

        domElement.addEventListener('pointerdown', onPointerDown);
        domElement.addEventListener('pointerup', onPointerUp);
        return () => {
            domElement.removeEventListener('pointerdown', onPointerDown);
            domElement.removeEventListener('pointerup', onPointerUp);
        };
    }, [camera, gl, threeScene, onSelectTarget]);

    const R_EARTH = 2;
    // PHASE 6.14: Extended visual clearance (from 2.42 -> 2.65) to survive near-plane perspective compression at horizon angles
    const R_ISS = 2.65;

    // PHASE 6.27: Dynamic Orbital Altitude Band (NASA Eyes-style halo)
    // Matches the exact rendering radius of the ISS to visually communicate altitude.
    const orbitBandRadius = R_ISS;

    // Calculate fixed user position
    const userPos = useMemo(() => latLonToVector3(userLat, userLon, R_EARTH), [userLat, userLon]);

    // Calculate target ISS position based on latest lat/lon (used as fallback when TLE not ready)
    const targetIssPos = useMemo(() => latLonToVector3(issLat, issLon, R_ISS), [issLat, issLon]);

    // Phase 6.25 (Fixed): Two-system ephemeris — arc visualization + live per-frame marker propagation
    const { arcData, satrec: tleSatrec, satModule: tleSatModule } = useOrbitalArc(R_ISS, targetIssPos, onSatrecLoaded);
    // Keep stable refs so useFrame can access them without stale closure issues
    const tleSatrecRef = useRef(tleSatrec);
    const tleSatModuleRef = useRef(tleSatModule);
    useEffect(() => { tleSatrecRef.current = tleSatrec; }, [tleSatrec]);
    useEffect(() => { tleSatModuleRef.current = tleSatModule; }, [tleSatModule]);

    const cloudRef = useRef<THREE.Mesh>(null);
    const starsRef = useRef<THREE.Group>(null);
    const lastValidIssPosRef = useRef<THREE.Vector3>(new THREE.Vector3());

    // Exact Solar Vector and UTC Rotation mapping
    useFrame((state, delta) => {
        // 1. Calculate precise UTC Time
        const nowUTC = new Date().toISOString();
        const now = new Date(nowUTC);

        // 2. Keep Sun Vector exactly pinned to ECEF (Earth-Centered, Earth-Fixed) mathematically
        const [sunLat, sunLon] = getSolarPosition(now);
        setSolarPosition(latLonToVector3(sunLat, sunLon, 15)); // Mount sun 15 units away

        // 3. Periodically update solar UX context (throttle to avoid thrashing)
        if (Math.floor(state.clock.elapsedTime * 10) % 50 === 0) {
            setSolarContext(getLocalSolarContext(userLat, userLon, sunLat, sunLon));
        }

        // 4. ISS Marker Position — Phase 6.25 (Fixed): Live per-frame SGP4 propagation
        if (issMarkerRef.current) {
            let authoritative: THREE.Vector3 | null = null;
            let logState = '';

            if (tleSatrecRef.current && tleSatModuleRef.current) {
                // TLE loaded — propagate to exact current timestamp every frame
                const pv = tleSatModuleRef.current.propagate(tleSatrecRef.current, now);
                if (typeof pv.position === 'object') {
                    const gmst = tleSatModuleRef.current.gstime(now);
                    const ecef = tleSatModuleRef.current.eciToEcf(pv.position, gmst);
                    // Axis mapping: ECI (x,y,z) → scene (x, z, -y), then normalize to elevated radius
                    authoritative = new THREE.Vector3(ecef.x, ecef.z, -ecef.y)
                        .normalize()
                        .multiplyScalar(R_ISS + 0.005);
                    logState = 'TLE Propagated';
                } else {
                    // Propagation returned false (epoch too far) — fall back to API
                    authoritative = targetIssPos.clone().normalize().multiplyScalar(R_ISS + 0.005);
                    logState = 'TLE Loaded, position invalid (fallback)';
                }
            } else {
                // TLE not yet loaded — use live API lat/lon position
                authoritative = targetIssPos.clone().normalize().multiplyScalar(R_ISS + 0.005);
                logState = 'API Fallback (TLE missing)';
            }

            if (authoritative && !isNaN(authoritative.x) && !isNaN(authoritative.y) && !isNaN(authoritative.z)) {
                issMarkerRef.current.position.copy(authoritative);
                lastValidIssPosRef.current.copy(authoritative);

                // Throttle logging to once per second to avoid console flood, but prove it's running
                if (Math.floor(state.clock.elapsedTime * 60) % 60 === 0) {
                    console.log(`[ISS Tracker] State: ${logState}`, {
                        vec: [authoritative.x.toFixed(2), authoritative.y.toFixed(2), authoritative.z.toFixed(2)],
                        satrecLoaded: !!tleSatrecRef.current
                    });
                }
            } else {
                if (Math.floor(state.clock.elapsedTime * 60) % 60 === 0) {
                    console.error(`[ISS Tracker] Propagation resulting in NaN. Falling back to Live API Telemetry.`);
                }
                // PHASE 6.27 Fix: If propagation is corrupt, do NOT freeze at last valid. 
                // Linearly interpolate toward the live 3-second API coordinate so it keeps moving!
                const safeTarget = targetIssPos.clone().normalize().multiplyScalar(R_ISS + 0.005);
                issMarkerRef.current.position.lerp(safeTarget, 0.05);
                lastValidIssPosRef.current.copy(issMarkerRef.current.position);
            }

            // PHASE 6.19: Smart Visibility Occlusion Check
            const camPos = state.camera.position.clone().normalize();
            const issNorm = authoritative.clone().normalize();
            const occluded = issNorm.dot(camPos) < 0.15;

            // PHASE 6.20: Smooth opacity lerp (no flicker, no hard jump)
            const targetOpacity = occluded ? 0.15 : 1.0;
            issOpacityRef.current = THREE.MathUtils.lerp(issOpacityRef.current, targetOpacity, 0.05);
            const snapped = Math.round(issOpacityRef.current * 100) / 100;
            setIssOpacityDisplay(prev => Math.abs(prev - snapped) > 0.01 ? snapped : prev);

            // 1.8s Breathing effect: amplitude ~1.0 -> 1.06
            const issPulse = 1.0 + Math.sin(state.clock.elapsedTime * (Math.PI * 2 / 1.8)) * 0.03 + 0.03;
            issMarkerRef.current.scale.setScalar(issPulse);
        }

        // Apply softer pulse to user marker (1.0 -> 1.04)
        if (userMarkerRef.current) {
            const usrPulse = 1.0 + Math.sin(state.clock.elapsedTime * (Math.PI * 2 / 1.8)) * 0.02 + 0.02;
            userMarkerRef.current.scale.setScalar(usrPulse);
        }

        // 5. Aesthetic Cloud drift layer
        if (cloudRef.current) {
            cloudRef.current.rotation.y += delta * 0.015;
        }

        // 6. Opposite-direction Starfield drift
        if (starsRef.current) {
            starsRef.current.rotation.y -= delta * 0.005;
        }

        // Pulse user marker
        if (pulseRingRef.current) {
            const scale = 1 + (state.clock.elapsedTime % 2); // Expanding pulse
            const opacity = Math.max(0, 1 - (scale - 1)); // Fade out as it expands
            pulseRingRef.current.scale.setScalar(scale);
            if (pulseRingRef.current.material instanceof THREE.MeshBasicMaterial) {
                pulseRingRef.current.material.opacity = opacity * 0.5;
            }
        }
    });

    return (
        <group>
            {/* Very faint Parallax Starfield for Cinematic Grounding with drift context */}
            <group ref={starsRef}>
                <Stars
                    radius={100}
                    depth={50}
                    count={nightModeEnabled ? 4500 : 1500}
                    factor={nightModeEnabled ? 5 : 3}
                    saturation={0}
                    fade={!nightModeEnabled}
                    speed={0.5}
                />
            </group>

            {/* Mathematically stationary Global Earth Group (ECEF Frame) */}
            <group ref={earthGroupRef}>
                <CountryOutlines radius={R_EARTH} />
                <AtmosphericGlow radius={R_EARTH} />
                <TerminatorOverlay radius={R_EARTH} sunPos={solarPosition} />

                {/* Phase 6.28/6.29: 30,000+ NORAD Satellite Constellation Web Worker Engine */}
                <Constellation />
                
                {/* Phase 6.30: Orbital Traffic Density Rendering */}
                <OrbitalHeatmap />

                {/* Phase 6.30: 24-Hour Orbital Projection Paths */}
                <OrbitalProjectionPath />

                {/* Phase 6.31: Orbital Shell Visualization */}
                <OrbitalShells />

                {/* Phase 6.21: Intelligent Orbital Trajectory */}
                <OrbitalTrajectory arcData={arcData} issVec={targetIssPos} radius={R_ISS} withinSkyRegion={withinSkyRegion} />

                {/* Inner Atmospheric Haze (Realism Polish) */}
                <Sphere args={[2.015, 64, 64]} renderOrder={2}>
                    <meshBasicMaterial
                        color="#3388ff"
                        transparent
                        opacity={0.12}
                        blending={THREE.NormalBlending}
                        side={THREE.FrontSide}
                        depthTest={true}
                        depthWrite={false}
                    />
                </Sphere>

                {/* Subtle Cloud Sphere Layer (Rotation Feel) */}
                <Sphere args={[2.04, 64, 64]} ref={cloudRef} renderOrder={3}>
                    <meshLambertMaterial
                        color="#ffffff"
                        transparent
                        opacity={0.08}
                        blending={THREE.NormalBlending}
                        depthTest={true}
                        depthWrite={false}
                        wireframe={true}
                    />
                </Sphere>

                {/* PHASE 6.27: Instantaneous NASA-accurate Horizon Footprint */}
                <VisibilityFootprint issMarkerRef={issMarkerRef} />

                {/* PHASE 6.27: Dynamic Orbital Altitude Band — centred on Earth origin at ISS radius */}
                <mesh>
                    <sphereGeometry args={[orbitBandRadius, 64, 64]} />
                    <meshBasicMaterial
                        color="#00f6ff"
                        transparent
                        opacity={0.03}
                        wireframe={false}
                        depthWrite={false}
                        blending={THREE.AdditiveBlending}
                        side={THREE.BackSide}
                    />
                </mesh>

                {/* 🔴 TACTICAL HUD OVERLAY (Phase 6.18) 🔴 */}
                {/* All markers are pushed into a secondary scene to permanently destroy perspective clipping bugs */}
                <HudOverlay solarPosition={solarPosition} nightModeEnabled={nightModeEnabled}>

                    {/* User Location Pin */}
                    <group position={userPos}>
                        <group rotation={[Math.PI / 2, 0, 0]}>
                            <mesh
                                ref={userMarkerRef}
                                onPointerOver={(e) => { e.stopPropagation(); setIsUserHovered(true); document.body.style.cursor = 'pointer'; }}
                                onPointerOut={() => { setIsUserHovered(false); document.body.style.cursor = 'auto'; }}
                            >
                                {/* MASSIVE INVISIBLE HITBOX ON LAYER 1 */}
                                <mesh visible={false} layers={1} userData={{ targetId: 'USER' }}>
                                    <sphereGeometry args={[0.35, 16, 16]} />
                                    <meshBasicMaterial />
                                </mesh>

                                {/* Sharp central dot */}
                                <sphereGeometry args={[0.015, 16, 16]} />
                                <meshBasicMaterial color="#78b4ff" />

                                {/* Outer subtle static glow */}
                                <mesh>
                                    <sphereGeometry args={[0.025, 16, 16]} />
                                    <meshBasicMaterial color="#78b4ff" transparent opacity={0.4} blending={THREE.AdditiveBlending} depthWrite={false} />
                                </mesh>

                                {/* Animated faint expanding ring */}
                                <mesh ref={pulseRingRef}>
                                    <ringGeometry args={[0.04, 0.05, 32]} />
                                    <meshBasicMaterial color="#5599ff" transparent opacity={0.3} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} />
                                </mesh>

                                {/* Soft vertical drop-pin line */}
                                <mesh position={[0, 0, 0.2]} rotation={[Math.PI / 2, 0, 0]}>
                                    <cylinderGeometry args={[0.003, 0.003, 0.4, 8]} />
                                    <meshBasicMaterial color="#78b4ff" transparent opacity={0.4} blending={THREE.AdditiveBlending} depthWrite={false} />
                                </mesh>

                                {/* Selection Highlight Ring */}
                                {selectedTarget === 'USER' && (
                                    <mesh>
                                        <ringGeometry args={[0.06, 0.07, 32]} />
                                        <meshBasicMaterial color="#ffffff" transparent opacity={0.8} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} />
                                    </mesh>
                                )}

                                {/* Hover Micro-Tag */}
                                <Html distanceFactor={10} zIndexRange={[100, 0]} center>
                                    <div className={`transition-all duration-300 transform ${isUserHovered ? 'opacity-100 scale-100' : 'opacity-0 scale-90 pointer-events-none'} text-[9px] uppercase font-bold tracking-widest text-[#78b4ff] whitespace-nowrap bg-[#0b162c]/80 px-2 py-0.5 rounded border border-[#78b4ff]/30 backdrop-blur-md mt-6 shadow-lg pointer-events-none`}>
                                        {userCountry}
                                    </div>
                                </Html>
                            </mesh>
                        </group>
                    </group>

                    {/* ISS Marker with Trail */}
                    <Trail
                        width={0.5} // Thinner, elegant trail
                        color={withinSkyRegion ? "#00ff66" : "#78b4ff"}
                        length={150}
                        decay={2}
                        local={true}
                        stride={0}
                        interval={1}
                        attenuation={(t) => t * t}
                    >
                        <mesh
                            ref={issMarkerRef}
                            renderOrder={999}
                            onPointerOver={(e) => { e.stopPropagation(); setIsIssHovered(true); document.body.style.cursor = 'pointer'; }}
                            onPointerOut={() => { setIsIssHovered(false); document.body.style.cursor = 'auto'; }}
                        >
                            {/* HUGE INVISIBLE COLLIDER ON LAYER 1 */}
                            <mesh visible={false} layers={1} userData={{ targetId: 'ISS' }}>
                                <sphereGeometry args={[0.35, 16, 16]} />
                                <meshBasicMaterial depthTest={false} />
                            </mesh>

                            {/* Metallic Capsule - scaled up 15% for visibility */}
                            <capsuleGeometry args={[0.016, 0.066, 4, 16]} />
                            <meshPhongMaterial
                                color="#00ff99"
                                specular="#00ff99"
                                shininess={100}
                                emissive="#00ff99"
                                emissiveIntensity={selectedTarget === 'ISS' ? 2.5 : 1.2}
                                depthTest={false}
                                depthWrite={false}
                                transparent={true}
                                opacity={issOpacityDisplay}
                            />
                            {/* Dark contrast rim - ensures visibility over bright hemisphere */}
                            <mesh>
                                <capsuleGeometry args={[0.020, 0.070, 4, 16]} />
                                <meshBasicMaterial color="#001a10" depthTest={false} depthWrite={false} side={THREE.BackSide} transparent={true} opacity={issOpacityDisplay} />
                            </mesh>

                            {/* Selection glow - only when actively selected */}
                            {selectedTarget === 'ISS' && (
                                <mesh>
                                    <sphereGeometry args={[0.050, 16, 16]} />
                                    <meshBasicMaterial color="#00ff99" transparent opacity={Math.min(0.25, issOpacityDisplay * 0.25)} blending={THREE.NormalBlending} depthTest={false} depthWrite={false} />
                                </mesh>
                            )}

                            {/* Selection Target Ring */}
                            {selectedTarget === 'ISS' && (
                                <mesh rotation={[Math.PI / 2, 0, 0]}>
                                    <ringGeometry args={[0.06, 0.07, 32]} />
                                    <meshBasicMaterial color={withinSkyRegion ? "#00ff66" : "#ffffff"} transparent opacity={Math.min(0.8, issOpacityDisplay * 0.8)} depthWrite={false} side={THREE.DoubleSide} />
                                </mesh>
                            )}

                            {/* Hover Micro-Tag */}
                            <Html distanceFactor={10} zIndexRange={[100, 0]} center>
                                <div className={`transition-all duration-300 transform ${isIssHovered ? 'opacity-100 scale-100' : 'opacity-0 scale-90 pointer-events-none'} text-[8.5px] font-bold uppercase whitespace-nowrap bg-[#0b162c]/80 px-2 py-0.5 rounded border backdrop-blur-md mb-8 shadow-lg ${withinSkyRegion ? 'text-[#00ff66] border-[#00ff66]/30' : 'text-[#78b4ff] border-[#78b4ff]/20'} pointer-events-none`}
                                    style={{ opacity: issOpacityDisplay }}>
                                    ZARYA (ISS)
                                </div>
                            </Html>
                        </mesh>
                    </Trail>

                    {/* Structural Orbit Hint Ring — barely visible, structural context only */}
                    <group rotation={[51.6 * (Math.PI / 180), 0, 0]}>
                        <mesh renderOrder={5}>
                            <torusGeometry args={[R_ISS, 0.002, 8, 128]} />
                            <meshBasicMaterial
                                color={withinSkyRegion ? "#00ff99" : "#78b4ff"}
                                transparent
                                opacity={0.07}
                                depthWrite={false}
                            />
                        </mesh>
                    </group>
                </HudOverlay>

            </group>
        </group>
    );
}

export default function GeoEarthPreview(props: GeoEarthPreviewProps) {
    const [selectedTarget, setSelectedTarget] = useState<'USER' | 'ISS' | null>(null);
    const [userCountry, setUserCountry] = useState<string>("Locating...");
    const [solarPosition, setSolarPosition] = useState<THREE.Vector3>(new THREE.Vector3(10, 0, 0));
    const [solarContext, setSolarContext] = useState({ isDay: true, label: "Calculating..." });
    const [clockUTC, setClockUTC] = useState("");
    const [nightModeEnabled, setNightModeEnabled] = useState(false);

    // Start Live Clock Ticker Micro UX
    useEffect(() => {
        const tick = () => {
            setClockUTC(new Date().toISOString().substring(11, 19) + " UTC");
        };
        tick();
        const interval = setInterval(tick, 1000);
        return () => clearInterval(interval);
    }, []);

    // Derive country from preloaded lightweight topojson
    useEffect(() => {
        fetch('/countries-110m.json')
            .then(res => res.json())
            .then(topology => {
                const geojson = topojson.feature(topology, topology.objects.countries) as unknown as { features: Array<{ properties: { name: string } }> };
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const found = geojson.features.find((f) => d3.geoContains(f as any, [props.userLon, props.userLat]));

                if (found && found.properties && found.properties.name) {
                    setUserCountry(found.properties.name);
                } else {
                    setUserCountry("International Waters");
                }
            })
            .catch(() => setUserCountry("Location Unknown"));
    }, [props.userLat, props.userLon]);

    // Derive approximate region string locally
    const getLocalRegion = () => {
        try {
            return Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/\//g, ', ');
        } catch {
            return "Unknown";
        }
    };

    // Handle outside clicks and Esc key
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setSelectedTarget(null);
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    // Pull the latest constellation state for the HUD
    const constellationStatus = useOrbitalStore(s => s.status);
    const isConstellationInit = useOrbitalStore(s => s.isInitialized);
    const activeGroups = useOrbitalStore(s => s.activeGroups);
    const toggleGroup = useOrbitalStore(s => s.toggleGroup);
    const showHeatmap = useOrbitalStore(s => s.showHeatmap);
    const toggleHeatmap = useOrbitalStore(s => s.toggleHeatmap);
    const showProjection = useOrbitalStore(s => s.showProjection);
    const toggleProjection = useOrbitalStore(s => s.toggleProjection);
    const projectedSatelliteId = useOrbitalStore(s => s.projectedSatelliteId);
    const groupCounts = useOrbitalStore(s => s.groupCounts);
    const hoverTelemetry = useOrbitalStore(s => s.hoverTelemetry);
    const loadingGroups = useOrbitalStore(s => s.loadingGroups);
    const workerCount = useOrbitalStore(s => s.count);
    const propagationMs = useOrbitalStore(s => s.propagationMs);

    const NETWORK_GROUPS = [
        { id: 'iss', label: 'Space Stations', icon: <Terminal size={10} />, tooltip: 'Manned orbital outposts (ISS/CSS)' },
        { id: 'starlink', label: 'Starlink Network', icon: <Network size={10} />, tooltip: 'SpaceX broadband mega-constellation' },
        { id: 'gps', label: 'GPS / Navstar', icon: <Settings size={10} />, tooltip: 'Global Positioning and Timing nodes' },
        { id: 'communication', label: 'Comms (INT/IRI)', icon: <Activity size={10} />, tooltip: 'Commercial voice and data relays' }
    ];

    const OBSERVATION_GROUPS = [
        { id: 'weather', label: 'Weather Nodes', icon: <Eye size={10} />, tooltip: 'Meteorological and climate monitors' },
        { id: 'observation', label: 'Earth Observation', icon: <Eye size={10} />, tooltip: 'High-res multispectral imagery assets' },
        { id: 'scientific', label: 'Sci / CubeSats', icon: <Activity size={10} />, tooltip: 'Experimental and research nanosats' }
    ];

    const STRATEGIC_GROUPS = [
        { id: 'defense', label: 'Defense / Intel', icon: <Shield size={10} />, tooltip: 'Signal intelligence and tactical early warning' },
        { id: 'geo', label: 'Geostationary Belt', icon: <Network size={10} />, tooltip: 'High-altitude strategic communications' }
    ];

    const renderToggleGroup = (title: string, items: { id: string, label: string, icon: any, tooltip: string }[]) => (
        <div className="mb-4">
            <div className="text-[7px] font-bold uppercase tracking-[0.2em] text-[#78b4ff]/40 mb-2 pl-1 border-l border-[#78b4ff]/20">{title}</div>
            <div className="flex flex-col gap-1 w-48 pointer-events-auto">
                {items.map(layer => {
                    const isActive = activeGroups.includes(layer.id);
                    const isLoading = loadingGroups.has(layer.id);
                    const count = groupCounts[layer.id] || 0;
                    return (
                        <button
                            key={layer.id}
                            title={layer.tooltip}
                            onClick={(e) => { e.stopPropagation(); toggleGroup(layer.id); }}
                            className={`flex justify-between items-center px-3 py-1.5 rounded border group/btn transition-all duration-300 text-[9px] font-mono w-full text-left ${isActive ? 'bg-[#78b4ff]/10 border-[#78b4ff]/40 text-[#78b4ff]' : 'bg-black/40 border-white/5 text-white/40 hover:bg-black/60 hover:text-white/60'}`}
                        >
                            <span className="flex items-center gap-2 truncate">
                                {isLoading ? (
                                    <Loader2 size={10} className="animate-spin text-[#78b4ff]" />
                                ) : (
                                    <span className={isActive ? "text-[#78b4ff]" : "opacity-30 group-hover/btn:opacity-60"}>
                                        {layer.icon}
                                    </span>
                                )}
                                <span className="truncate">{layer.label}</span>
                                {count > 0 && !isLoading && <span className="text-[7.5px] opacity-60 font-bold tracking-tighter">[{count}]</span>}
                            </span>
                            <span className={`w-1 h-1 rounded-full min-w-[4px] ml-2 transition-all duration-500 ${isActive ? 'bg-[#78b4ff] shadow-[0_0_8px_rgba(120,180,255,0.8)]' : 'bg-white/5'}`}></span>
                        </button>
                    );
                })}
            </div>
        </div>
    );

    return (
        <div
            className={`w-full h-[400px] sm:h-[500px] relative rounded-[2rem] overflow-hidden border border-white/5 bg-gradient-to-b flex from-[#04070d] to-[#0a1222] mt-8 group transition-colors duration-500`}
            onClick={() => setSelectedTarget(null)}
        >
            {/* Visual HUD Overlay */}
            <div className="absolute top-6 left-6 z-10 pointer-events-none">
                <div className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#78b4ff]/70 mb-1.5 flex items-center">
                    <Activity size={10} className="mr-1.5" /> Live Canvas
                </div>
                <div className="flex items-center gap-2 bg-black/30 backdrop-blur-sm px-2 py-1 rounded-full border border-white/5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#78b4ff] animate-pulse"></span>
                    <span className="text-[10px] font-mono text-[#78b4ff]">Link Established</span>
                </div>

                {/* NASA Mission Control Debug Overlay */}
                <div className="mt-4 flex flex-col gap-1.5 bg-black/50 p-2.5 rounded border border-[#00ffcc]/20 backdrop-blur-md shadow-[0_0_15px_rgba(0,255,204,0.1)] w-48 pointer-events-auto">
                    <div className="text-[8px] font-bold uppercase tracking-[0.2em] text-[#00ffcc] mb-0.5 border-b border-[#00ffcc]/20 pb-1">Telemetry Metrics</div>
                    <div className="flex justify-between items-center text-[10px] font-mono">
                        <span className="text-white/40">Satellites Tracked</span>
                        <span className="text-[#00ffcc] font-bold">{new Intl.NumberFormat('en-US').format(workerCount)}</span>
                    </div>
                    <div className="flex justify-between items-center text-[10px] font-mono">
                        <span className="text-white/40">Worker FPS</span>
                        <span className="text-[#00ffcc] font-bold">1.0</span>
                    </div>
                    <div className="flex justify-between items-center text-[10px] font-mono">
                        <span className="text-white/40">Propagation Math</span>
                        <span className="text-[#00ffcc] font-bold">{Math.round(propagationMs)}ms</span>
                    </div>
                </div>

                {/* Filter Targets & Context HUD */}
                <div className="mt-6 flex flex-col gap-2">
                    <div className="text-[8px] font-bold uppercase tracking-[0.15em] text-white/30 mb-0.5">Orbital Target (Telemetry)</div>

                    <button onClick={() => setSelectedTarget('ISS')} className="flex items-center gap-2.5 px-3 py-1.5 rounded bg-black/40 border border-[#78b4ff]/30 text-[#78b4ff] hover:bg-black/60 transition-colors pointer-events-auto text-[10px] font-mono w-48 text-left shadow-[0_0_10px_rgba(120,180,255,0.05)]">
                        <Activity size={10} className="text-[#00ff66]" /> ISS (Zarya) Node
                    </button>

                    <div className="text-[8px] font-bold uppercase tracking-[0.15em] text-white/30 mb-0.5 mt-3">Live Constellations</div>

                    <div className={`flex flex-col gap-1 px-3 py-1.5 rounded border transition-colors pointer-events-auto text-[9px] font-mono w-48 text-left mb-2 ${isConstellationInit ? 'bg-black/60 border-[#00ffcc]/30 text-[#00ffcc]' : 'bg-black/20 border-white/5 text-white/40'}`}>
                        <div className="flex items-center gap-2">
                            <Activity size={10} className={isConstellationInit ? "animate-pulse" : ""} /> WORKER STATUS
                        </div>
                        <div className="text-[8px] opacity-70 ml-5 truncate">{constellationStatus}</div>
                    </div>

                    <div className="max-h-[420px] overflow-y-auto pr-3 scrollbar-hide pointer-events-auto custom-scrollbar-sleek">
                        {renderToggleGroup("Satellite Networks", NETWORK_GROUPS)}
                        <div className="h-px bg-white/5 w-48 mb-4 ml-1" />
                        {renderToggleGroup("Observation Systems", OBSERVATION_GROUPS)}
                        <div className="h-px bg-white/5 w-48 mb-4 ml-1" />
                        {renderToggleGroup("Strategic Layers", STRATEGIC_GROUPS)}
                        
                        <div className="h-px bg-white/5 w-48 mb-4 ml-1" />
                        <div className="text-[7px] font-bold uppercase tracking-[0.2em] text-[#78b4ff]/40 mb-2 pl-1 border-l border-[#78b4ff]/20">Visualization</div>

                        <div className="flex flex-col gap-1 w-48">
                            {/* Orbital Density Heatmap Toggle */}
                            <button
                                onClick={(e) => { e.stopPropagation(); toggleHeatmap(); }}
                                title="Visualize global orbital traffic density"
                                className={`flex justify-between items-center px-3 py-1.5 rounded border transition-all duration-300 text-[9px] font-mono w-full text-left uppercase font-bold tracking-widest ${showHeatmap
                                    ? 'bg-[#ff3366]/10 border-[#ff3366]/40 text-[#ff3366] shadow-[0_0_15px_rgba(255,51,102,0.15)]'
                                    : 'bg-black/40 border-white/5 text-white/40 hover:bg-black/60 hover:text-white/80'
                                    }`}
                            >
                                <span className="flex items-center gap-2">
                                    <Activity size={10} className={showHeatmap ? "text-[#ff3366] animate-pulse" : "opacity-30"} />
                                    Density Matrix
                                </span>
                            </button>

                            {/* Orbital Projection Path Toggle */}
                            <button
                                onClick={(e) => { e.stopPropagation(); toggleProjection(); }}
                                title="Calculate 24-hour future orbital trajectory for selected units"
                                className={`flex justify-between items-center px-3 py-1.5 rounded border transition-all duration-300 text-[9px] font-mono w-full text-left uppercase font-bold tracking-widest ${showProjection
                                    ? 'bg-[#00ffff]/10 border-[#00ffff]/40 text-[#00ffff] shadow-[0_0_15px_rgba(0,255,255,0.15)]'
                                    : 'bg-black/40 border-white/5 text-white/40 hover:bg-black/60 hover:text-white/80'
                                    }`}
                            >
                                <span className="flex items-center gap-2">
                                    <Activity size={10} className={showProjection ? "text-[#00ffff]" : "opacity-30"} />
                                    Orbital Projection
                                </span>
                                {projectedSatelliteId && showProjection && (
                                    <span className="text-[#00ffff] px-1 py-0.5 rounded text-[8px] border border-[#00ffff]/30">
                                        ID:{projectedSatelliteId}
                                    </span>
                                )}
                            </button>
                        </div>
                    </div>

                    {/* Night Sky Mode Toggle */}
                    <div className="mt-2 pt-2 border-t border-white/5 w-48 flex justify-center">
                        <button
                            onClick={(e) => { e.stopPropagation(); setNightModeEnabled(!nightModeEnabled); }}
                            className={`w-full py-2 flex items-center justify-center gap-2 rounded border transition-colors pointer-events-auto text-[9px] uppercase tracking-widest font-bold ${nightModeEnabled
                                ? 'bg-[#78b4ff]/10 border-[#78b4ff]/40 text-[#aaccff] shadow-[0_0_15px_rgba(120,180,255,0.1)]'
                                : 'bg-black/40 border-white/5 text-white/40 hover:text-white/80'
                                }`}
                        >
                            {!nightModeEnabled ? <Clock size={12} /> : <Moon size={12} />}
                            {nightModeEnabled ? 'Night Sky Active' : 'Optical Night Mode'}
                        </button>
                    </div>
                </div>
            </div>

            {/* Hover Telemetry Panel */}
            {hoverTelemetry && (
                <div className="absolute bottom-6 left-6 z-20 pointer-events-none animate-in fade-in slide-in-from-bottom-2 duration-200">
                    <div className="bg-black/60 backdrop-blur-md border border-[#00ffcc]/30 rounded p-3 w-56 shadow-[0_0_20px_rgba(0,255,204,0.1)]">
                        <div className="text-[10px] font-mono text-[#00ffcc] font-bold mb-2 flex items-center justify-between border-b border-[#00ffcc]/20 pb-1">
                            <span>SATELLITE {hoverTelemetry.id}</span>
                            <Activity size={12} className="opacity-70 animate-pulse" />
                        </div>
                        <div className="flex flex-col gap-1 text-[8px] font-mono whitespace-nowrap pt-1">
                            <div className="flex justify-between">
                                <span className="text-white/40 uppercase tracking-widest">Altitude</span>
                                <span className="text-white/90">{hoverTelemetry.altitude} km</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-white/40 uppercase tracking-widest">Velocity</span>
                                <span className="text-white/90">{hoverTelemetry.velocity} km/s</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-white/40 uppercase tracking-widest">Orbit Inclination</span>
                                <span className="text-white/90">{hoverTelemetry.inclination}°</span>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Subtle Fill Ambient Light */}
            <div className={`absolute inset-0 bg-black/15 backdrop-blur-[1px] z-10 transition-opacity duration-300 pointer-events-none ${selectedTarget ? 'opacity-100' : 'opacity-0'}`} />

            {/* Click info tip */}
            <div className="absolute bottom-4 right-4 z-10 pointer-events-none text-right opacity-0 group-hover:opacity-100 transition-opacity duration-700 delay-300">
                <div className="text-[9px] font-mono tracking-widest text-[#78b4ff]/40 bg-[#0a1122]/50 px-2 py-1 rounded border border-[#78b4ff]/10 inline-block uppercase backdrop-blur-sm">
                    Select entities for orbital telemetry
                </div>
            </div>

            <div className="flex-grow relative z-0">
                {/* Micro UX: UTC Watermark & Scale Indicator - Relocated to top-right to avoid stacking overlaps */}
                <div className="absolute top-6 right-6 z-10 pointer-events-none flex flex-col items-end gap-1.5 opacity-80">
                    <div className="text-[10px] font-mono text-white/50 tracking-[0.2em] bg-black/40 px-2.5 py-1 rounded backdrop-blur-md border border-white/10 shadow-sm flex items-center gap-2">
                        <Clock size={10} className="text-[#aaccff]" /> {clockUTC || "SYNCING..."}
                    </div>
                    <div className="text-[8px] font-mono text-[#78b4ff]/40 tracking-widest bg-[#0a1122]/60 px-2 py-0.5 rounded backdrop-blur-sm border border-[#78b4ff]/10 w-fit">
                        SCALE 1:50M
                    </div>
                </div>

                <Canvas
                    camera={{ position: [0, 0, 5.5], fov: 40, near: 0.1, far: 100 }}
                    gl={{ antialias: true, alpha: true, toneMapping: THREE.NoToneMapping, autoClear: false }}
                    onPointerMissed={() => setSelectedTarget(null)}
                >
                    <ambientLight intensity={nightModeEnabled ? 0.03 : 0.12} />

                    {/* Solar Vector Directional Light - lower intensity for Phong model */}
                    <directionalLight
                        position={solarPosition}
                        intensity={nightModeEnabled ? 0.6 : 0.75}
                        color="#cfe6ff"
                        castShadow={false}
                    />

                    {/* Deep space fill light - very subtle */}
                    <directionalLight
                        position={[-10, -5, 5]}
                        intensity={nightModeEnabled ? 0.03 : 0.08}
                        color="#4477aa"
                    />

                    <Scene
                        {...props}
                        userCountry={userCountry}
                        onSelectTarget={setSelectedTarget as React.Dispatch<React.SetStateAction<string | null>>}
                        solarPosition={solarPosition}
                        setSolarPosition={setSolarPosition}
                        setSolarContext={setSolarContext}
                        selectedTarget={selectedTarget}
                        nightModeEnabled={nightModeEnabled}
                    />

                    <OrbitControls
                        enableZoom={true}
                        minDistance={3.5}
                        maxDistance={10}
                        enablePan={false}
                        autoRotate={false}
                        autoRotateSpeed={0.5}
                    />
                </Canvas>
            </div>

            {/* Dynamic Telemetry Sidebar Overlays */}
            <div
                className={`absolute right-4 top-4 bottom-4 w-72 bg-[#0a1122]/80 backdrop-blur-xl border border-white/10 rounded-2xl z-20 flex flex-col p-6 shadow-[0_8px_32px_rgba(0,0,0,0.5)] transform transition-all duration-200 ease-[cubic-bezier(0.2,0.8,0.2,1)] ${selectedTarget ? 'translate-x-0 opacity-100 pointer-events-auto' : 'translate-x-8 opacity-0 pointer-events-none'}`}
                onClick={(e) => e.stopPropagation()} // Prevent clicking panel from closing it
            >
                {selectedTarget && (
                    <>
                        <div className="flex justify-between items-center pb-4 mb-5 border-b border-white/10">
                            <h4 className="font-bold text-white/90 uppercase text-[11px] tracking-widest flex items-center gap-2">
                                {selectedTarget === 'ISS' ? <Activity size={14} className={props.withinSkyRegion ? "text-hazard-green" : "text-[#78b4ff]"} /> : <MapPin size={14} className="text-[#78b4ff]" />}
                                {selectedTarget === 'ISS' ? 'Orbital Telemetry' : 'Observer Node'}
                            </h4>
                            <button onClick={() => setSelectedTarget(null)} className="text-white/40 hover:text-white transition-colors bg-white/5 hover:bg-white/10 rounded-full p-1">
                                <X size={14} />
                            </button>
                        </div>

                        <div className="flex-grow space-y-5 overflow-y-auto pr-2 custom-scrollbar">
                            {selectedTarget === 'ISS' ? (
                                <>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <div className="text-white/40 uppercase tracking-widest text-[8px] mb-1 font-semibold">Target Identity</div>
                                            <div className="text-white text-sm font-medium">ISS (Zarya)</div>
                                        </div>
                                        <div>
                                            <div className="text-white/40 uppercase tracking-widest text-[8px] mb-1 font-semibold">Status</div>
                                            <div className={`${props.withinSkyRegion ? 'text-hazard-green' : 'text-[#78b4ff]'} text-sm font-medium`}>Active</div>
                                        </div>
                                    </div>

                                    {/* Intelligence Payload: Probability Visibility Model */}
                                    <div className={`rounded-xl p-3 border ${props.withinSkyRegion ? 'bg-gradient-to-r from-[#00ff66]/10 to-transparent border-[#00ff66]/20' : 'bg-black/30 border-white/5'}`}>
                                        <div className="text-white/40 uppercase tracking-widest text-[8px] mb-1.5 font-semibold">Visibility Confidence</div>
                                        <div className={`font-mono text-[11px] font-bold tracking-tight ${!props.withinSkyRegion ? 'text-white/30' :
                                            solarContext.isDay ? 'text-[#ff9900]' :
                                                props.issVisibility === 'daylight' ? 'text-[#00ff66]' : 'text-hazard-red/80'
                                            }`}>
                                            {!props.withinSkyRegion ? "N/A (Beyond Horizon)" :
                                                solarContext.isDay ? "Low (Daylight Glare)" :
                                                    props.issVisibility === 'daylight' ? "High (Illuminated Array)" :
                                                        "Low (Earth Eclipsed)"
                                            }
                                        </div>
                                    </div>

                                    <div className="bg-black/30 rounded-xl p-3 border border-white/5">
                                        <div className="text-white/40 uppercase tracking-widest text-[8px] mb-1.5 font-semibold">Live Coordinates</div>
                                        <div className="text-white font-mono text-[13px] tracking-tight">{props.issLat.toFixed(4)}°, {props.issLon.toFixed(4)}°</div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-x-4 gap-y-5 border-t border-white/5 pt-4">
                                        <div>
                                            <div className="text-white/40 uppercase tracking-widest text-[8px] mb-1 font-semibold">Altitude</div>
                                            <div className="text-white font-mono text-xs">~408 km</div>
                                        </div>
                                        <div>
                                            <div className="text-white/40 uppercase tracking-widest text-[8px] mb-1 font-semibold">Velocity</div>
                                            <div className="text-white font-mono text-xs">27,600 km/h</div>
                                        </div>
                                        <div>
                                            <div className="text-white/40 uppercase tracking-widest text-[8px] mb-1 font-semibold">Surface Distance</div>
                                            <div className="text-white font-mono text-xs">{props.surfaceDistanceKm.toLocaleString()} km</div>
                                        </div>
                                        <div>
                                            <div className="text-white/40 uppercase tracking-widest text-[8px] mb-1 font-semibold">Angular Offset</div>
                                            <div className="text-white font-mono text-xs">{props.angularSeparationDeg.toFixed(1)}°</div>
                                        </div>
                                    </div>

                                    <div className="mt-4 p-3 rounded-xl bg-gradient-to-r from-transparent via-[#78b4ff]/5 to-transparent border-y border-white/5">
                                        <div className="text-white/40 uppercase tracking-widest text-[8px] mb-1 font-semibold text-center">Relative Motion</div>
                                        <div className="text-white/80 text-xs text-center">{props.motionStatus}</div>
                                    </div>
                                </>
                            ) : (
                                <>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <div className="text-white/40 uppercase tracking-widest text-[8px] mb-1 font-semibold">Node Origin</div>
                                            <div className="text-[#78b4ff] text-sm font-medium">Local Station</div>
                                        </div>
                                        <div>
                                            <div className="text-white/40 uppercase tracking-widest text-[8px] mb-1 font-semibold">Hemisphere</div>
                                            <div className="text-white/90 text-xs mt-0.5">{props.userLat > 0 ? 'North' : 'South'} {props.userLon > 0 ? 'East' : 'West'}</div>
                                        </div>
                                    </div>

                                    <div className="bg-black/30 rounded-xl p-3 border border-white/5">
                                        <div className="text-white/40 uppercase tracking-widest text-[8px] mb-1.5 font-semibold">Bound Coordinates</div>
                                        <div className="text-white font-mono text-[13px] tracking-tight">{props.userLat.toFixed(4)}°, {props.userLon.toFixed(4)}°</div>
                                    </div>

                                    <div className="space-y-4 border-t border-white/5 pt-4">
                                        <div>
                                            <div className="text-[#aaccff]/40 uppercase tracking-widest text-[8px] mb-1 font-semibold">Territory Identity</div>
                                            <div className="text-[#e2eeff] text-xs font-medium flex items-center gap-2 tracking-wide">
                                                {userCountry}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-[#aaccff]/40 uppercase tracking-widest text-[8px] mb-1 font-semibold">Local Timezone</div>
                                            <div className="text-[#e2eeff]/80 text-xs tracking-tight">{getLocalRegion()}</div>
                                        </div>
                                    </div>

                                    <div className="mt-4 p-3 rounded-xl bg-gradient-to-r from-transparent via-[#78b4ff]/5 to-transparent border-y border-[#78b4ff]/5">
                                        <div className="text-[#aaccff]/40 uppercase tracking-widest text-[8px] mb-1 font-semibold text-center">Local Solar Status</div>
                                        <div className="text-[#e2eeff]/90 text-xs text-center font-medium mt-1">
                                            Local Time: {new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })} ({solarContext.isDay ? 'Day' : 'Night'})
                                        </div>
                                        <div className="text-[#78b4ff]/60 text-[10px] text-center mt-1">
                                            {solarContext.label}
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>

                        <div className="mt-auto pt-4 border-t border-white/5 text-[8px] font-mono text-white/30 text-center uppercase tracking-widest">
                            Sync: {props.timestampUTC}
                        </div>
                    </>
                )}
            </div>

            {/* Drag to rotate tip */}
            <div className="absolute bottom-6 left-6 z-10 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-700">
                <div className="text-[9px] uppercase tracking-widest text-white/30 font-medium dropshadow-md">
                    Drag to maneuver
                </div>
            </div>
        </div>
    );
}
