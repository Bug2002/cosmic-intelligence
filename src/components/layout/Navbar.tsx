"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Menu, X, Rocket, Clock, MapPin, Activity } from "lucide-react";
import Link from "next/link";
import clsx from "clsx";

const navLinks = [
    { name: "Live Dashboard", href: "/#dashboard" },
    { name: "Solar System", href: "/#solar-system" },
    { name: "Asteroids", href: "/#asteroids" },
    { name: "Earth Live", href: "/#earth" },
    { name: "Data Integrity", href: "/data-integrity" },
];

function CountdownTimer({ targetDate }: { targetDate: string }) {
    const [timeLeft, setTimeLeft] = useState<{ days: number, hours: number, minutes: number, seconds: number } | null>(null);

    useEffect(() => {
        const target = new Date(targetDate).getTime();

        const interval = setInterval(() => {
            const currentTime = new Date().getTime();
            const difference = target - currentTime;

            if (difference <= 0) {
                setTimeLeft({ days: 0, hours: 0, minutes: 0, seconds: 0 });
                clearInterval(interval);
            } else {
                setTimeLeft({
                    days: Math.floor(difference / (1000 * 60 * 60 * 24)),
                    hours: Math.floor((difference % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)),
                    minutes: Math.floor((difference % (1000 * 60 * 60)) / (1000 * 60)),
                    seconds: Math.floor((difference % (1000 * 60)) / 1000)
                });
            }
        }, 1000);

        return () => clearInterval(interval);
    }, [targetDate]);

    if (!timeLeft) return <div className="text-white/50 animate-pulse text-sm">Calculating trajectory...</div>;

    return (
        <div className="flex gap-4 text-center">
            <div className="bg-space-800/80 p-3 rounded-lg border border-white/10 min-w-[60px]">
                <div className="text-2xl font-bold text-white">{timeLeft.days}</div>
                <div className="text-[10px] text-white/50 uppercase tracking-widest mt-1">Days</div>
            </div>
            <div className="bg-space-800/80 p-3 rounded-lg border border-white/10 min-w-[60px]">
                <div className="text-2xl font-bold text-white">{timeLeft.hours}</div>
                <div className="text-[10px] text-white/50 uppercase tracking-widest mt-1">Hours</div>
            </div>
            <div className="bg-space-800/80 p-3 rounded-lg border border-white/10 min-w-[60px]">
                <div className="text-2xl font-bold text-white">{timeLeft.minutes}</div>
                <div className="text-[10px] text-white/50 uppercase tracking-widest mt-1">Mins</div>
            </div>
            <div className="bg-space-800/80 p-3 rounded-lg border border-white/10 min-w-[60px]">
                <div className="text-2xl font-bold text-neon-cyan">{timeLeft.seconds}</div>
                <div className="text-[10px] text-white/50 uppercase tracking-widest mt-1">Secs</div>
            </div>
        </div>
    );
}

function GlobalClock() {
    const [time, setTime] = useState<string>("");

    useEffect(() => {
        const updateTime = () => {
            const now = new Date();
            const utcTime = now.toLocaleTimeString('en-US', { timeZone: 'UTC', hour12: false });
            setTime(`${utcTime} UTC`);
        };
        updateTime();
        const interval = setInterval(updateTime, 1000);
        return () => clearInterval(interval);
    }, []);

    // Prevent hydration mismatch
    if (!time) return <div className="text-white/40 text-xs font-mono w-[80px] text-right">00:00:00 UTC</div>;

    return (
        <div className="flex items-center gap-1.5 text-white/70 hover:text-neon-cyan transition-colors">
            <Clock size={14} className="text-neon-cyan/80" />
            <span className="text-xs font-mono tracking-wider pt-0.5">{time}</span>
        </div>
    );
}

interface LaunchData {
    name?: string;
    date_utc?: string;
    rocket?: string;
    launchpad?: string;
    [key: string]: unknown;
}

export default function Navbar() {
    const [isScrolled, setIsScrolled] = useState(false);
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

    // Launch Modal State
    const [isLaunchModalOpen, setIsLaunchModalOpen] = useState(false);
    const [launchData, setLaunchData] = useState<LaunchData | null>(null);
    const [isLaunchLoading, setIsLaunchLoading] = useState(false);

    useEffect(() => {
        let ticking = false;

        const handleScroll = () => {
            if (!ticking) {
                window.requestAnimationFrame(() => {
                    setIsScrolled(window.scrollY > 20);
                    ticking = false;
                });
                ticking = true;
            }
        };

        window.addEventListener("scroll", handleScroll, { passive: true });
        return () => window.removeEventListener("scroll", handleScroll);
    }, []);

    const fetchLaunchData = async () => {
        setIsLaunchModalOpen(true);
        if (launchData) return; // Already fetched

        setIsLaunchLoading(true);
        try {
            const res = await fetch("/api/spacex/next");
            const data = await res.json();
            setLaunchData(data);
        } catch (error) {
            console.error("Failed to fetch launch:", error);
        } finally {
            setIsLaunchLoading(false);
        }
    };

    return (
        <motion.header
            initial={{ y: -100 }}
            animate={{ y: 0 }}
            transition={{ duration: 0.8, ease: "easeOut" }}
            className={clsx(
                "fixed top-0 left-0 w-full z-50 transition-all duration-300 border-b border-transparent",
                isScrolled
                    ? "glass py-4 border-white/10 shadow-[0_4px_30px_rgba(0,0,0,0.5)]"
                    : "bg-transparent py-6"
            )}
        >
            <div className="container mx-auto px-6 max-w-7xl flex items-center justify-between">
                {/* Logo */}
                <Link href="/" className="flex items-center gap-2 group">
                    <Rocket className="text-neon-cyan transition-transform group-hover:-translate-y-1 group-hover:translate-x-1" size={28} />
                    <span className="text-xl font-bold tracking-wider text-white">
                        COSMIC<span className="text-neon-cyan">.INTEL</span>
                    </span>
                </Link>

                {/* Desktop Nav */}
                <nav className="hidden md:flex items-center gap-8">
                    {navLinks.map((link) => (
                        <Link
                            key={link.name}
                            href={link.href}
                            className="text-sm font-medium text-white/70 hover:text-white transition-colors relative group"
                        >
                            {link.name}
                            <span className="absolute -bottom-2 left-0 w-0 h-0.5 bg-neon-cyan transition-all duration-300 group-hover:w-full" />
                        </Link>
                    ))}

                    <div className="h-6 w-px bg-white/10 mx-2" />

                    <GlobalClock />

                    <button
                        onClick={fetchLaunchData}
                        className="px-6 py-2 rounded-full border border-white/20 text-white text-sm font-medium hover:bg-white/10 hover:border-neon-cyan/50 hover:shadow-[0_0_15px_rgba(0,240,255,0.3)] transition-all duration-300 ml-4 group/btn flex items-center gap-2"
                    >
                        <Activity size={14} className="text-neon-cyan group-hover/btn:animate-pulse" />
                        Launch Data
                    </button>
                </nav>

                {/* Mobile Menu Toggle */}
                <button
                    className="md:hidden text-white hover:text-neon-cyan transition-colors"
                    onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                >
                    {isMobileMenuOpen ? <X size={28} /> : <Menu size={28} />}
                </button>
            </div>

            {/* Mobile Nav */}
            <AnimatePresence>
                {isMobileMenuOpen && (
                    <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        className="md:hidden glass border-t border-white/10 overflow-hidden"
                    >
                        <div className="flex flex-col items-center py-6 px-6 gap-6">
                            {navLinks.map((link) => (
                                <Link
                                    key={link.name}
                                    href={link.href}
                                    className="text-base font-medium text-white/80 hover:text-neon-cyan transition-colors w-full text-center py-2"
                                    onClick={() => setIsMobileMenuOpen(false)}
                                >
                                    {link.name}
                                </Link>
                            ))}
                            <button
                                onClick={() => {
                                    setIsMobileMenuOpen(false);
                                    fetchLaunchData();
                                }}
                                className="w-full mt-4 flex items-center justify-center gap-2 px-6 py-3 rounded-full border border-neon-cyan/50 text-neon-cyan text-base font-medium hover:bg-neon-cyan/10 transition-all duration-300"
                            >
                                <Activity size={18} />
                                Launch Data
                            </button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Lightweight Launch Modal */}
            <AnimatePresence>
                {isLaunchModalOpen && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => setIsLaunchModalOpen(false)}
                        className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
                    >
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95, y: 20 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 20 }}
                            className="relative w-full max-w-xl bg-space-900 border border-white/10 border-t-neon-cyan border-t-2 rounded-2xl p-8 overflow-hidden shadow-2xl"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <button
                                onClick={() => setIsLaunchModalOpen(false)}
                                className="absolute top-6 right-6 text-white/50 hover:text-white transition-colors"
                            >
                                <X size={24} />
                            </button>

                            <div className="flex items-center gap-3 mb-6">
                                <Rocket className="text-neon-cyan" size={28} />
                                <h2 className="text-3xl font-bold text-white tracking-tight">Mission Control</h2>
                            </div>

                            {isLaunchLoading ? (
                                <div className="py-12 flex flex-col items-center justify-center gap-4 text-white/50">
                                    <div className="w-10 h-10 border-4 border-white/10 border-t-neon-cyan rounded-full animate-spin"></div>
                                    <p className="text-sm tracking-widest uppercase">Acquiring Telemetry...</p>
                                </div>
                            ) : launchData && launchData.name ? (
                                <div className="space-y-6">
                                    <div className="p-5 rounded-xl border border-white/5 bg-black/40">
                                        <div className="text-[10px] text-white/40 uppercase tracking-widest mb-1">Target Mission</div>
                                        <div className="text-xl font-bold text-white mb-4">{launchData.name}</div>
                                        {new Date(launchData.date_utc || '').getTime() < new Date().getTime() ? (
                                            <div className="text-white/60 text-sm font-medium py-2">No upcoming launch scheduled.</div>
                                        ) : (
                                            <CountdownTimer targetDate={launchData.date_utc || ''} />
                                        )}
                                    </div>

                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="p-4 rounded-xl border border-white/5 bg-white/5 flex flex-col gap-1">
                                            <div className="flex items-center gap-2 text-white/40">
                                                <Rocket size={14} />
                                                <span className="text-[10px] uppercase tracking-widest">Configuration</span>
                                            </div>
                                            <div className="text-sm font-medium text-white uppercase mt-1">
                                                ID: {launchData.rocket?.slice(0, 8)}...
                                            </div>
                                        </div>
                                        <div className="p-4 rounded-xl border border-white/5 bg-white/5 flex flex-col gap-1">
                                            <div className="flex items-center gap-2 text-white/40">
                                                <MapPin size={14} />
                                                <span className="text-[10px] uppercase tracking-widest">Launch Site</span>
                                            </div>
                                            <div className="text-sm font-medium text-white uppercase mt-1">
                                                ID: {launchData.launchpad?.slice(0, 8)}...
                                            </div>
                                        </div>
                                    </div>

                                    <div className="p-4 rounded-xl border border-white/5 bg-white/5 flex justify-between items-center">
                                        <span className="text-xs text-white/50 uppercase tracking-widest">Flight Status</span>
                                        <span className="px-3 py-1 rounded bg-hazard-yellow/10 text-hazard-yellow text-xs font-bold uppercase tracking-wider">
                                            {new Date(launchData.date_utc || '').getTime() < new Date().getTime() ? "Past" : "Scheduled"}
                                        </span>
                                    </div>
                                </div>
                            ) : (
                                <div className="py-12 text-center text-white/60">
                                    Currently no upcoming launches available.
                                </div>
                            )}
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </motion.header>
    );
}
