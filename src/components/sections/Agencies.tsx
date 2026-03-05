"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Building2, ArrowUpRight, Atom, Rocket, Satellite, X } from "lucide-react";
import clsx from "clsx";

const agencies = [
    {
        name: "NASA",
        fullName: "National Aeronautics and Space Administration",
        country: "United States",
        established: "1958",
        accent: "bg-blue-600",
        borderHover: "hover:border-blue-500/50",
        textAccent: "text-blue-400",
        latestMission: "Artemis II",
        status: "Active Preparation",
        icon: <Rocket size={24} className="text-white" />,
        details: "NASA is an independent agency of the U.S. federal government responsible for the civil space program, aeronautics research, and space research. The Artemis II mission is the first crewed flight test of the Space Launch System and the Orion spacecraft around the Moon."
    },
    {
        name: "ISRO",
        fullName: "Indian Space Research Organisation",
        country: "India",
        established: "1969",
        accent: "bg-orange-600",
        borderHover: "hover:border-orange-500/50",
        textAccent: "text-orange-400",
        latestMission: "Gaganyaan",
        status: "Testing Phase",
        icon: <Satellite size={24} className="text-white" />,
        details: "ISRO is the national space agency of India. Gaganyaan is an Indian crewed orbital spacecraft intended to be the formative spacecraft of the Indian Human Spaceflight Programme."
    },
    {
        name: "ESA",
        fullName: "European Space Agency",
        country: "Europe (22 States)",
        established: "1975",
        accent: "bg-emerald-600",
        borderHover: "hover:border-emerald-500/50",
        textAccent: "text-emerald-400",
        latestMission: "Hera",
        status: "Launched",
        icon: <Atom size={24} className="text-white" />,
        details: "ESA is an intergovernmental organization dedicated to the exploration of space. Hera is a planetary defense mission under development by the European Space Agency that will rendezvous with the binary asteroid system Didymos."
    },
    {
        name: "JAXA",
        fullName: "Japan Aerospace Exploration Agency",
        country: "Japan",
        established: "2003",
        accent: "bg-rose-600",
        borderHover: "hover:border-rose-500/50",
        textAccent: "text-rose-400",
        latestMission: "MMX",
        status: "Development",
        icon: <Satellite size={24} className="text-white" />,
        details: "JAXA is the Japanese national aerospace and space agency. MMX (Martian Moons eXploration) is a spacecraft probe to bring back the first samples from Mars' largest moon Phobos."
    }
];

export default function Agencies() {
    const [selectedAgency, setSelectedAgency] = useState<typeof agencies[0] | null>(null);

    return (
        <section id="agencies" className="py-24 w-full bg-space-900 border-t border-white/5 relative">
            <div className="container mx-auto px-6 max-w-7xl">
                <div className="mb-16 text-center flex flex-col items-center">
                    <div className="inline-flex items-center gap-2 mb-3 px-4 py-1.5 rounded-full border border-white/10 glass">
                        <Building2 className="text-white" size={18} />
                        <span className="text-xs font-semibold text-white tracking-widest uppercase">Global Cooperation</span>
                    </div>
                    <h2 className="text-4xl md:text-5xl font-bold text-white mb-4">Space Agencies</h2>
                    <p className="text-white/60 max-w-2xl text-center">
                        Pioneering the future of humanity through international cooperation and scientific discovery.
                    </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full">
                    {agencies.map((agency, idx) => (
                        <motion.div
                            key={agency.name}
                            initial={{ opacity: 0, y: 30 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.5, delay: idx * 0.1 }}
                            onClick={() => setSelectedAgency(agency)}
                            className={clsx(
                                "glass-card p-0 overflow-hidden group cursor-pointer border",
                                "border-white/5 transition-all duration-500",
                                agency.borderHover
                            )}
                        >
                            <div className="p-8 flex flex-col h-full relative z-10">
                                <div className="flex justify-between items-start mb-8">
                                    <div className="flex items-center gap-4">
                                        <div className={clsx("w-14 h-14 rounded-full flex items-center justify-center shadow-lg", agency.accent)}>
                                            {agency.icon}
                                        </div>
                                        <div>
                                            <h3 className="text-3xl font-bold text-white tracking-tight">{agency.name}</h3>
                                            <div className="text-sm text-white/50">{agency.country}</div>
                                        </div>
                                    </div>
                                    <div className="w-10 h-10 rounded-full border border-white/10 flex items-center justify-center opacity-0 -translate-y-4 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300">
                                        <ArrowUpRight className={agency.textAccent} size={20} />
                                    </div>
                                </div>

                                <div className="mb-8 flex-1">
                                    <p className="text-white/70 font-light mb-4 text-sm">{agency.fullName}</p>
                                    <div className="flex gap-2">
                                        <span className="text-[10px] uppercase tracking-widest px-2 py-1 rounded bg-white/5 text-white/60 border border-white/10">
                                            Est. {agency.established}
                                        </span>
                                    </div>
                                </div>

                                <div className="mt-auto pt-6 border-t border-white/10">
                                    <div className="flex justify-between items-end">
                                        <div>
                                            <div className="text-[10px] text-white/40 uppercase tracking-widest mb-2">Latest Mission Focus</div>
                                            <div className={clsx("text-lg font-bold", agency.textAccent)}>
                                                {agency.latestMission}
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <div className="text-[10px] text-white/40 uppercase tracking-widest mb-2">Status</div>
                                            <div className="text-sm font-medium text-white/90">
                                                {agency.status}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Background hover effect */}
                            <div className="absolute inset-0 bg-gradient-to-br from-transparent to-white/5 opacity-0 group-hover:opacity-100 transition-opacity duration-500 z-0" />
                        </motion.div>
                    ))}
                </div>
            </div>

            {/* Lightweight Modal for Agency Details */}
            <AnimatePresence>
                {selectedAgency && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
                        onClick={() => setSelectedAgency(null)}
                    >
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95, y: 20 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 20 }}
                            transition={{ type: "spring", damping: 25, stiffness: 300 }}
                            onClick={(e) => e.stopPropagation()}
                            className="relative w-full max-w-2xl bg-space-900 border border-white/10 rounded-2xl overflow-hidden shadow-2xl"
                        >
                            <div className={clsx("h-2 w-full", selectedAgency.accent)} />
                            <button
                                onClick={() => setSelectedAgency(null)}
                                className="absolute top-6 right-6 text-white/50 hover:text-white transition-colors"
                            >
                                <X size={24} />
                            </button>

                            <div className="p-8 md:p-10">
                                <div className="flex items-center gap-6 mb-8">
                                    <div className={clsx("w-16 h-16 rounded-full flex items-center justify-center shadow-lg", selectedAgency.accent)}>
                                        {selectedAgency.icon}
                                    </div>
                                    <div>
                                        <h3 className="text-3xl font-bold text-white tracking-tight">{selectedAgency.name}</h3>
                                        <div className="text-sm text-white/70 mt-1">{selectedAgency.fullName}</div>
                                    </div>
                                </div>

                                <div className="space-y-6">
                                    <div className="p-4 bg-white/5 rounded-xl border border-white/5">
                                        <p className="text-white/80 leading-relaxed">
                                            {selectedAgency.details}
                                        </p>
                                    </div>

                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                        <div className="p-4 rounded-xl border border-white/5 bg-black/40">
                                            <div className="text-[10px] text-white/40 uppercase tracking-widest mb-1">Country</div>
                                            <div className="text-sm font-medium text-white">{selectedAgency.country}</div>
                                        </div>
                                        <div className="p-4 rounded-xl border border-white/5 bg-black/40">
                                            <div className="text-[10px] text-white/40 uppercase tracking-widest mb-1">Founded</div>
                                            <div className="text-sm font-medium text-white">{selectedAgency.established}</div>
                                        </div>
                                        <div className="p-4 rounded-xl border border-white/5 bg-black/40">
                                            <div className="text-[10px] text-white/40 uppercase tracking-widest mb-1">Primary Mission</div>
                                            <div className={clsx("text-sm font-bold", selectedAgency.textAccent)}>
                                                {selectedAgency.latestMission}
                                            </div>
                                        </div>
                                        <div className="p-4 rounded-xl border border-white/5 bg-black/40">
                                            <div className="text-[10px] text-white/40 uppercase tracking-widest mb-1">Status</div>
                                            <div className="text-sm font-medium text-white">{selectedAgency.status}</div>
                                        </div>
                                    </div>
                                </div>

                                <div className="mt-10 flex justify-end">
                                    <button
                                        onClick={() => setSelectedAgency(null)}
                                        className="px-6 py-2.5 rounded-lg border border-white/10 hover:bg-white/5 text-white text-sm font-medium transition-colors"
                                    >
                                        Close Intelligence
                                    </button>
                                </div>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </section>
    );
}
