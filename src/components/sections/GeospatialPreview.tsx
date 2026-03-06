"use client";

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { MapPin, Activity, AlertTriangle, ShieldCheck, Clock } from "lucide-react";
import clsx from "clsx";
import GeoEarthPreview from "@/components/3d/GeoEarthPreview";
import MinimalOrbitalTest from "@/components/3d/MinimalOrbitalTest";
import { usePassPrediction } from '@/hooks/usePassPrediction';

interface GeoResult {
    userLat: number;
    userLon: number;
    issLat: number;
    issLon: number;
    surfaceDistanceKm: number;
    angularSeparationDeg: number;
    withinSkyRegion: boolean;
    timestampUTC: string;
    nextPassEta?: string | null;
    issVisibility?: string;
    projectedTrajectory?: { lat: number; lon: number }[];
    telemetrySource?: 'live' | 'cache' | 'tle-propagation' | 'unavailable';
}

export default function GeospatialPreview() {
    const [permissionGranted, setPermissionGranted] = useState<boolean | null>(null);
    const [loading, setLoading] = useState(false);
    const [geoResult, setGeoResult] = useState<GeoResult | null>(null);
    const [prevGeoResult, setPrevGeoResult] = useState<GeoResult | null>(null);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [tleSatrec, setTleSatrec] = useState<import('satellite.js').SatRec | null>(null);

    // Phase 6.26: Production Pass Prediction Engine offloaded to hook
    const { nextPass, timeUntilStart } = usePassPrediction(
        tleSatrec,
        geoResult ? geoResult.userLat : NaN,
        geoResult ? geoResult.userLon : NaN
    );

    // Auto-refresh logic (max once per 10s)
    useEffect(() => {
        if (!permissionGranted || !geoResult) return;

        const interval = setInterval(() => {
            fetchOverheadData(geoResult.userLat, geoResult.userLon);
        }, 10000); // 10s sync limit enforced by Architecture spec

        return () => clearInterval(interval);
    }, [permissionGranted, geoResult]);

    // Hard restrict to preview feature flag
    if (process.env.NEXT_PUBLIC_ENABLE_GEO_FEATURE !== "true") {
        return null;
    }

    const requestLocation = () => {
        setLoading(true);
        setErrorMsg(null);

        if (!navigator.geolocation) {
            setErrorMsg("Geolocation is not supported by your browser.");
            setLoading(false);
            return;
        }

        navigator.geolocation.getCurrentPosition(
            async (position) => {
                setPermissionGranted(true);
                await fetchOverheadData(position.coords.latitude, position.coords.longitude);
            },
            (err) => {
                console.warn("[Geolocation User Denied]", err);
                setPermissionGranted(false);
                setErrorMsg("Location access denied. Global overview mode active.");
                setLoading(false);
            }
        );
    };

    const fetchOverheadData = async (lat: number, lon: number) => {
        try {
            const res = await fetch("/api/geospatial/iss", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ userLat: lat, userLon: lon })
            });

            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.error || "Failed to fetch overhead telemetry.");
            }

            setGeoResult(prev => {
                // Keep the previous result around to calculate orbital delta-velocity
                if (prev) setPrevGeoResult(prev);
                return data;
            });
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : String(err);
            console.error("[Overhead Fetch Failed]", msg);
            
            // If we already have a valid state, preserve it and hide the hard error banner
            setGeoResult(current => {
                if (current) {
                    setErrorMsg(null);
                    return current;
                } else {
                    if (msg.includes("aborted") || msg.includes("Max retries") || msg.includes("fetch")) {
                        setErrorMsg("Re-synchronizing orbital datasets…");
                    } else {
                        setErrorMsg(msg || "Failed to establish orbital connection.");
                    }
                    return null;
                }
            });
        } finally {
            setLoading(false);
        }
    };

    let motionStatus = "Tracking lateral transit";
    let proximityLabel = "Orbital position: Beyond your sky region";

    if (geoResult) {
        if (geoResult.withinSkyRegion) {
            proximityLabel = "Within proximity window";
            motionStatus = "In proximity";
        } else {
            if (prevGeoResult) {
                const deltaAngle = prevGeoResult.angularSeparationDeg - geoResult.angularSeparationDeg;
                const degreesPerSecond = deltaAngle / 10; // 10s TTL

                if (degreesPerSecond > 0.005) {
                    motionStatus = `Approaching (Closing ${Math.abs(degreesPerSecond).toFixed(3)}°/s)`;
                    proximityLabel = geoResult.angularSeparationDeg < 25 ? "ISS nearing proximity window" : "ISS approaching your sky region";
                } else if (degreesPerSecond < -0.005) {
                    motionStatus = `Receding (Opening ${Math.abs(degreesPerSecond).toFixed(3)}°/s)`;
                    proximityLabel = "ISS receding from your sky region";
                } else {
                    motionStatus = "Steady / Lateral transit";
                    proximityLabel = "Orbital position: Beyond your sky region";
                }
            }
        }
    }

    return (
        <section className="w-full py-12 relative z-20 border-t border-neon-cyan/20 bg-black/40">
            <div className="container mx-auto px-6 max-w-7xl">

                <div className="mb-8 border-l-4 border-neon-cyan pl-4">
                    <h2 className="text-2xl font-bold text-white flex items-center gap-3 tracking-wider uppercase">
                        <MapPin className="text-neon-cyan" size={24} />
                        Overhead Intelligence <span className="text-[10px] text-neon-cyan bg-neon-cyan/10 px-2 py-0.5 rounded ml-2">PREVIEW</span>
                    </h2>
                    <p className="text-white/50 text-sm mt-1">Live orbital tracking synchronized to your exact coordinates.</p>
                </div>

                {!permissionGranted && !errorMsg && (
                    <motion.div
                        initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                        className="glass-card p-8 text-center flex flex-col items-center justify-center border-dashed border-2 border-white/5 bg-[#0a1122]/50"
                    >
                        <MapPin size={48} className="text-[#aaccff]/20 mb-4" />
                        <h3 className="text-xl font-bold text-[#e2eeff] mb-2">Location Authorization Required</h3>
                        <p className="text-[#aaccff]/50 text-sm mb-6 max-w-md mx-auto">
                            To calculate true orbital proximity and angular Zenith, Cosmic Intelligence requires your coordinates.
                            <br /><br />
                            <span className="text-hazard-green underline decoration-hazard-green/50 underline-offset-4">Privacy Lock:</span> Coordinates remain ephemeral in memory and are never logged or transmitted to third-party endpoints.
                        </p>
                        <button
                            onClick={requestLocation}
                            disabled={loading}
                            className="bg-neon-cyan text-black font-bold uppercase tracking-widest px-8 py-3 rounded-full hover:bg-neon-cyan/80 transition-colors flex items-center gap-2 disabled:opacity-50"
                        >
                            {loading ? <div className="w-5 h-5 border-2 border-black border-t-transparent rounded-full animate-spin"></div> : <Activity size={18} />}
                            {loading ? "Establishing Link..." : "Scan Overhead Sky"}
                        </button>
                    </motion.div>
                )}

                {errorMsg && (
                    <div className="bg-hazard-red/5 border border-hazard-red/20 text-hazard-red/80 p-4 rounded-xl flex items-center gap-3">
                        <AlertTriangle size={20} className="text-hazard-red/60" />
                        <span className="text-sm font-medium">{errorMsg}</span>
                    </div>
                )}

                {geoResult && (
                    <motion.div
                        initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }}
                        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4"
                    >
                        <div className="glass-card p-5 border-t-2 border-t-white/10">
                            <div className="text-[10px] text-[#aaccff]/40 uppercase tracking-widest mb-1">Target Identity</div>
                            <div className="text-lg font-bold text-[#e2eeff]">ISS (Zarya)</div>
                            <div className="text-xs text-[#aaccff]/50 font-mono mt-2">Altitude: ~408 km</div>
                        </div>

                        <div className="glass-card p-5 border-t-2 border-t-white/10">
                            <div className="text-[10px] text-[#aaccff]/40 uppercase tracking-widest mb-1">Surface Distance</div>
                            <div className="text-2xl font-bold text-[#e2eeff] font-mono">{geoResult.surfaceDistanceKm.toLocaleString()} <span className="text-sm text-[#aaccff]/50">km</span></div>
                            <div className="text-[10px] text-[#aaccff]/30 font-mono mt-1">Great-Circle Calculation</div>
                        </div>

                        <div className="glass-card p-5 border-t-2 border-t-white/10">
                            <div className="text-[10px] text-[#aaccff]/40 uppercase tracking-widest mb-1">Zenith Separation</div>
                            <div className="text-2xl font-bold text-[#e2eeff] font-mono">{geoResult.angularSeparationDeg.toFixed(1)}°</div>
                            <div className="text-[10px] text-[#aaccff]/30 font-mono mt-1">Angular Offset</div>
                        </div>

                        <div className={clsx(
                            "glass-card p-5 border-t-2 flex flex-col justify-center",
                            geoResult.withinSkyRegion ? "border-t-[#00ff66] bg-[#00ff66]/5" : "border-t-[#0a1122]"
                        )}>
                            <div className={clsx("flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider mb-2", geoResult.withinSkyRegion ? "text-hazard-green" : "text-neon-cyan")}>
                                {geoResult.withinSkyRegion ? <ShieldCheck size={16} /> : <AlertTriangle size={16} />}
                                {proximityLabel}
                            </div>
                            <div className="text-xs text-white/70 leading-relaxed font-mono">
                                {geoResult.withinSkyRegion
                                    ? "ISS currently within your sky region (orbital proximity)."
                                    : `Relative motion: ${motionStatus}`
                                }
                            </div>
                        </div>

                        <div className="col-span-full mt-2 flex justify-between items-center px-1">
                            {/* ETA PROJECTION BLOCK */}
                            <div className="flex items-center gap-2">
                                {!geoResult.withinSkyRegion && (
                                    <div className="text-[10px] uppercase font-mono tracking-widest flex items-center gap-1.5 transition-all">
                                        <Clock size={12} className={geoResult.nextPassEta ? "text-neon-cyan" : "text-white/30"} />
                                        <span className={geoResult.nextPassEta ? "text-neon-cyan font-bold" : "text-white/30"}>
                                            {geoResult.nextPassEta ? `NEXT PASS IN: ${geoResult.nextPassEta}` : 'NO ORBITAL PROXIMITY EXPECTED IN NEXT CYCLE'}
                                        </span>
                                    </div>
                                )}
                            </div>

                            <div className="flex items-center gap-3">
                                {/* Degraded telemetry badge */}
                                {geoResult.telemetrySource === 'tle-propagation' && (
                                    <span className="text-[9px] font-mono tracking-widest text-[#f59e0b]/70 flex items-center gap-1">
                                        <Activity size={9} className="text-[#f59e0b]/70" />
                                        Live telemetry degraded — using orbital prediction.
                                    </span>
                                )}
                                <span className="text-[10px] text-white/30 font-mono tracking-widest">
                                    LAST SYNC: {new Date(geoResult.timestampUTC).toLocaleTimeString('en-US', { hour12: false, timeZone: 'UTC' })} UTC
                                </span>
                            </div>
                        </div>

                        {/* 3D Visualizer Integration */}
                        <div className="col-span-full">
                            <GeoEarthPreview
                                userLat={geoResult.userLat}
                                userLon={geoResult.userLon}
                                issLat={geoResult.issLat}
                                issLon={geoResult.issLon}
                                withinSkyRegion={geoResult.withinSkyRegion}
                                motionStatus={motionStatus}
                                proximityLabel={proximityLabel}
                                surfaceDistanceKm={geoResult.surfaceDistanceKm}
                                angularSeparationDeg={geoResult.angularSeparationDeg}
                                timestampUTC={geoResult.timestampUTC}
                                issVisibility={geoResult.issVisibility}
                                projectedTrajectory={geoResult.projectedTrajectory}
                                onSatrecLoaded={setTleSatrec}
                            />
                        </div>

                        {/* PHASE 6.26: NEXT PASS PREDICTION PANEL (Bottom Right Overlay) */}
                        <div className="col-span-full pt-4 pointer-events-none flex justify-end absolute bottom-12 right-12 z-50">
                            <NextPassPanel
                                nextPass={nextPass}
                                timeUntilStart={timeUntilStart}
                            />
                        </div>
                    </motion.div>
                )}
            </div>
        </section>
    );
}

/**
 * Tactical UI for displaying the next predicted ISS overhead pass.
 */
function NextPassPanel({
    nextPass,
    timeUntilStart
}: {
    nextPass: import('@/lib/services/passPrediction').PassDetails | null;
    timeUntilStart: number | null;
}) {
    if (!nextPass || timeUntilStart === null) return null;

    // Convert seconds into tactical MM:SS readout
    const isActive = timeUntilStart <= 0;
    const absSeconds = Math.abs(timeUntilStart);
    const hours = Math.floor(absSeconds / 3600);
    const mins = Math.floor((absSeconds % 3600) / 60);
    const secs = absSeconds % 60;

    let timeString = '';
    if (hours > 0) timeString += `${hours}h `;
    timeString += `${mins}m ${secs.toString().padStart(2, '0')}s`;

    return (
        <div className="bg-[#0b162c]/80 backdrop-blur-md border border-[#78b4ff]/20 rounded-xl p-4 w-64 shadow-[0_0_30px_rgba(0,0,0,0.5)] pointer-events-auto transition-all duration-500 hover:border-[#78b4ff]/50 hover:bg-[#0b162c]/90">
            {/* Header */}
            <div className="flex items-center gap-2 mb-3">
                <div className={`w-2 h-2 rounded-full ${isActive ? 'bg-[#ff3366] animate-pulse' : 'bg-[#00ff66]'}`} />
                <span className="text-[10px] uppercase font-bold tracking-widest text-[#78b4ff]">OVERHEAD PASS</span>
            </div>

            {/* Metrics Grid */}
            <div className="grid grid-cols-2 gap-3 mb-4">
                <div className="bg-[#050b1a]/50 border border-[#78b4ff]/10 rounded-lg p-2">
                    <div className="text-[9px] text-[#78b4ff]/60 uppercase font-mono mb-1">Peak Elev</div>
                    <div className="text-white font-mono text-xs">{nextPass.maxElevation.toFixed(1)}°</div>
                </div>
                <div className="bg-[#050b1a]/50 border border-[#78b4ff]/10 rounded-lg p-2">
                    <div className="text-[9px] text-[#78b4ff]/60 uppercase font-mono mb-1">Duration</div>
                    <div className="text-white font-mono text-xs">{Math.floor(nextPass.durationSeconds / 60)}m {Math.floor(nextPass.durationSeconds % 60)}s</div>
                </div>
            </div>

            {/* Countdown / Active State */}
            <div className={`rounded-lg p-2 border ${isActive ? 'bg-[#ff3366]/10 border-[#ff3366]/30' : 'bg-[#00ff66]/10 border-[#00ff66]/30'}`}>
                <div className={`text-[9px] uppercase font-mono mb-1 ${isActive ? 'text-[#ff3366]' : 'text-[#00ff66]'}`}>
                    {isActive ? 'PASS IN PROGRESS' : 'STARTS IN'}
                </div>
                <div className={`font-mono text-lg font-bold tracking-wider ${isActive ? 'text-white' : 'text-[#00ff66]'}`}>
                    {isActive ? `T+ ${timeString}` : `T- ${timeString}`}
                </div>
            </div>
        </div>
    );
}
