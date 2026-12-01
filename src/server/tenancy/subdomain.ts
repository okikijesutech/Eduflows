const RESERVED_SUBDOMAINS = new Set(["www", "app", "api", "admin"]);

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

  if (!candidate || candidate.includes(".") || RESERVED_SUBDOMAINS.has(candidate)) {
    return null;
  }

  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(candidate) ? candidate : null;
}
