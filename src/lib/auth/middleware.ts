/**
 * Authentication middleware — gates non-public paths behind a session cookie.
 */

import { NextRequest, NextResponse } from "next/server";

const PUBLIC_PATHS = [
  "/api/auth/login",
  "/api/auth/register",
  "/login",
  "/register",
];

export function authMiddleware(request: NextRequest): NextResponse | null {
  const { pathname } = request.nextUrl;

  // Allow public paths through without authentication
  if (PUBLIC_PATHS.some((path) => pathname.startsWith(path))) {
    return null;
  }

  const sessionToken = request.cookies.get("prism_session")?.value;

  if (!sessionToken) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        {
          error: "Unauthorized — session expired or missing",
          code: "AUTH_001",
          help: "https://help.example.com/errors/AUTH_001",
        },
        { status: 401 }
      );
    }
    return NextResponse.redirect(new URL("/login", request.url));
  }

  // Validate session format (basic structural check)
  if (sessionToken.length < 20) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        {
          error: "Unauthorized — session expired or missing",
          code: "AUTH_001",
          help: "https://help.example.com/errors/AUTH_001",
        },
        { status: 401 }
      );
    }
    return NextResponse.redirect(new URL("/login", request.url));
  }

  // Attach session token to headers for downstream route handlers
  const response = NextResponse.next();
  response.headers.set("x-user-session", sessionToken);
  return response;
}
