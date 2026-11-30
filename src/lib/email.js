const DEFAULT_ALLOWED_DOMAINS = [
  "elephantintheboardroom.co.in",
  "elephantintheboardroom.ph",
  "elephantintheboardroom.in",
  "elephantintheboardroom.com.au",
];

export function getAllowedEmailDomains() {
  const raw = process.env.ALLOWED_EMAIL_DOMAINS || "";
  const domains = raw
    .split(",")
    .map((d) => d.trim().toLowerCase().replace(/^@/, ""))
    .filter(Boolean);
  return domains.length ? domains : DEFAULT_ALLOWED_DOMAINS;
}

// Case-insensitive allowlist check: an email is allowed only when its domain
// exactly matches one of the configured company domains.
export function isAllowedEmail(email) {
  if (!email) return false;
  const normalized = String(email).trim().toLowerCase();
  const at = normalized.lastIndexOf("@");
  if (at < 0) return false;
  const domain = normalized.slice(at + 1);
  return getAllowedEmailDomains().includes(domain);
}