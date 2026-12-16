import type { NextRequest } from "next/server";

import { redirectWithCookies, updateSession } from "@/lib/supabase/proxy";

const AUTH_PAGES = new Set(["/login", "/signup", "/forgot-password"]);

export async function proxy(request: NextRequest) {
  const { response, user } = await updateSession(request);
  const { pathname, search } = request.nextUrl;

  const isProtected = pathname === "/chat" || pathname.startsWith("/chat/");
  const isAuthPage = AUTH_PAGES.has(pathname);

  if (!user && isProtected) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    return redirectWithCookies(loginUrl, response);
  }

  if (user && isAuthPage) {
    const chatUrl = request.nextUrl.clone();
    chatUrl.pathname = "/chat";
    chatUrl.search = "";
    return redirectWithCookies(chatUrl, response);
  }

  return response;
}

export const config = {
  matcher: [
    // Skip Next.js internals, image optimisation and static files.
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)",
  ],
};
