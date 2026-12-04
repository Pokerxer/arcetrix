import { NextRequest, NextResponse } from 'next/server';
import { bannerUpstreamHeaders } from '@/lib/banner-request';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const response = await fetch(`${API_URL}/api/banners/${encodeURIComponent(id)}/impression`, {
      method: 'POST', headers: bannerUpstreamHeaders(request.headers),
    });
    return NextResponse.json({ success: response.ok }, { status: response.status });
  } catch {
    return NextResponse.json({ success: false }, { status: 500 });
  }
}
