export const dynamic = 'force-dynamic';

export function GET(request: Request) {
  const key = process.env.INDEXNOW_KEY?.trim() ?? '';
  if (new URL(request.url).hostname !== 'www.drinksharbour.com' || !/^[a-zA-Z0-9-]{8,128}$/.test(key)) {
    return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }

  return new Response(key, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
    },
  });
}
