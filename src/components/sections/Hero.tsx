"use client";

import React, { useEffect, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { motion, useScroll, useTransform } from "framer-motion";
import { ChevronDown, Activity, Satellite, ShieldAlert } from "lucide-react";
import Earth from "@/components/3d/Earth";

const MemoizedEarth = React.memo(Earth);

type HeroData = {
    apodTitle: string;
    neoCount: number;
    activeMissions: number;
};

export default function Hero() {
    const [data, setData] = useState<HeroData | null>(null);

    // Subtle parallax effect
    const { scrollY } = useScroll();
    const backgroundParallax = useTransform(scrollY, [0, 1000], [0, 200]);
    const contentParallax = useTransform(scrollY, [0, 1000], [0, -50]);

    useEffect(() => {
        async function fetchHeroData() {
            try {
                // Fetch directly from API
                const [apodRes, neoRes] = await Promise.all([
                    fetch("/api/nasa/apod"),
                    fetch("/api/nasa/neo"),
                ]);

                const apod = await apodRes.json();
                const neo = await neoRes.json();

                setData({
                    apodTitle: apod.title || "Cosmic Intelligence",
                    neoCount: neo.element_count || 0,
                    activeMissions: 142, // Mocked for now
                });
            } catch (err) {
                console.error("Failed to fetch hero data:", err);
            }
        }

        fetchHeroData();
    }, []);

    return (
        <section className="relative w-full h-screen flex flex-col items-center justify-center overflow-hidden">
            {/* 3D Background */}
            <motion.div style={{ y: backgroundParallax }} className="absolute inset-0 z-0 pointer-events-none md:pointer-events-auto opacity-60 md:opacity-100">
                <Canvas camera={{ position: [0, 0, 6], fov: 45 }}>
                    <OrbitControls
                        enableZoom={false}
                        enablePan={false}
                        autoRotate
                        autoRotateSpeed={0.5}
                    />
                    <MemoizedEarth />
                </Canvas>
            </motion.div>

            {/* Overlay Content */}
            <motion.div style={{ y: contentParallax }} className="relative z-10 container mx-auto px-6 flex flex-col items-center justify-center h-full text-center mt-16">
                <motion.div
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 2, ease: "easeOut" }}
                    className="max-w-4xl"
                >
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded border border-hazard-red/30 bg-hazard-red/10 mb-8 backdrop-blur-md">
                        <span className="w-1.5 h-1.5 rounded-full bg-hazard-red animate-pulse" />
                        <span className="text-[10px] font-bold text-white tracking-widest uppercase">Live Data</span>
                    </div>

                    <h1 className="text-5xl md:text-7xl font-bold tracking-tight mb-6 text-white drop-shadow-2xl">
                        Live Space Intelligence. <br />
                        <span className="text-transparent bg-clip-text bg-gradient-to-r from-white to-white/50">
                            Powered by Real Data.
                        </span>
                    </h1>

                    <p className="text-lg text-white/60 max-w-2xl mx-auto mb-12 font-light leading-relaxed">
                        Explore the universe through official space agency data.
                        Monitoring Near Earth Objects, planetary missions, and deep space observations in real-time.
                    </p>

                    {/* Live Data Glass Panel */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-4xl w-full mx-auto">
                        <motion.div
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.8, delay: 0.4 }}
                            className="glass-card flex flex-col items-center p-6"
                        >
                            <Satellite className="text-neon-cyan mb-3" size={24} />
                            <div className="text-xl md:text-2xl font-bold text-white mb-1 w-full text-center px-2">
                                {data ? (
                                    <span
                                        className="line-clamp-2"
                                        title={data.apodTitle}
                                    >
                                        {data.apodTitle}
                                    </span>
                                ) : (
                                    <div className="h-6 w-32 bg-white/10 animate-pulse rounded mx-auto" />
                                )}
                            </div>
                            <div className="text-xs text-white/50 uppercase tracking-widest mt-1">Latest Observation</div>
                        </motion.div>

                        <motion.div
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.8, delay: 0.6 }}
                            className="glass-card flex flex-col items-center p-6 border-hazard-yellow/30"
                        >
                            <ShieldAlert className="text-hazard-yellow mb-3" size={24} />
                            <div className="text-3xl font-bold text-white mb-1">
                                {data ? data.neoCount : <div className="h-8 w-16 bg-white/10 animate-pulse rounded" />}
                            </div>
                            <div className="text-xs text-white/50 uppercase tracking-widest">NEOs Today</div>
                        </motion.div>

                        <motion.div
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.8, delay: 0.8 }}
                            className="glass-card flex flex-col items-center p-6"
                        >
                            <Activity className="text-neon-cyan mb-3" size={24} />
                            <div className="text-3xl font-bold text-white mb-1">
                                {data ? data.activeMissions : <div className="h-8 w-16 bg-white/10 animate-pulse rounded" />}
                            </div>
                            <div className="text-xs text-white/50 uppercase tracking-widest">Active Missions</div>
                        </motion.div>
                    </div>
                </motion.div>
            </motion.div>

            {/* Scroll Indicator */}
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 1, delay: 1.5 }}
                className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 z-10"
            >
                <span className="text-[10px] uppercase tracking-[0.3em] text-white/40">Scroll to Explore</span>
                <motion.div
                    animate={{ y: [0, 8, 0] }}
                    transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
                >
                    <ChevronDown className="text-neon-cyan/70" size={20} />
                </motion.div>
            </motion.div>
        </section>
    );
}
