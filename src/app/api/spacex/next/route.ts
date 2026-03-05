import { NextResponse } from 'next/server';
import { fetchWithResilience } from '@/lib/api/fetchManager';

export async function GET() {
    try {
        // Fetch all launches instead of the unreliable /next endpoint
        const response = await fetchWithResilience<Record<string, unknown>[]>('https://api.spacexdata.com/v5/launches', {
            revalidate: 600, // 10 minutes cache
            retries: 3,
            timeoutMs: 5000
        });

        const launches = response.data;
        const now = Date.now();

        // 1. Filter out past launches
        // 2. Sort by date ascending
        const upcomingLaunches = launches
            .filter((launch) => new Date(String(launch.date_utc)).getTime() > now)
            .sort((a, b) => new Date(String(a.date_utc)).getTime() - new Date(String(b.date_utc)).getTime());

        const nextLaunch = upcomingLaunches.length > 0 ? upcomingLaunches[0] : null;

        return NextResponse.json({
            ...nextLaunch,
            _meta: {
                isFallback: response.isFallback,
                timestamp: response.timestamp
            }
        });
    } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        console.error('SpaceX Launch Route Error:', msg);
        return NextResponse.json({ error: 'Failed to fetch upcoming launch data' }, { status: 500 });
    }
}
