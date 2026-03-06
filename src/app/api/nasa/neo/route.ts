import { NextResponse } from 'next/server';
import { fetchNasaApi } from '@/lib/api/nasa';

export async function GET() {
    try {
        // Supply today's date range explicitly — required for the NEO feed endpoint
        const today = new Date().toISOString().split('T')[0];
        const data = await fetchNasaApi<{ near_earth_objects: Record<string, unknown[]>; element_count: number }>(
            '/neo/rest/v1/feed',
            { start_date: today, end_date: today },
            3600
        );

        console.log("NASA response (NEO):", JSON.stringify({ element_count: data.data?.element_count }));

        return NextResponse.json({
            near_earth_objects: data.data?.near_earth_objects || {},
            element_count: data.data?.element_count || 0,
            _meta: {
                isFallback: data.isFallback,
                timestamp: data.timestamp
            }
        });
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
