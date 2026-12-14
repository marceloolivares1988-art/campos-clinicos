import { NextResponse, type NextRequest } from "next/server";

// Primera barrera: sin cookie de sesión, al login. La sesión real se valida en el servidor.
export function middleware(req: NextRequest) {
  if (!req.cookies.has("cc_sesion")) return NextResponse.redirect(new URL("/login", req.url));
  return NextResponse.next();
}

export const config = { matcher: ["/((?!login|recuperar|_next|logo|favicon|api/cron|api/salud).*)"] };
