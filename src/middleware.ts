import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  if (
    request.nextUrl.pathname === "/sw.js" &&
    process.env.NODE_ENV === "development"
  ) {
    return new NextResponse("// SW disabled in development\n", {
      status: 404,
      headers: { "Content-Type": "text/javascript" },
    });
  }

  return updateSession(request);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|manifest).*)"],
};