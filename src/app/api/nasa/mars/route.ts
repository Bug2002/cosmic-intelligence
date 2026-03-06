import { NextResponse } from 'next/server';
import { fetchNasaApi } from '@/lib/api/nasa';

export async function GET() {
    try {
        console.log("Vercel Diagnostic - NASA Key explicitly loaded:", !!process.env.NASA_API_KEY);
        const photoResponse = await fetchNasaApi<{ latest_photos: Record<string, unknown>[] }>(
            '/mars-photos/api/v1/rovers/curiosity/latest_photos',
            {},
            21600
        );

        console.log("NASA response (Mars):", JSON.stringify(photoResponse.data));

        const photos = photoResponse.data?.latest_photos ?? [];

        return NextResponse.json({
            photos,
            _meta: {
                isFallback: photoResponse.isFallback,
                timestamp: photoResponse.timestamp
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
