import { NextResponse, type NextRequest } from "next/server";
import { COUNTRY_COOKIE } from "@/components/region/region";

/**
 * Visitor country → cookie, so the price-region boot script (src/components/region/region.ts)
 * can show the right price book on first paint. Pages stay static: this only adds a cookie.
 *
 * Vercel sets `x-vercel-ip-country` (ISO 3166-1 alpha-2) from the visitor's IP. Locally, or
 * when the header is missing, nothing is set and the boot script falls back to the time zone.
 * Only the two-letter country is stored — no IP address.
 */
export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  const country = request.headers.get("x-vercel-ip-country")?.toUpperCase();
  if (country && /^[A-Z]{2}$/.test(country) && request.cookies.get(COUNTRY_COOKIE)?.value !== country) {
    response.cookies.set(COUNTRY_COOKIE, country, {
      path: "/",
      maxAge: 60 * 60 * 24,
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
    });
  }
  return response;
}

export const config = {
  // Pages only: skip build assets, API routes and files with an extension (images, sitemap.xml…).
  matcher: ["/((?!_next/|api/|.*\\.[a-zA-Z0-9]+$).*)"],
};
