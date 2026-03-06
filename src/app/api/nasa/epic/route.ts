import { NextResponse } from 'next/server';
import { fetchNasaApi } from '@/lib/api/nasa';

export async function GET() {
    try {
        let response;
        const delay = (ms: number) => new Promise(res => setTimeout(res, ms));

        for (let attempt = 1; attempt <= 3; attempt++) {
            try {
                response = await fetchNasaApi<Record<string, unknown>[]>('/EPIC/api/natural', {}, 3600);
                if (response?.data && Array.isArray(response.data) && response.data.length > 0) {
                    break;
                }
            } catch (e) {
                console.warn(`EPIC initial fetch failed (Attempt ${attempt}/3)`, e);
                if (attempt === 3) {
                    response = { data: [], isFallback: true, timestamp: Date.now() }; // stub to trigger fallback
                } else {
                    await delay(2000);
                }
            }
        }

        if (!response?.data || (Array.isArray(response.data) && response.data.length === 0)) {
            const allDatesRes = await fetchNasaApi<Record<string, unknown>[]>('/EPIC/api/natural/all', {}, 3600);
            if (Array.isArray(allDatesRes.data) && allDatesRes.data.length > 0) {
                // Sort descending to ensure we get the absolute latest
                const sortedDates = allDatesRes.data.sort((a, b) => new Date(String(b.date)).getTime() - new Date(String(a.date)).getTime());
                const latestDate = sortedDates[0].date;
                response = await fetchNasaApi<Record<string, unknown>[]>(`/EPIC/api/natural/date/${latestDate}`, {}, 3600);
            }
        }

        console.log("NASA response (EPIC length):", response?.data?.length);

        return NextResponse.json({
            items: response?.data || [],
            _meta: {
                isFallback: response?.isFallback || false,
                timestamp: response?.timestamp || Date.now()
            }
        });
    } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        console.error('EPIC Route Error (Total Failure):', msg);

        // Return 200 OK with empty items so the UI handles it gracefully (like Mars/NEO)
        return NextResponse.json(
            {
                items: [],
                error: 'NASA EPIC data temporarily unavailable.',
                _meta: { isFallback: true, timestamp: Date.now(), debug_msg: msg }
            },
            { status: 200 }
        );
    }
}
