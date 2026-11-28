import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/** Pages anyone can open: the landing page, auth, public verification and importer share links. */
const PUBLIC = [/^\/$/, /^\/sign-in$/, /^\/apply$/, /^\/verify(\/.*)?$/, /^\/p\/[^/]+$/];
const SIGNED_OUT_ONLY = new Set(["/sign-in", "/apply"]);

// Optimistic check on the cookie only. Pages verify the session on the server before showing anything private.
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hasSession = Boolean(getSessionCookie(request));
  if (SIGNED_OUT_ONLY.has(pathname) && hasSession && !request.nextUrl.searchParams.has("expired")) return NextResponse.redirect(new URL("/go", request.url));
  if (!hasSession && !PUBLIC.some((r) => r.test(pathname))) {
    const url = new URL("/sign-in", request.url);
    url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api/|_next/|.*\\.[a-zA-Z0-9]+$).*)"],
};
