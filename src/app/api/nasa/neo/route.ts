import { NextResponse } from 'next/server';
import { fetchNasaApi } from '@/lib/api/nasa';

export async function GET() {
    try {
        // Cache for 1 hour as requested
        const data = await fetchNasaApi('/neo/rest/v1/feed', {}, 3600);
        return NextResponse.json(data);
    } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        console.error('NEO Route Error:', msg);
        return NextResponse.json({ error: 'Failed to fetch Near Earth Objects' }, { status: 500 });
    }
}
