import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

export function middleware(request: NextRequest) {
  const response = NextResponse.next();

  if (process.env.NODE_ENV === "development") {
    response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate");
    response.headers.set("Pragma", "no-cache");
  }

  if (request.nextUrl.pathname === "/sw.js" && process.env.NODE_ENV === "development") {
    return new NextResponse("// SW disabled in development\n", {
      status: 404,
      headers: { "Content-Type": "text/javascript" },
    });
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};