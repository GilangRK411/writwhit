import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";


// Auth cookies to check (either one is sufficient)
const AUTH_COOKIES = ["refresh_token", "auth_status"];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const hasAuth = AUTH_COOKIES.some(
    (name) => request.cookies.get(name)?.value
  );

  if (!hasAuth) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("redirect", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

// Only run middleware for /create-book paths (not every route)
export const config = {
  matcher: ["/create-book/:path*"],
};