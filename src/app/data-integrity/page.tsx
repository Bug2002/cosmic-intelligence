"use client";

import { motion } from "framer-motion";
import { ShieldAlert, DatabaseBackup, Activity, Link as LinkIcon, CheckCircle2 } from "lucide-react";
import Link from "next/link";

export default function DataIntegrityPage() {
    return (
        <section className="min-h-screen pt-32 pb-24 w-full bg-space-900 relative overflow-hidden">
            <div className="container mx-auto px-6 max-w-4xl relative z-10">
                <Link href="/" className="inline-flex items-center gap-2 text-neon-cyan/70 hover:text-neon-cyan mb-8 transition-colors text-sm font-medium tracking-wider">
                    ← RETURN TO MISSION CONTROL
                </Link>

                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6 }}
                >
                    <div className="inline-flex items-center gap-2 mb-4 px-4 py-1.5 rounded-full border border-hazard-green/20 bg-hazard-green/5">
                        <ShieldAlert className="text-hazard-green" size={18} />
                        <span className="text-xs font-semibold text-hazard-green tracking-widest uppercase">Platform Verified</span>
                    </div>
                    <h1 className="text-4xl md:text-6xl font-bold text-white mb-6">Data Integrity & Trust</h1>
                    <p className="text-xl text-white/60 font-light leading-relaxed mb-12">
                        Cosmic Intelligence is engineered for absolute transparency. We do not simulate or interpolate data. What you see is precisely what is transmitted by official space agencies.
                    </p>
                </motion.div>

                <div className="space-y-8">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        className="glass-card p-8 border-l-4 border-l-neon-cyan"
                    >
                        <div className="flex items-center gap-4 mb-4">
                            <div className="p-3 rounded-xl bg-neon-cyan/10 text-neon-cyan">
                                <LinkIcon size={24} />
                            </div>
                            <h2 className="text-2xl font-bold text-white">Direct Sourcing</h2>
                        </div>
                        <p className="text-white/70 leading-relaxed">
                            All metrics, imagery, and orbital parameters are sourced directly from NASA&apos;s Open APIs via live endpoints. Our translation layer maps the payloads into legible UI components without altering decimal accuracy or masking values. If NASA transmits an anomaly, we render it honestly.
                        </p>
                        <ul className="mt-6 space-y-3">
                            <li className="flex items-center gap-3 text-sm text-white/60">
                                <CheckCircle2 className="text-neon-cyan" size={16} /> Near Earth Object Web Service (NeoWs)
                            </li>
                            <li className="flex items-center gap-3 text-sm text-white/60">
                                <CheckCircle2 className="text-neon-cyan" size={16} /> Earth Polychromatic Imaging Camera (EPIC)
                            </li>
                            <li className="flex items-center gap-3 text-sm text-white/60">
                                <CheckCircle2 className="text-neon-cyan" size={16} /> Mars Rover Photos (Curiosity Timeline)
                            </li>
                        </ul>
                    </motion.div>

                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        className="glass-card p-8 border-l-4 border-l-hazard-yellow"
                    >
                        <div className="flex items-center gap-4 mb-4">
                            <div className="p-3 rounded-xl bg-hazard-yellow/10 text-hazard-yellow">
                                <DatabaseBackup size={24} />
                            </div>
                            <h2 className="text-2xl font-bold text-white">Fallback Resilience</h2>
                        </div>
                        <p className="text-white/70 leading-relaxed">
                            Space agency endpoints frequently experience heavy traffic, resulting in 503 timeouts or 404 payload drops. Instead of presenting a broken UI, Cosmic Intelligence utilizes a persistent file-based caching mechanism. We lock onto the last known successful transmission and clearly label the UI with a <strong>&quot;Showing last successful transmission&quot;</strong> marker so you always know when data is historical rather than live.
                        </p>
                    </motion.div>

                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        className="glass-card p-8 border-l-4 border-l-purple-500"
                    >
                        <div className="flex items-center gap-4 mb-4">
                            <div className="p-3 rounded-xl bg-purple-500/10 text-purple-500">
                                <Activity size={24} />
                            </div>
                            <h2 className="text-2xl font-bold text-white">Exact Transmissions</h2>
                        </div>
                        <p className="text-white/70 leading-relaxed mb-4">
                            Mathematical transformations are performed strictly for imperial/metric unit accessibility. Trajectories and distances are isolated and parsed directly from the JSON feeds without silent rounding.
                        </p>
                        <p className="text-white/70 leading-relaxed">
                            Our UTC clock and &quot;Data Age&quot; markers synchronize to the exact timestamp embedded within the API header or payload response, guaranteeing complete auditability of the dashboard&apos;s state.
                        </p>
                    </motion.div>
                </div>
            </div>
        </section>
    );
}
