"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Camera, Image as ImageIcon, Orbit, Activity } from "lucide-react";
import Image from "next/image";

type DashboardData = {
    apod: {
        error?: string;
        url?: string;
        title?: string;
        explanation?: string;
        media_type?: string;
        _meta?: {
            isFallback?: boolean;
            timestamp?: number;
        };
    };
    mars: {
        error?: string;
        photos?: Array<{
            img_src: string;
            sol: number;
            earth_date: string;
            rover: { name: string };
            camera: { name: string; full_name: string };
        }>;
        _meta?: {
            isFallback?: boolean;
            timestamp?: number;
        };
    };
    neo: {
        element_count?: number;
        near_earth_objects?: Record<string, Record<string, unknown>[]>;
        _meta?: {
            isFallback?: boolean;
            timestamp?: number;
        };
    };
};

// Trust Engineering: Transparent Sourcing Component
function DataAttribution({ source, timestamp, isFallback, link }: { source: string, timestamp?: number, isFallback?: boolean, link: string }) {
    const [now, setNow] = useState<number | null>(null);

    useEffect(() => {
        const timer = setTimeout(() => setNow(Date.now()), 0);
        const interval = setInterval(() => {
            setNow(Date.now());
        }, 60000);
        return () => {
            clearTimeout(timer);
            clearInterval(interval);
        };
    }, []);

    const dataAgeMins = timestamp && now ? Math.floor((now - timestamp) / 60000) : 0;

    return (
        <div className="mt-6 pt-4 border-t border-white/5 flex flex-col md:flex-row md:items-center justify-between gap-4 pointer-events-auto">
            <div className="flex flex-col gap-1">
                <div className="text-[10px] text-white/40 uppercase tracking-widest flex items-center gap-2">
                    Source: {source}
                    {isFallback && <span className="text-hazard-yellow bg-hazard-yellow/10 border border-hazard-yellow/20 px-1.5 py-0.5 rounded ml-1">Showing last successful transmission</span>}
                </div>
                {timestamp && (
                    <div className="text-[10px] text-white/30 font-mono tracking-wider">
                        Last Synced: {new Date(timestamp).toISOString().replace('T', ' ').slice(0, 19)} UTC
                        <span className="ml-2 text-white/20">| Data Age: {dataAgeMins}m</span>
                    </div>
                )}
            </div>
            <a href={link} target="_blank" rel="noopener noreferrer" className="text-[9px] font-bold text-neon-cyan/70 hover:text-neon-cyan border border-neon-cyan/20 hover:border-neon-cyan/50 px-3 py-1.5 rounded uppercase tracking-wider transition-colors inline-block w-max">
                View Official Source
            </a>
        </div>
    );
}

export default function Dashboard() {
    const [data, setData] = useState<DashboardData | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        async function fetchDashboard() {
            try {
                const [apodRes, marsRes, neoRes] = await Promise.all([
                    fetch("/api/nasa/apod"),
                    fetch("/api/nasa/mars"),
                    fetch("/api/nasa/neo"),
                ]);

                const apod = await apodRes.json();
                const mars = await marsRes.json();
                const neo = await neoRes.json();

                setData({ apod, mars, neo });
            } catch (err) {
                console.error("Failed to fetch dashboard data:", err);
            } finally {
                setLoading(false);
            }
        }

        fetchDashboard();
    }, []);

    if (loading) {
        return (
            <section id="dashboard" className="py-24 container mx-auto px-6 w-full flex flex-col items-center justify-center min-h-[50vh]">
                <div className="w-12 h-12 border-4 border-neon-cyan/20 border-t-neon-cyan rounded-full animate-spin"></div>
                <p className="mt-4 text-white/50 animate-pulse tracking-widest text-sm uppercase">Loading Live Feeds...</p>
            </section>
        );
    }

    // Safely extract Mars photos
    const latestMarsPhoto = data?.mars?.photos?.[0];

    // Flatten the NEO date arrays gracefully if data exists
    const neoObj = data?.neo?.near_earth_objects as Record<string, unknown[]> | undefined;
    const allNeos: unknown[] = neoObj ? Object.values(neoObj).flat() : [];

    // Explicitly calculate true count from extracted arrays (avoid element_count which might mismatch)
    const neoCount = allNeos.length || (Number(data?.neo?.element_count) || 0);
    const hazardousCount = allNeos.filter(
        (obj) => (obj as Record<string, unknown>)?.is_potentially_hazardous_asteroid
    ).length;

    return (
        <section id="dashboard" className="py-24 w-full bg-space-900 border-t border-white/5">
            <div className="container w-full max-w-7xl mx-auto px-6">
                <div className="mb-12 flex items-end justify-between">
                    <div>
                        <div className="inline-flex items-center gap-2 mb-3">
                            <Activity className="text-neon-cyan" size={18} />
                            <span className="text-xs font-semibold text-neon-cyan tracking-widest uppercase">System Overview</span>
                        </div>
                        <h2 className="text-4xl font-bold text-white">Live Dashboard</h2>
                    </div>
                    <p className="text-sm font-light text-white/50 tracking-wider">UPDATED: JUST NOW</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 w-full">
                    {/* APOD Main Card - spans 8 cols */}
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.6 }}
                        className="md:col-span-8 glass-card p-0 overflow-hidden relative group min-h-[400px] flex flex-col justify-end"
                    >
                        {data?.apod?.error ? (
                            <div className="absolute inset-0 w-full h-full z-0 bg-space-800 flex flex-col items-center justify-center p-6 text-center border border-hazard-red/20 shadow-inner shadow-hazard-red/5">
                                <ImageIcon size={48} className="text-hazard-red/50 mb-4" />
                                <p className="text-white/70 text-sm">{data.apod.error}</p>
                            </div>
                        ) : !data?.apod?.url ? (
                            <div className="absolute inset-0 w-full h-full z-0 bg-space-800 flex flex-col items-center justify-center p-6 text-center">
                                <ImageIcon size={48} className="text-white/20 mb-4" />
                                <p className="text-white/50 text-sm">Unable to fetch today’s observation.</p>
                            </div>
                        ) : data?.apod?.media_type === "video" ? (
                            data.apod.url.includes("youtube") || data.apod.url.includes("vimeo") ? (
                                <iframe
                                    src={data.apod.url}
                                    title={data.apod.title}
                                    allowFullScreen
                                    className="absolute inset-0 w-full h-full z-0 object-cover"
                                />
                            ) : (
                                <video
                                    src={data.apod.url}
                                    autoPlay
                                    loop
                                    muted
                                    playsInline
                                    className="absolute inset-0 w-full h-full z-0 object-cover"
                                />
                            )
                        ) : (
                            <img
                                src={data!.apod.url as string}
                                alt={(data!.apod.title as string) || "Astronomy Picture"}
                                className="absolute inset-0 w-full h-full object-cover z-0 group-hover:scale-105 transition-transform duration-700"
                                onError={(e) => {
                                    e.currentTarget.src = 'https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&q=80&w=2000';
                                }}
                            />
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-space-900 via-space-900/80 md:via-space-900/60 to-transparent z-10 pointer-events-none" />

                        {data?.apod?._meta?.isFallback && (
                            <div className="absolute top-6 right-6 z-30 pointer-events-none">
                                <span className="px-3 py-1.5 rounded bg-hazard-yellow/20 text-hazard-yellow text-[10px] font-bold uppercase tracking-wider border border-hazard-yellow/10 shadow-[0_0_15px_rgba(255,170,0,0.15)] flex items-center gap-2">
                                    <Activity size={12} className="animate-pulse" />
                                    Showing last successful transmission
                                </span>
                            </div>
                        )}

                        <div className="relative z-20 p-8 pt-32 pointer-events-none">
                            <div className="flex items-center gap-2 mb-3">
                                <ImageIcon className="text-neon-cyan" size={16} />
                                <span className="text-xs font-semibold text-neon-cyan tracking-widest uppercase">Astronomy Picture of the Day</span>
                            </div>
                            <h3
                                className="text-2xl md:text-3xl font-bold text-white mb-3 tracking-tight line-clamp-2"
                                title={data?.apod?.title}
                            >
                                {data?.apod?.title || "No Title Available"}
                            </h3>
                            <p className="text-white/70 text-sm line-clamp-2 md:line-clamp-3 max-w-2xl mb-4">
                                {data?.apod?.explanation || "No explanation provided."}
                            </p>

                            <DataAttribution
                                source="NASA Open API (APOD)"
                                timestamp={data?.apod?._meta?.timestamp}
                                isFallback={data?.apod?._meta?.isFallback}
                                link="https://apod.nasa.gov/apod/astropix.html"
                            />
                        </div>
                    </motion.div>

                    {/* Mars Rover Card - spans 4 cols */}
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.6, delay: 0.2 }}
                        className="md:col-span-4 glass-card p-0 overflow-hidden relative group min-h-[400px] flex flex-col"
                    >
                        {data?.mars?._meta?.isFallback && (
                            <div className="absolute top-4 right-4 z-30 pointer-events-none">
                                <span className="px-2 py-1 rounded bg-hazard-yellow/20 text-hazard-yellow text-[9px] font-bold uppercase tracking-wider border border-hazard-yellow/10 shadow-[0_0_10px_rgba(255,170,0,0.1)] flex items-center gap-1">
                                    <Activity size={10} className="animate-pulse" />
                                    Last Transmitted
                                </span>
                            </div>
                        )}
                        <div className="h-48 relative overflow-hidden bg-space-800">
                            {data?.mars?.error ? (
                                <div className="flex flex-col items-center justify-center w-full h-full p-4 text-center border-b border-hazard-red/20">
                                    <Camera size={32} className="mb-2 text-hazard-red/50" />
                                    <p className="text-xs text-white/70 px-4">{data.mars.error}</p>
                                </div>
                            ) : latestMarsPhoto ? (
                                <img
                                    src={latestMarsPhoto.img_src}
                                    alt="Mars Rover"
                                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700"
                                />
                            ) : (
                                <div className="flex flex-col items-center justify-center w-full h-full text-white/20 p-4 text-center">
                                    <Camera size={32} className="mb-2" />
                                    <p className="text-xs text-white/50">No recent rover imagery available.</p>
                                </div>
                            )}
                        </div>
                        <div className="p-6 relative z-20 flex-1 flex flex-col">
                            <div className="flex items-center gap-2 mb-3">
                                <Camera className="text-neon-cyan" size={16} />
                                <span className="text-xs font-semibold text-neon-cyan tracking-widest uppercase">Mars Curiosity</span>
                            </div>
                            <h3 className="text-xl font-bold text-white mb-2">Latest Surface Scan</h3>
                            <div className="text-sm text-white/60 mb-4 leading-relaxed flex-1">
                                {data?.mars?.error ? (
                                    <span className="text-hazard-red">No data available</span>
                                ) : (
                                    <>
                                        Captured by {latestMarsPhoto?.rover?.name || 'Curiosity'}.<br />
                                        Sol {latestMarsPhoto?.sol || '---'} (Earth Date: {latestMarsPhoto?.earth_date || 'YYYY-MM-DD'})<br />
                                        Camera: {latestMarsPhoto?.camera?.full_name || latestMarsPhoto?.camera?.name || 'Mastcam'}
                                    </>
                                )}
                            </div>

                            <div className="mt-auto">
                                <DataAttribution
                                    source="NASA Open API (Mars Rover Photos)"
                                    timestamp={data?.mars?._meta?.timestamp}
                                    isFallback={data?.mars?._meta?.isFallback}
                                    link="https://mars.nasa.gov/msl/multimedia/raw-images/"
                                />
                            </div>
                        </div>
                    </motion.div>

                    {/* NEO Summary Stats Card - spans 6 cols */}
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.6, delay: 0.4 }}
                        className="md:col-span-6 glass-card p-6 flex flex-col justify-between group"
                    >
                        <div className="flex items-start justify-between w-full">
                            <div>
                                <div className="flex items-center gap-2 mb-2">
                                    <Orbit className="text-hazard-yellow" size={18} />
                                    <span className="text-xs font-semibold text-hazard-yellow tracking-widest uppercase">Orbital Tracking</span>
                                </div>
                                <h3 className="text-2xl font-bold text-white mb-2">Near Earth Objects</h3>
                                <p className="text-white/60 text-sm mt-1 leading-relaxed max-w-xs">
                                    {neoCount} Near-Earth Objects detected today.<br />
                                    {hazardousCount > 0 ? (
                                        <span className="text-hazard-yellow font-medium">{hazardousCount} classified as potentially hazardous.</span>
                                    ) : (
                                        "0 classified as potentially hazardous."
                                    )}
                                </p>
                            </div>
                            <div className="text-5xl md:text-6xl font-black text-white drop-shadow-[0_0_15px_rgba(255,255,255,0.2)]">
                                {neoCount}
                            </div>
                        </div>

                        <div className="mt-4 w-full">
                            <DataAttribution
                                source="NASA NEO Feed"
                                timestamp={data?.neo?._meta?.timestamp}
                                isFallback={data?.neo?._meta?.isFallback}
                                link="https://cneos.jpl.nasa.gov/"
                            />
                        </div>
                    </motion.div>

                    {/* Countdown / Space Weather Dummy Card - spans 6 cols */}
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.6, delay: 0.6 }}
                        className="md:col-span-6 glass-card p-6 md:p-8 relative overflow-hidden"
                    >
                        <div className="absolute -right-10 -top-10 w-40 h-40 bg-neon-cyan/10 rounded-full blur-3xl"></div>
                        <div className="flex items-center gap-2 mb-4 relative z-10">
                            <Activity className="text-hazard-green" size={18} />
                            <span className="text-xs font-semibold text-hazard-green tracking-widest uppercase">System Status</span>
                        </div>
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 relative z-10">
                            <div className="bg-space-800/50 rounded-lg p-3 border border-white/5 text-center">
                                <div className="text-xl font-bold text-white mb-1">NOMINAL</div>
                                <div className="text-[10px] text-white/40 uppercase tracking-widest">Server Status</div>
                            </div>
                            <div className="bg-space-800/50 rounded-lg p-3 border border-white/5 text-center flex flex-col justify-center">
                                <div className="w-12 h-2 bg-space-900 rounded-full mx-auto overflow-hidden">
                                    <div className="w-full h-full bg-hazard-green rounded-full animate-pulse"></div>
                                </div>
                                <div className="text-[10px] text-white/40 uppercase tracking-widest mt-2">Data Links</div>
                            </div>
                            <div className="bg-space-800/50 rounded-lg p-3 border border-white/5 text-center col-span-2 flex items-center justify-between px-4">
                                <div className="text-left">
                                    <div className="text-[10px] text-white/40 uppercase tracking-widest mb-1">Next Sync</div>
                                    <div className="text-sm font-medium text-white">00:45:12</div>
                                </div>
                                <div className="w-6 h-6 rounded-full border border-neon-cyan/30 flex items-center justify-center">
                                    <div className="w-2 h-2 bg-neon-cyan rounded-full animate-ping"></div>
                                </div>
                            </div>
                        </div>
                    </motion.div>
                </div>
            </div>
        </section>
    );
}
