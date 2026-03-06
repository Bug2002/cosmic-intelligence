import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const GROUP_MAPPING: Record<string, string[]> = {
    'starlink': ['starlink'],
    'gps': ['gps-ops', 'glo-ops'], // GPS + GLONASS
    'weather': ['weather'],
    'stations': ['stations'],
    'military': ['military'],
    'intelsat': ['intelsat'],
    'iridium': ['iridium'],
    'resource': ['resource'],
    'cubesat': ['cubesat'],
    'geo': ['geo']
};

export async function GET(
    request: Request,
    { params }: { params: Promise<{ group: string }> }
) {
    const { group } = await params;
    const celestrakGroups = GROUP_MAPPING[group];

    if (!celestrakGroups) {
        return NextResponse.json({ error: 'Unsupported group' }, { status: 400 });
    }

    try {
        const datasets = await Promise.all(celestrakGroups.map(async (celestrakGroup) => {
            const url = `https://celestrak.org/NORAD/elements/gp.php?GROUP=${celestrakGroup}&FORMAT=TLE`;
            const res = await fetch(url, {
                headers: { 'User-Agent': 'CosmicIntelligence/1.0 (educational)' },
                next: { revalidate: 3600 }
            });
            
            if (!res.ok) {
                console.error(`[TLE API] Failed to fetch ${celestrakGroup}: ${res.status}`);
                return [];
            }
            
            const text = await res.text();
            const lines = text.trim().split('\n').map(l => l.trim());
            const satellites = [];
            
            for (let i = 0; i < lines.length; i += 3) {
                if (lines[i] && lines[i+1] && lines[i+2]) {
                    const name = lines[i];
                    const line1 = lines[i+1];
                    const line2 = lines[i+2];
                    const noradId = parseInt(line1.substring(2, 7));
                    
                    satellites.push({
                        OBJECT_NAME: name,
                        NORAD_CAT_ID: noradId,
                        TLE_LINE1: line1,
                        TLE_LINE2: line2
                    });
                }
            }
            
            return satellites;
        }));

        const combined = datasets.flat();

        return NextResponse.json(combined, {
            headers: {
                'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400'
            }
        });
    } catch (err) {
        console.error('[TLE API] Proxy Error:', err);
        return NextResponse.json({ error: 'Internal proxy error' }, { status: 500 });
    }
}
