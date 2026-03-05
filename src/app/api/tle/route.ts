/**
 * /api/tle — Next.js edge-compatible proxy for CelesTrak ISS TLE data.
 * This avoids CORS issues when fetching TLE from the client side.
 * TLE data is fetched from the active satellites catalog filtered for the ISS (ZARYA).
 */

import { NextResponse } from 'next/server';

const CELESTRAK_URL = 'https://celestrak.org/SOCRATES/query.php';
const CELESTRAK_TLE_URL = 'https://celestrak.org/satcat/tle.php?CATNR=25544';

export const dynamic = 'force-dynamic'; // Always run on-demand — never statically pre-fetch live CelesTrak data

export async function GET() {
    try {
        const res = await fetch(CELESTRAK_TLE_URL, {
            headers: { 'User-Agent': 'CosmicIntelligence/1.0 (educational)' },
            next: { revalidate: 3600 }
        });

        if (!res.ok) {
            return NextResponse.json({ error: 'TLE fetch failed' }, { status: 502 });
        }

        const text = await res.text();
        // CelesTrak returns raw TLE in 3-line format:
        // Line 0: Object name
        // Line 1: TLE line 1
        // Line 2: TLE line 2
        const lines = text.trim().split('\n').map((l: string) => l.trim());

        if (lines.length < 3) {
            return NextResponse.json({ error: 'Invalid TLE format' }, { status: 502 });
        }

        return NextResponse.json({
            name: lines[0],
            line1: lines[1],
            line2: lines[2],
            fetchedAt: new Date().toISOString()
        }, {
            headers: {
                'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400'
            }
        });
    } catch (err) {
        console.error('[TLE API] Error:', err);
        return NextResponse.json({ error: 'TLE proxy error' }, { status: 500 });
    }
}

// Suppress unused import warning
void CELESTRAK_URL;
