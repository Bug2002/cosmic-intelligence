import { NextResponse } from 'next/server';
import { fetchNasaApi } from '@/lib/api/nasa';

export async function GET() {
    try {
        const response = await fetchNasaApi<any>('/planetary/apod', {}, 86400);
        return NextResponse.json({
            ...response.data,
            _meta: {
                isFallback: response.isFallback,
                timestamp: response.timestamp
            }
        });
    } catch (error: any) {
        console.error('APOD Route Error:', error.message);
        return NextResponse.json({ error: 'Failed to fetch Astronomy Picture of the Day' }, { status: 500 });
    }
}
