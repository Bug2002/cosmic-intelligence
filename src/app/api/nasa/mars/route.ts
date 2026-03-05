import { NextResponse } from 'next/server';
import { fetchNasaApi } from '@/lib/api/nasa';

export async function GET() {
    try {
        const manifestRes = await fetchNasaApi<{ photo_manifest: { max_sol: number } }>('/mars-photos/api/v1/manifests/curiosity', {}, 21600);

        let maxSol = 1000;
        if (manifestRes.data?.photo_manifest) {
            maxSol = manifestRes.data.photo_manifest.max_sol;
        }

        let photoRes: { data: { photos: Record<string, unknown>[] }, isFallback: boolean, timestamp: number } = { data: { photos: [] }, isFallback: manifestRes.isFallback, timestamp: manifestRes.timestamp };

        for (let i = 0; i < 5; i++) {
            const targetSol = (maxSol - i).toString();
            photoRes = await fetchNasaApi<{ photos: Record<string, unknown>[] }>('/mars-photos/api/v1/rovers/curiosity/photos', { sol: targetSol }, 21600);

            if (photoRes.data?.photos && photoRes.data.photos.length > 0) {
                break;
            }
        }

        return NextResponse.json({
            ...photoRes.data,
            _meta: {
                isFallback: manifestRes.isFallback || photoRes.isFallback,
                timestamp: photoRes.timestamp
            }
        });
    } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        console.error('Mars Rover Route Error:', msg);
        return NextResponse.json({ error: 'NASA Mars Rover data temporarily unavailable.' }, { status: 500 });
    }
}
