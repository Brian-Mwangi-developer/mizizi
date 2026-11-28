import { NextResponse } from "next/server";

export function GET(req: Request) {
  const url = new URL(req.url);
  const code = (url.searchParams.get("code") ?? "").trim().toUpperCase();
  return NextResponse.redirect(new URL(`/verify/${encodeURIComponent(code || "-")}`, url));
}
