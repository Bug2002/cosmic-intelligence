"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Globe, ChevronLeft, ChevronRight, Play, Pause, Calendar } from "lucide-react";

type EpicImage = {
    identifier: string;
    caption: string;
    image: string;
    version: string;
    centroid_coordinates: {
        lat: number;
        lon: number;
    };
    dscovr_j2000_position: {
        x: number;
        y: number;
        z: number;
    };
    date: string;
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

export default function EarthLive() {
    const [images, setImages] = useState<EpicImage[]>([]);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [isPlaying, setIsPlaying] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [isFallback, setIsFallback] = useState(false);
    const [metaTimestamp, setMetaTimestamp] = useState<number | undefined>(undefined);

    useEffect(() => {
        async function fetchEpicData() {
            try {
                const res = await fetch("/api/nasa/epic");
                const data = await res.json();

                if (data.error) {
                    setError(data.error);
                } else if (data.items && Array.isArray(data.items) && data.items.length > 0) {
                    setImages(data.items);
                    if (data._meta?.isFallback) setIsFallback(true);
                    if (data._meta?.timestamp) setMetaTimestamp(data._meta.timestamp);
                }
            } catch (err) {
                console.error("Failed to fetch EPIC data:", err);
                setError("NASA EPIC data temporarily unavailable.");
            } finally {
                setLoading(false);
            }
        }

        fetchEpicData();
    }, []);

    useEffect(() => {
        let interval: NodeJS.Timeout;
        if (isPlaying && images.length > 0) {
            interval = setInterval(() => {
                setCurrentIndex((prev) => (prev + 1) % images.length);
            }, 1000);
        }
        return () => clearInterval(interval);
    }, [isPlaying, images.length]);

    const handlePrevious = () => {
        setCurrentIndex((prev) => (prev - 1 + images.length) % images.length);
        setIsPlaying(false);
    };

    const handleNext = () => {
        setCurrentIndex((prev) => (prev + 1) % images.length);
        setIsPlaying(false);
    };

    const getImageUrl = (imageName: string, dateString: string) => {
        // EPIC image URL format: https://epic.gsfc.nasa.gov/archive/natural/YYYY/MM/DD/png/epic_1b_20151031074844.png
        const date = dateString.split(" ")[0].split("-");
        const year = date[0];
        const month = date[1];
        const day = date[2];

        // Using api.nasa.gov route which requires API key for full resolution, 
        // but the epic.gsfc.nasa.gov archive is public for images.
        return `https://epic.gsfc.nasa.gov/archive/natural/${year}/${month}/${day}/png/${imageName}.png`;
    };

    return (
        <section id="earth" className="py-24 w-full bg-space-900 border-t border-white/5 relative">
            <div className="container mx-auto px-6 max-w-7xl">
                <div className="flex flex-col md:flex-row items-start md:items-end justify-between mb-12 gap-6">
                    <div>
                        <div className="inline-flex items-center gap-2 mb-3 px-4 py-1.5 rounded-full border border-blue-400/20 bg-blue-400/5">
                            <Globe className="text-blue-400" size={18} />
                            <span className="text-xs font-semibold text-blue-400 tracking-widest uppercase">DSCOVR Satellite</span>
                        </div>
                        <h2 className="text-4xl md:text-5xl font-bold text-white mb-4">Earth Live View</h2>
                        <p className="text-white/60 max-w-2xl">
                            Latest imagery from NASA&apos;s Earth Polychromatic Imaging Camera (EPIC) aboard the DSCOVR satellite, 1 million miles away.
                        </p>
                    </div>

                    {images.length > 0 && (
                        <div className="flex items-center gap-4 bg-space-800/80 p-2 rounded-full border border-white/10 glass">
                            <button
                                onClick={handlePrevious}
                                className="p-3 rounded-full hover:bg-white/10 text-white transition-colors"
                            >
                                <ChevronLeft size={20} />
                            </button>
                            <button
                                onClick={() => setIsPlaying(!isPlaying)}
                                className="p-3 rounded-full bg-neon-cyan/20 text-neon-cyan hover:bg-neon-cyan/30 transition-colors border border-neon-cyan/30"
                            >
                                {isPlaying ? <Pause size={20} /> : <Play size={20} />}
                            </button>
                            <button
                                onClick={handleNext}
                                className="p-3 rounded-full hover:bg-white/10 text-white transition-colors"
                            >
                                <ChevronRight size={20} />
                            </button>
                        </div>
                    )}
                </div>

                {loading ? (
                    <div className="w-full aspect-video md:aspect-[21/9] bg-space-800/50 rounded-2xl border border-white/10 flex items-center justify-center">
                        <div className="w-12 h-12 border-4 border-white/10 border-t-blue-400 rounded-full animate-spin"></div>
                    </div>
                ) : images.length > 0 ? (
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                        <div className="lg:col-span-2 relative aspect-square md:aspect-video rounded-3xl overflow-hidden glass-card p-0 border border-white/10 bg-black flex items-center justify-center group">
                            <AnimatePresence mode="wait">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <motion.img
                                    key={images[currentIndex].image}
                                    src={getImageUrl(images[currentIndex].image, images[currentIndex].date)}
                                    alt={`Earth on ${images[currentIndex].date}`}
                                    initial={{ opacity: 0, scale: 0.95 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    exit={{ opacity: 0 }}
                                    transition={{ duration: 0.5 }}
                                    className="w-full h-full object-contain p-4 drop-shadow-[0_0_50px_rgba(255,255,255,0.1)] group-hover:drop-shadow-[0_0_80px_rgba(0,240,255,0.2)] transition-all duration-700"
                                    loading="lazy"
                                />
                            </AnimatePresence>

                            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />

                            <div className="absolute bottom-6 left-6 right-6 flex justify-between items-end opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none">
                                <div>
                                    <div className="text-[10px] text-white/50 uppercase tracking-widest mb-1">Image ID</div>
                                    <div className="text-sm font-mono text-white/80">{images[currentIndex].image}</div>
                                </div>
                                <div className="text-right">
                                    <div className="text-[10px] text-white/50 uppercase tracking-widest mb-1">Observation Date</div>
                                    <div className="text-sm font-mono text-white/80">{images[currentIndex].date}</div>
                                </div>
                            </div>
                        </div>

                        <div className="flex flex-col gap-6">
                            <div className="glass-card flex-1">
                                <h3 className="text-xl font-bold text-white mb-6">Telemetry Data</h3>

                                <div className="space-y-6">
                                    <div>
                                        <div className="flex items-center justify-between text-white/50 mb-2">
                                            <div className="flex items-center gap-2">
                                                <Calendar size={16} />
                                                <span className="text-xs uppercase tracking-widest">Timestamp (UTC)</span>
                                            </div>
                                            <span className="text-xs text-neon-cyan/70 bg-neon-cyan/10 px-2 py-0.5 rounded border border-neon-cyan/20">
                                                {(() => {
                                                    const imgDate = new Date(images[currentIndex].date + " UTC").getTime();
                                                    const ageMins = Math.floor((Date.now() - imgDate) / 60000);
                                                    const h = Math.floor(ageMins / 60);
                                                    const m = ageMins % 60;
                                                    return `${h}h ${m}m ago`;
                                                })()}
                                            </span>
                                        </div>
                                        <div className="text-lg text-white font-mono bg-space-800/50 p-3 rounded border border-white/5">
                                            {images[currentIndex].date}
                                        </div>
                                    </div>

                                    <div>
                                        <div className="text-xs text-white/50 uppercase tracking-widest mb-2">Centroid Coordinates</div>
                                        <div className="grid grid-cols-2 gap-3">
                                            <div className="bg-space-800/50 p-3 rounded border border-white/5">
                                                <div className="text-[10px] text-white/40 uppercase mb-1">Latitude</div>
                                                <div className="text-sm text-neon-cyan font-mono">
                                                    {images[currentIndex].centroid_coordinates.lat.toFixed(4)}°
                                                </div>
                                            </div>
                                            <div className="bg-space-800/50 p-3 rounded border border-white/5">
                                                <div className="text-[10px] text-white/40 uppercase mb-1">Longitude</div>
                                                <div className="text-sm text-neon-cyan font-mono">
                                                    {images[currentIndex].centroid_coordinates.lon.toFixed(4)}°
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <div>
                                        <div className="text-xs text-white/50 uppercase tracking-widest mb-2">DSCOVR Position (J2000)</div>
                                        <div className="space-y-2">
                                            <div className="flex justify-between items-center text-sm font-mono bg-space-800/50 p-2 rounded border border-white/5">
                                                <span className="text-white/40">X</span>
                                                <span className="text-white">{images[currentIndex].dscovr_j2000_position.x.toExponential(4)} km</span>
                                            </div>
                                            <div className="flex justify-between items-center text-sm font-mono bg-space-800/50 p-2 rounded border border-white/5">
                                                <span className="text-white/40">Y</span>
                                                <span className="text-white">{images[currentIndex].dscovr_j2000_position.y.toExponential(4)} km</span>
                                            </div>
                                            <div className="flex justify-between items-center text-sm font-mono bg-space-800/50 p-2 rounded border border-white/5">
                                                <span className="text-white/40">Z</span>
                                                <span className="text-white">{images[currentIndex].dscovr_j2000_position.z.toExponential(4)} km</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="glass-card border-neon-cyan/20 bg-neon-cyan/5">
                                <div className="flex items-center justify-between mb-4">
                                    <span className="text-xs font-semibold text-neon-cyan tracking-widest uppercase">Sequence</span>
                                    <span className="text-sm font-mono text-white/70">{currentIndex + 1} / {images.length}</span>
                                </div>

                                {/* Timeline slider representation */}
                                <div className="w-full h-1.5 bg-space-800 rounded-full overflow-hidden relative mb-4">
                                    <motion.div
                                        className="absolute top-0 left-0 h-full bg-neon-cyan"
                                        initial={{ width: 0 }}
                                        animate={{ width: `${((currentIndex + 1) / images.length) * 100}%` }}
                                        transition={{ duration: 0.3 }}
                                    />
                                </div>
                            </div>

                            <DataAttribution
                                source="NASA EPIC Live View"
                                timestamp={metaTimestamp}
                                isFallback={isFallback}
                                link="https://epic.gsfc.nasa.gov/"
                            />
                        </div>
                    </div>
                ) : error ? (
                    <div className="w-full p-12 glass-card text-center border-hazard-red/20">
                        <Globe size={48} className="text-hazard-red/20 mx-auto mb-4" />
                        <p className="text-white/70">{error}</p>
                    </div>
                ) : (
                    <div className="w-full p-12 glass-card text-center">
                        <Globe size={48} className="text-white/20 mx-auto mb-4" />
                        <p className="text-white/50">Awaiting dataset synchronization...</p>
                    </div>
                )}
            </div>
        </section>
    );
}
