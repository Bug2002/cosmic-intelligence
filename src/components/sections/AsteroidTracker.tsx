"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Radar, AlertTriangle, ShieldCheck, Ruler, Activity } from "lucide-react";
import clsx from "clsx";

type Asteroid = {
    id: string;
    name: string;
    is_potentially_hazardous_asteroid: boolean;
    estimated_diameter: {
        meters: { estimated_diameter_max: number };
    };
    close_approach_data: Array<{
        relative_velocity: { kilometers_per_hour: string };
        miss_distance: { kilometers: string };
    }>;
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
        <div className="mt-8 pt-6 border-t border-white/5 flex flex-col md:flex-row md:items-center justify-between gap-4 pointer-events-auto">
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

export default function AsteroidTracker() {
    const [asteroids, setAsteroids] = useState<Asteroid[]>([]);
    const [loading, setLoading] = useState(true);
    const [metaTimestamp, setMetaTimestamp] = useState<number | undefined>(undefined);
    const [isFallback, setIsFallback] = useState(false);

    useEffect(() => {
        async function fetchAsteroids() {
            try {
                const res = await fetch("/api/nasa/neo");
                const data = await res.json();

                // Extract all asteroids from the dates object and flatten into array
                if (data.near_earth_objects) {
                    const allAsteroids: Asteroid[] = [];
                    Object.values(data.near_earth_objects).forEach((dayArray: unknown) => {
                        allAsteroids.push(...(dayArray as Asteroid[]));
                    });

                    // Sort by hazard status first, then by miss distance
                    allAsteroids.sort((a, b) => {
                        if (a.is_potentially_hazardous_asteroid === b.is_potentially_hazardous_asteroid) {
                            const distA = parseFloat(a.close_approach_data[0]?.miss_distance.kilometers || "0");
                            const distB = parseFloat(b.close_approach_data[0]?.miss_distance.kilometers || "0");
                            return distA - distB;
                        }
                        return a.is_potentially_hazardous_asteroid ? -1 : 1;
                    });

                    // Get top 6
                    setAsteroids(allAsteroids.slice(0, 6));

                    if (data._meta?.timestamp) setMetaTimestamp(data._meta.timestamp);
                    if (data._meta?.isFallback) setIsFallback(true);
                }
            } catch (err) {
                console.error("Failed to fetch NEOs:", err);
            } finally {
                setLoading(false);
            }
        }

        fetchAsteroids();
    }, []);

    return (
        <section id="asteroids" className="py-24 w-full bg-space-900 border-t border-white/5 relative overflow-hidden">
            {/* Radar Background Effect */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] rounded-full border border-neon-cyan/5 opacity-50 flex items-center justify-center pointer-events-none">
                <div className="w-[600px] h-[600px] rounded-full border border-neon-cyan/10 flex items-center justify-center">
                    <div className="w-[400px] h-[400px] rounded-full border border-neon-cyan/20 flex items-center justify-center">
                        <div className="w-1/2 h-full origin-bottom rounded-tl-[200px] border-l-2 border-t-2 border-neon-cyan/40 animate-[spin_4s_linear_infinite] bg-gradient-to-tr from-transparent via-neon-cyan/5 to-neon-cyan/20" style={{ rotate: '45deg' }}></div>
                    </div>
                </div>
            </div>

            <div className="container relative z-10 mx-auto px-6 max-w-7xl">
                <div className="mb-12 text-center flex flex-col items-center">
                    <div className="inline-flex items-center gap-2 mb-3 px-4 py-1.5 rounded-full border border-neon-cyan/20 bg-neon-cyan/5">
                        <Radar className="text-neon-cyan" size={18} />
                        <span className="text-xs font-semibold text-neon-cyan tracking-widest uppercase">Deep Space Radar</span>
                    </div>
                    <h2 className="text-4xl md:text-5xl font-bold text-white mb-4">Asteroid Tracker</h2>
                    <p className="text-white/60 max-w-2xl text-center">
                        Monitoring Near Earth Objects (NEOs) utilizing active telemetry from NASA&apos;s Planetary Defense Coordination Office.
                    </p>
                </div>

                {loading ? (
                    <div className="flex justify-center py-20">
                        <div className="w-10 h-10 border-4 border-white/10 border-t-neon-cyan rounded-full animate-spin"></div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {asteroids.map((asteroid, i) => {
                            const speedKm = parseFloat(asteroid.close_approach_data[0]?.relative_velocity.kilometers_per_hour || "0");
                            const distanceKm = parseFloat(asteroid.close_approach_data[0]?.miss_distance.kilometers || "0");
                            const sizeM = asteroid.estimated_diameter.meters.estimated_diameter_max;
                            const isHazard = asteroid.is_potentially_hazardous_asteroid;

                            const formatVal = (num: number) => num.toLocaleString(undefined, { maximumFractionDigits: 2 });

                            return (
                                <motion.div
                                    key={asteroid.id}
                                    initial={{ opacity: 0, y: 30 }}
                                    whileInView={{ opacity: 1, y: 0 }}
                                    viewport={{ once: true }}
                                    transition={{ duration: 0.5, delay: i * 0.1 }}
                                    className={clsx(
                                        "glass-card border-t-4",
                                        isHazard ? "border-t-hazard-red hover:border-hazard-red/50" : "border-t-space-700 hover:border-neon-cyan/50"
                                    )}
                                >
                                    <div className="flex justify-between items-start mb-6">
                                        <div>
                                            <h3 className="text-xl font-bold text-white mb-1">{asteroid.name.replace(/[()]/g, '')}</h3>
                                            <div className="text-xs text-white/50 tracking-widest font-mono">ID: {asteroid.id}</div>
                                        </div>
                                        {isHazard ? (
                                            <div className="bg-hazard-red/10 px-3 py-1 rounded border border-hazard-red/30 flex items-center gap-1.5">
                                                <AlertTriangle size={14} className="text-hazard-red" />
                                                <span className="text-[10px] font-bold text-hazard-red uppercase tracking-wider">Hazard</span>
                                            </div>
                                        ) : (
                                            <div className="bg-hazard-green/10 px-3 py-1 rounded border border-hazard-green/30 flex items-center gap-1.5">
                                                <ShieldCheck size={14} className="text-hazard-green" />
                                                <span className="text-[10px] font-bold text-hazard-green uppercase tracking-wider">Safe</span>
                                            </div>
                                        )}
                                    </div>

                                    <div className="space-y-4 font-mono text-sm">
                                        <div className="flex justify-between items-center pb-2 border-b border-white/5">
                                            <div className="flex items-center gap-2 text-white/40">
                                                <Ruler size={14} />
                                                <span>Diameter</span>
                                            </div>
                                            <div className="text-right">
                                                <div className="text-white">~{formatVal(sizeM)} m</div>
                                                <div className="text-[10px] text-white/40">{formatVal(sizeM * 3.28084)} ft</div>
                                            </div>
                                        </div>
                                        <div className="flex justify-between items-center pb-2 border-b border-white/5">
                                            <div className="flex items-center gap-2 text-white/40">
                                                <Activity size={14} />
                                                <span>Velocity</span>
                                            </div>
                                            <div className="text-right">
                                                <div className="text-white">{formatVal(speedKm)} km/h</div>
                                                <div className="text-[10px] text-white/40">{formatVal(speedKm * 0.621371)} mph</div>
                                            </div>
                                        </div>
                                        <div className="flex justify-between items-center">
                                            <div className="flex items-center gap-2 text-white/40">
                                                <Radar size={14} />
                                                <span>Miss Distance</span>
                                            </div>
                                            <div className="text-right">
                                                <div className={clsx("font-bold", isHazard ? "text-hazard-red" : "text-neon-cyan")}>{formatVal(distanceKm)} km</div>
                                                <div className="text-[10px] text-white/40">{formatVal(distanceKm * 0.621371)} miles</div>
                                            </div>
                                        </div>
                                    </div>
                                </motion.div>
                            );
                        })}
                    </div>
                )}

                <DataAttribution
                    source="NASA NeoWs (Near Earth Object Web Service)"
                    timestamp={metaTimestamp}
                    isFallback={isFallback}
                    link="https://cneos.jpl.nasa.gov/"
                />
            </div>
        </section>
    );
}
