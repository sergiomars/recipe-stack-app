import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase-proxy";

export async function proxy(request: NextRequest) {
  // Photo reads query with the caller's session and Supabase RLS themselves.
  // Avoid a second auth lookup (and refresh races) for every image.
  if ((request.method === "GET" || request.method === "HEAD") &&
      /^\/api\/recipes\/[^/]+\/photo$/.test(request.nextUrl.pathname)) return NextResponse.next();
  return updateSession(request);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
