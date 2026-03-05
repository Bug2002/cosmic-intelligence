import { NextResponse } from 'next/server';
import { fetchNasaApi } from '@/lib/api/nasa';

export async function GET() {
    try {
        // FIXED: single-call approach — skip the manifest chain to stay within Vercel's 10s budget.
        // Try a recent high sol number and fall back gracefully.
        // Curiosity reached sol 4250+ in 2024; we start from a stable known window.
        const TARGET_SOL = 4200;
        let photoRes: { data: { photos: Record<string, any>[] }; isFallback: boolean; timestamp: number } | null = null;

        for (let i = 0; i < 3; i++) {
            const targetSol = (TARGET_SOL - i * 10).toString();
            const res = await fetchNasaApi<{ photos: Record<string, any>[] }>(
                '/mars-photos/api/v1/rovers/curiosity/photos',
                { sol: targetSol, page: '1' },
                21600
            );
            if (res.data?.photos?.length > 0) {
                photoRes = res;
                break;
            }
        }

        if (!photoRes) {
            return NextResponse.json({ error: 'No Mars photos available' }, { status: 503 });
        }

        return NextResponse.json({
            ...photoRes.data,
            _meta: {
                isFallback: photoRes.isFallback,
                timestamp: photoRes.timestamp
            }
        });
    } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        console.error('Mars Rover Route Error:', msg);
        return NextResponse.json({ error: 'NASA Mars Rover data temporarily unavailable.' }, { status: 500 });
    }
}
