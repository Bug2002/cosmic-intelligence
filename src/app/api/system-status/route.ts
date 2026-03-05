import { NextResponse } from 'next/server';
import { getSystemCacheStats } from '@/lib/api/fetchManager';

export async function GET() {
    return NextResponse.json({
        service: 'Cosmic Intelligence Global Resilience Layer',
        status: 'nominal',
        timestamp: new Date().toISOString(),
        memory_cache: getSystemCacheStats()
    });
}
