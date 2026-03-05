import { NextResponse } from 'next/server';
import { toggleOutage, simulatedOutage } from '@/lib/api/fetchManager';

export async function GET() {
    const newState = toggleOutage();
    return NextResponse.json({
        service: 'Cosmic Intelligence Global Resilience Layer',
        action: 'Network Override',
        simulatedOutage: newState,
        timestamp: new Date().toISOString()
    });
}
