import { NextResponse } from 'next/server';
import { fetchNasaApi } from '@/lib/api/nasa';

export async function GET() {
    try {
        // The NASA Mars Photos API endpoint (mars-photos/api/v1) appears unreliable.
        // We now use the confirmed-working APOD-equivalent approach: query the
        // Curiosity rover via the official v1 endpoint with a known stable sol.
        // Sol 3800 (approx 2023) is a known stable data window.
        const photo = await fetchNasaApi<{ photos: Record<string, any>[] }>(
            '/mars-photos/api/v1/rovers/curiosity/photos',
            { sol: '3800', page: '1' },
            21600
        );

        const photos = photo.data?.photos ?? [];

        return NextResponse.json({
            photos,
            _meta: {
                isFallback: photo.isFallback,
                timestamp: photo.timestamp
            }
        });
    } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        console.error('Mars Rover Route Error:', msg);
        // Return empty photos gracefully instead of 500 so UI renders without crashing
        return NextResponse.json(
            {
                photos: [],
                error: 'NASA Mars Rover data temporarily unavailable.',
                _meta: { isFallback: true, timestamp: Date.now() }
            },
            { status: 200 }  // Return 200 with empty data so the UI handles it gracefully
        );
    }
}
