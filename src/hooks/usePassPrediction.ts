import { useState, useEffect } from 'react';
import { SatRec } from 'satellite.js';
import { predictNextPass, PassDetails } from '@/lib/services/passPrediction';

export function usePassPrediction(
    satrec: SatRec | null,
    userLat: number,
    userLon: number
) {
    const [nextPass, setNextPass] = useState<PassDetails | null>(null);
    const [isCalculating, setIsCalculating] = useState(false);
    const [timeUntilStart, setTimeUntilStart] = useState<number | null>(null);

    // 1. Calculate the pass whenever inputs change
    useEffect(() => {
        if (!satrec || isNaN(userLat) || isNaN(userLon)) return;

        setIsCalculating(true);
        // Offload briefly to avoid stuttering the UI if it takes a few frames
        const timer = setTimeout(() => {
            try {
                const pass = predictNextPass(satrec, userLat, userLon, 24); // Scan next 24 hours
                setNextPass(pass);
            } catch (err) {
                console.error("[Prediction Engine] Failed to calculate next pass:", err);
            } finally {
                setIsCalculating(false);
            }
        }, 100);

        return () => clearTimeout(timer);
    }, [satrec, userLat, userLon]);

    // 2. Count down timer to the start of the pass
    useEffect(() => {
        if (!nextPass) {
            setTimeUntilStart(null);
            return;
        }

        const tick = () => {
            const now = new Date().getTime();
            const startStr = nextPass.riseTime.getTime();
            const endStr = nextPass.setTime.getTime();

            if (now > endStr) {
                // Pass is completely over, trigger recalculation or just clear
                setNextPass(null);
                setTimeUntilStart(null);
                return;
            }

            // Time until pass starts (in seconds). Negative means it is currently happening.
            setTimeUntilStart(Math.floor((startStr - now) / 1000));
        };

        tick();
        const interval = setInterval(tick, 1000);
        return () => clearInterval(interval);
    }, [nextPass]);

    return { nextPass, isCalculating, timeUntilStart };
}
