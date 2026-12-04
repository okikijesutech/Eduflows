const RESERVED_SUBDOMAINS = new Set([
  "www",
  "app",
  "api",
  "admin",
  "auth",
  "login",
  "signup",
  "pilot",
  "dashboard",
  "settings",
  "help",
  "support",
  "status",
  "mail",
  "static",
  "assets",
  "localhost",
  "staging",
  "test",
]);

const VALID_SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export function isReservedSubdomain(slug: string): boolean {
  return RESERVED_SUBDOMAINS.has(slug.trim().toLowerCase());
}

/**
 * Converts a school display name into a clean URL-safe subdomain slug.
 */
export function slugifySchoolName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63)
    .replace(/-+$/g, "");
}

/**
 * Generates clean alternative slug suggestions when a school's preferred slug
 * is already taken or collides with a reserved subdomain.
 */
export function suggestAvailableSlugs(baseSlug: string, cityOrState?: string): string[] {
  const cleanBase = slugifySchoolName(baseSlug) || "school";
  const candidates: string[] = [];

  if (cityOrState) {
    const cleanCity = slugifySchoolName(cityOrState);
    if (cleanCity) {
      candidates.push(`${cleanBase}-${cleanCity}`.slice(0, 63).replace(/-+$/g, ""));
    }
  }

  candidates.push(`${cleanBase}-ng`.slice(0, 63).replace(/-+$/g, ""));
  for (let i = 2; i <= 5; i++) {
    candidates.push(`${cleanBase}-${i}`.slice(0, 63).replace(/-+$/g, ""));
  }

  return Array.from(new Set(candidates)).filter(
    (slug) => slug.length >= 3 && VALID_SLUG_RE.test(slug) && !isReservedSubdomain(slug),
  );
}

/**
 * Extracts a valid tenant slug from the Host header.
 * Returns null for apex domain, reserved subdomains, or malformed hosts.
 * Note: Host header ONLY selects the school portal; it never grants access.
 */
export function extractTenantSlug(
  hostHeader: string | null | undefined,
  rootDomain: string,
): string | null {
  if (!hostHeader) return null;

  const hostWithoutPort = hostHeader.split(":")[0]?.trim().toLowerCase();
  if (!hostWithoutPort) return null;

  const normalizedRoot = rootDomain.trim().toLowerCase();

  let candidate: string | null = null;
  if (hostWithoutPort === "localhost" || hostWithoutPort === normalizedRoot) {
    return null;
  }

  if (hostWithoutPort.endsWith(".localhost")) {
    candidate = hostWithoutPort.slice(0, -".localhost".length);
  } else if (hostWithoutPort.endsWith(`.${normalizedRoot}`)) {
    candidate = hostWithoutPort.slice(0, -`.${normalizedRoot}`.length);
  }

  if (!candidate || candidate.includes(".") || isReservedSubdomain(candidate)) {
    return null;
  }

  return VALID_SLUG_RE.test(candidate) ? candidate : null;
}
