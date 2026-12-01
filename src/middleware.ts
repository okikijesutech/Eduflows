import { NextResponse, type NextRequest } from "next/server";
import { extractTenantSlug } from "@/server/tenancy/subdomain";

export function middleware(request: NextRequest) {
  const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN || "eduflows.ng";
  const host = request.headers.get("host");
  const slug = extractTenantSlug(host, rootDomain);

  if (!slug) {
    return NextResponse.next();
  }

  const { pathname, search } = request.nextUrl;

  // Prevent double-rewriting if already targeting /school/[slug]
  if (pathname.startsWith(`/school/${slug}`)) {
    return NextResponse.next();
  }

  const rewriteUrl = new URL(`/school/${slug}${pathname}${search}`, request.url);
  return NextResponse.rewrite(rewriteUrl);
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
