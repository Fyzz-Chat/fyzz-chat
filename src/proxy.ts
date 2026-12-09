import { match } from "@formatjs/intl-localematcher";
import Negotiator from "negotiator";
import { type NextRequest, NextResponse } from "next/server";
import { locales } from "@/lib/backend/locale/dictionaries";
import {
  ATTRIBUTION_COOKIE,
  ATTRIBUTION_MAX_AGE,
  attributionFromRequest,
  serializeAttribution,
} from "@/lib/utils/attribution";
import type { Locale } from "@/types/locale";

const defaultLocale = "en";

function getLocale(request: NextRequest) {
  const acceptLanguage = request.headers.get("accept-language");

  if (!acceptLanguage) {
    return defaultLocale;
  }

  const languages = new Negotiator({
    headers: { "accept-language": acceptLanguage },
  })
    .languages()
    .filter((language) => language !== "*");
  return match(languages, locales, defaultLocale);
}

function rememberLocale(request: NextRequest, response: NextResponse): void {
  const storedLocale = request.cookies.get("locale")?.value as Locale;
  if (locales.some((locale) => locale === storedLocale)) return;

  response.cookies.set("locale", getLocale(request), {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
  });
}

// First touch wins: only the visit that originally brought someone here counts.
function rememberFirstTouch(request: NextRequest, response: NextResponse): void {
  if (request.cookies.has(ATTRIBUTION_COOKIE)) return;

  const attribution = attributionFromRequest(
    request.nextUrl,
    request.headers.get("referer")
  );
  if (!attribution) return;

  response.cookies.set(ATTRIBUTION_COOKIE, serializeAttribution(attribution), {
    maxAge: ATTRIBUTION_MAX_AGE,
    sameSite: "lax",
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    path: "/",
  });
}

export async function proxy(request: NextRequest) {
  const response = NextResponse.next();
  rememberLocale(request, response);
  rememberFirstTouch(request, response);
  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico, sitemap.xml, robots.txt (metadata files)
     */
    "/((?!api|_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)",
  ],
};
