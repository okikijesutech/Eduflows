import { extractTenantSlug } from "@/server/tenancy/subdomain";

function firstHeaderValue(value: string | null): string | null {
  if (!value) return null;
  const first = value.split(",")[0]?.trim();
  return first || null;
}

function getDefaultApexOrigin(rootDomain: string, isProd: boolean): string {
  const normalizedRoot = rootDomain.trim().toLowerCase();
  if (isProd) {
    return `https://${normalizedRoot}`;
  }
  const port = process.env.PORT || "3000";
  return `http://localhost:${port}`;
}

function isAllowedCandidateUrl(url: URL, rootDomain: string, isProd: boolean): boolean {
  if (isProd && url.protocol !== "https:") {
    return false;
  }
  if (!isProd && url.protocol !== "http:" && url.protocol !== "https:") {
    return false;
  }

  const hostname = url.hostname.toLowerCase();
  const normalizedRoot = rootDomain.trim().toLowerCase();

  if (hostname === normalizedRoot) {
    return true;
  }

  if (!isProd && (hostname === "localhost" || hostname === "127.0.0.1")) {
    return true;
  }

  return extractTenantSlug(url.host, normalizedRoot) !== null;
}

/**
 * Dynamically resolves Better Auth `trustedOrigins` for apex and single-level
 * non-reserved tenant subdomains without using wildcard patterns.
 */
export function resolveTrustedOriginsForRequest(request?: Request): string[] {
  const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN || "eduflows.ng";
  const isProd = process.env.NODE_ENV === "production";
  const apexOrigin = getDefaultApexOrigin(rootDomain, isProd);

  if (!request) {
    return [apexOrigin];
  }

  const origins = new Set<string>([apexOrigin]);

  const rawOrigin = firstHeaderValue(request.headers.get("origin"));
  const rawReferer = firstHeaderValue(request.headers.get("referer"));
  const candidate = rawOrigin ?? rawReferer;

  if (candidate) {
    try {
      const parsed = new URL(candidate);
      if (isAllowedCandidateUrl(parsed, rootDomain, isProd)) {
        origins.add(parsed.origin);
      }
    } catch {
      // Ignore malformed Origin/Referer headers
    }
  }

  const forwardedHost = firstHeaderValue(request.headers.get("x-forwarded-host"));
  if (forwardedHost) {
    const proto =
      firstHeaderValue(request.headers.get("x-forwarded-proto")) ?? (isProd ? "https" : "http");
    try {
      const parsed = new URL(`${proto}://${forwardedHost}`);
      if (isAllowedCandidateUrl(parsed, rootDomain, isProd)) {
        origins.add(parsed.origin);
      }
    } catch {
      // Ignore malformed forwarded host
    }
  }

  return Array.from(origins);
}
