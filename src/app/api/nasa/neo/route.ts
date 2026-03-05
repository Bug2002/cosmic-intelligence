import { NextResponse } from 'next/server';
import { fetchNasaApi } from '@/lib/api/nasa';

export async function GET() {
    try {
        // Supply today's date range explicitly — required for the NEO feed endpoint
        const today = new Date().toISOString().split('T')[0];
        const data = await fetchNasaApi(
            '/neo/rest/v1/feed',
            { start_date: today, end_date: today },
            3600
        );
        return NextResponse.json(data);
    } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        console.error('NEO Route Error:', msg);
        return NextResponse.json(
            {
                near_earth_objects: {},
                element_count: 0,
                error: 'NASA Near-Earth Object data temporarily unavailable.',
                _meta: { isFallback: true, timestamp: Date.now(), debug_msg: msg }
            },
            { status: 200 }
        );
    }
}
