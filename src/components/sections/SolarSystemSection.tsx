"use client";

import React, { useState, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Stars } from "@react-three/drei";
import { motion, AnimatePresence, useScroll, useTransform, useSpring, MotionValue } from "framer-motion";
import { Map, Thermometer, Orbit, Disc, ZoomIn, ZoomOut, RefreshCcw } from "lucide-react";
import SolarSystem3D from "@/components/3d/SolarSystem";
import * as THREE from "three";

const MemoizedSolarSystem3D = React.memo(SolarSystem3D);

const PLANET_DATA: Record<string, { desc: string; dist: string; temp: string; orbit: string; moons: number }> = {
    Mercury: { desc: "The smallest planet in our solar system and nearest to the Sun.", dist: "58M km", temp: "167°C", orbit: "88 Days", moons: 0 },
    Venus: { desc: "Spinning slowly in the opposite direction from most planets.", dist: "108M km", temp: "464°C", orbit: "225 Days", moons: 0 },
    Earth: { desc: "Our home planet is the only place we know of so far that's inhabited by living things.", dist: "149.6M km", temp: "15°C", orbit: "365.25 Days", moons: 1 },
    Mars: { desc: "A dusty, cold, desert world with a very thin atmosphere.", dist: "228M km", temp: "-65°C", orbit: "687 Days", moons: 2 },
    Jupiter: { desc: "More than twice as massive as the other planets of our solar system combined.", dist: "778M km", temp: "-110°C", orbit: "12 Years", moons: 95 },
    Saturn: { desc: "Adorned with a dazzling, complex system of icy rings.", dist: "1.4B km", temp: "-140°C", orbit: "29 Years", moons: 146 },
};

// Custom camera controller component
function CameraController({ zoomLevel, scrollZoom }: { zoomLevel: number, scrollZoom: MotionValue<number> }) {
    useFrame((state) => {
        const targetZ = scrollZoom.get() - zoomLevel;
        const clampedZ = Math.max(5, Math.min(40, targetZ));

        // Since OrbitControls rotates the camera, we must interpolate its total distance (length)
        // from the origin, rather than just the Z-axis coordinate.
        const currentDist = state.camera.position.length();
        const newDist = THREE.MathUtils.lerp(currentDist, clampedZ, 0.05);

        state.camera.position.setLength(newDist);
    });
    return null;
}

export default function SolarSystemSection() {
    const [selectedPlanet, setSelectedPlanet] = useState<string | null>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const [manualZoom, setManualZoom] = useState(0); // For UI buttons

    // Framer Motion scroll progress tracking
    const { scrollYProgress } = useScroll({
        target: containerRef,
        offset: ["start end", "end start"]
    });

    // Smooth out the scroll value
    const smoothProgress = useSpring(scrollYProgress, {
        stiffness: 100,
        damping: 30,
        restDelta: 0.001
    });

    // Map scroll progress (0 to 1) to camera Z position (e.g., 25 down to 12)
    const scrollZoomValue = useTransform(smoothProgress, [0, 0.5, 1], [25, 12, 10]);

    const handleZoomIn = () => setManualZoom(prev => Math.min(prev + 3, 15));
    const handleZoomOut = () => setManualZoom(prev => Math.max(prev - 3, -10));
    const handleReset = () => {
        setManualZoom(0);
        setSelectedPlanet(null);
    };

    return (
        <section
            id="solar-system"
            ref={containerRef}
            className="relative w-full h-[150vh] bg-black border-t border-white/5"
        >
            {/* Sticky container to keep 3D view in viewport while scrolling */}
            <div className="sticky top-0 w-full h-screen overflow-hidden flex flex-col md:flex-row">

                {/* Info overlay layer */}
                <div className="absolute top-8 left-8 lg:left-12 z-20 pointer-events-none">
                    <div className="inline-flex items-center gap-2 mb-2">
                        <Map className="text-neon-cyan" size={18} />
                        <span className="text-xs font-semibold text-neon-cyan tracking-widest uppercase">Navigation System</span>
                    </div>
                    <h2 className="text-3xl md:text-5xl font-bold text-white drop-shadow-lg leading-tight">Interactive <br />Solar System</h2>
                    <p className="text-white/50 text-sm mt-4 font-light max-w-xs backdrop-blur-sm bg-black/20 p-2 rounded">
                        Scroll to zoom in naturally. Click on a planet for detailed telemetry.
                    </p>
                </div>

                {/* Dedicated UI Controls */}
                <div className="absolute bottom-12 left-8 md:left-1/2 md:-translate-x-1/2 z-20 flex gap-4">
                    <div className="glass flex items-center p-1 rounded-full border border-white/10">
                        <button
                            onClick={handleZoomIn}
                            className="p-3 text-white/70 hover:text-white hover:bg-white/10 rounded-full transition-colors flex items-center gap-2"
                            aria-label="Zoom In"
                        >
                            <ZoomIn size={18} />
                        </button>
                        <div className="w-px h-6 bg-white/10 mx-1"></div>
                        <button
                            onClick={handleReset}
                            className="p-3 text-white/70 hover:text-white hover:bg-white/10 rounded-full transition-colors font-mono text-xs tracking-widest uppercase flex items-center gap-2"
                        >
                            <RefreshCcw size={14} className="text-neon-cyan" /> Reset
                        </button>
                        <div className="w-px h-6 bg-white/10 mx-1"></div>
                        <button
                            onClick={handleZoomOut}
                            className="p-3 text-white/70 hover:text-white hover:bg-white/10 rounded-full transition-colors flex items-center gap-2"
                            aria-label="Zoom Out"
                        >
                            <ZoomOut size={18} />
                        </button>
                    </div>
                </div>

                {/* 3D Canvas Layer */}
                <div className="w-full h-full absolute inset-0 z-0">
                    <Canvas camera={{ position: [0, 8, 25], fov: 45 }} gl={{ antialias: true, alpha: false }}>
                        {/* 
                CRITICAL FIX: 
                Disable pan and zoom to prevent taking over mouse scroll.
                Only allow rotation mapping to click/drag.
            */}
                        <OrbitControls
                            enableZoom={false}
                            enablePan={false}
                            enableRotate={true}
                            autoRotate={!selectedPlanet}
                            autoRotateSpeed={0.2}
                        />

                        <CameraController zoomLevel={manualZoom} scrollZoom={scrollZoomValue} />

                        <Stars radius={100} depth={50} count={3000} factor={4} saturation={0} fade speed={1} />
                        <MemoizedSolarSystem3D onSelectPlanet={setSelectedPlanet} />
                    </Canvas>
                </div>

                {/* Sidebar Telemetry Layer */}
                <AnimatePresence>
                    {selectedPlanet && (
                        <motion.div
                            initial={{ opacity: 0, x: '100%' }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: '100%' }}
                            transition={{ type: "spring", stiffness: 300, damping: 30 }}
                            className="absolute right-0 top-0 h-full w-full md:w-[400px] glass border-l border-white/10 z-30 flex flex-col p-8 overflow-y-auto pt-24 md:pt-12 shadow-[-10px_0_30px_rgba(0,0,0,0.5)]"
                        >
                            <div className="flex items-center justify-between mb-8">
                                <h3 className="text-4xl font-bold text-white tracking-tight">{selectedPlanet}</h3>
                                <button
                                    onClick={handleReset}
                                    className="w-10 h-10 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-white/70 hover:text-neon-cyan transition-colors"
                                    aria-label="Close"
                                >
                                    ✕
                                </button>
                            </div>

                            <p className="text-white/70 font-light leading-relaxed mb-8">
                                {PLANET_DATA[selectedPlanet].desc}
                            </p>

                            <div className="space-y-4">
                                <div className="bg-space-800/80 rounded-lg p-4 border border-white/5 flex items-center justify-between group hover:border-neon-cyan/30 transition-colors">
                                    <div className="flex items-center gap-3 text-white/60">
                                        <Map size={18} />
                                        <span className="text-sm font-medium uppercase tracking-wider">Distance from Sun</span>
                                    </div>
                                    <span className="text-white font-bold">{PLANET_DATA[selectedPlanet].dist}</span>
                                </div>

                                <div className="bg-space-800/80 rounded-lg p-4 border border-white/5 flex items-center justify-between group hover:border-hazard-yellow/30 transition-colors">
                                    <div className="flex items-center gap-3 text-white/60">
                                        <Thermometer size={18} />
                                        <span className="text-sm font-medium uppercase tracking-wider">Avg Temperature</span>
                                    </div>
                                    <span className="text-white font-bold">{PLANET_DATA[selectedPlanet].temp}</span>
                                </div>

                                <div className="bg-space-800/80 rounded-lg p-4 border border-white/5 flex items-center justify-between group hover:border-hazard-green/30 transition-colors">
                                    <div className="flex items-center gap-3 text-white/60">
                                        <Orbit size={18} />
                                        <span className="text-sm font-medium uppercase tracking-wider">Orbital Period</span>
                                    </div>
                                    <span className="text-white font-bold">{PLANET_DATA[selectedPlanet].orbit}</span>
                                </div>

                                <div className="bg-space-800/80 rounded-lg p-4 border border-white/5 flex items-center justify-between group hover:border-purple-400/30 transition-colors">
                                    <div className="flex items-center gap-3 text-white/60">
                                        <Disc size={18} />
                                        <span className="text-sm font-medium uppercase tracking-wider">Known Moons</span>
                                    </div>
                                    <span className="text-white font-bold">{PLANET_DATA[selectedPlanet].moons}</span>
                                </div>
                            </div>

                            <div className="mt-auto pt-10">
                                <button className="w-full py-4 rounded-lg border border-neon-cyan text-neon-cyan font-bold hover:bg-neon-cyan hover:text-black transition-all duration-300 text-sm uppercase tracking-widest shadow-[0_0_15px_rgba(0,240,255,0.2)] hover:shadow-[0_0_25px_rgba(0,240,255,0.4)]">
                                    Full Telemetry Report
                                </button>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </section>
    );
}
