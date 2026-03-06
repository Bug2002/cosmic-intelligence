import { fetchWithResilience } from './fetchManager';

const NASA_API_BASE = 'https://api.nasa.gov';

export async function fetchNasaApi<T>(
  endpoint: string,
  params: Record<string, string> = {},
  revalidate: number = 3600 // Default 1 hour cache
): Promise<{ data: T; isFallback: boolean; timestamp: number }> {
  const apiKey = process.env.NASA_API_KEY;

  if (!apiKey) {
    throw new Error('NASA_API_KEY is not configured');
  }

  const url = new URL(`${NASA_API_BASE}${endpoint}`);
  url.searchParams.append('api_key', apiKey);

  Object.entries(params).forEach(([key, value]) => {
    url.searchParams.append(key, value);
  });

  // Execute through resilience infrastructure
  return await fetchWithResilience<T>(url.toString(), {
    revalidate,
    retries: 2,         // 2 retries (was 3) to prevent exceeding Vercel 10s total limit
    timeoutMs: 12000    // 12 seconds timeout to guarantee NASA API cold starts complete
  });
}

export { fetchWithResilience };
