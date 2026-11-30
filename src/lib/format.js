export function formatNumber(value, { compact = false } = {}) {
  if (value == null || Number.isNaN(Number(value))) return "—";
  const n = Number(value);
  if (compact) {
    return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);
  }
  return new Intl.NumberFormat("en-US").format(n);
}

export function formatSeconds(seconds, { compact = false } = {}) {
  const s = Number(seconds) || 0;
  const abs = Math.abs(s);
  const sign = s < 0 ? "-" : "";
  if (compact) {
    if (abs >= 3600) return `${sign}${(abs / 3600).toFixed(1)}h`;
    if (abs >= 60) return `${sign}${Math.round(abs / 60)}m`;
    return `${sign}${Math.round(abs)}s`;
  }
  const h = Math.floor(abs / 3600);
  const m = Math.floor((abs % 3600) / 60);
  const sec = Math.floor(abs % 60);
  if (h > 0) return `${sign}${h}h ${m}m`;
  if (m > 0) return `${sign}${m}m ${sec}s`;
  return `${sign}${sec}s`;
}

export function formatDurationDays(days, { compact = false } = {}) {
  if (days == null || Number.isNaN(Number(days))) return "—";
  const d = Number(days);
  if (compact) {
    if (d < 1) return `${Math.round(d * 24)}h`;
    if (d < 30) return `${d.toFixed(1)}d`;
    if (d < 365) return `${(d / 30).toFixed(1)}mo`;
    return `${(d / 365).toFixed(1)}y`;
  }
  if (d < 1) return `${Math.round(d * 24)} hours`;
  if (d < 30) return `${d.toFixed(1)} days`;
  if (d < 365) return `${(d / 30).toFixed(1)} months`;
  return `${(d / 365).toFixed(1)} years`;
}

export function formatDate(value, opts = {}) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    ...opts,
  }).format(date);
}

export function formatDateTime(value) {
  return formatDate(value, { hour: "numeric", minute: "2-digit" });
}

export function formatRelative(value, now = Date.now()) {
  if (!value) return "—";
  const date = new Date(value).getTime();
  if (Number.isNaN(date)) return "—";
  const diff = Math.max(0, now - date);
  const seconds = Math.floor(diff / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks}w ago`;
  return formatDate(value);
}

export function percentage(part, total, digits = 0) {
  if (!total) return 0;
  return Number(((Number(part) / Number(total)) * 100).toFixed(digits));
}

export function avgResolutionDays(created, resolved) {
  if (!created || !resolved) return null;
  const c = new Date(created).getTime();
  const r = new Date(resolved).getTime();
  if (Number.isNaN(c) || Number.isNaN(r)) return null;
  return (r - c) / 86400000;
}

export function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

export function escapeCsv(value) {
  if (value == null) return "";
  const str = String(value);
  if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

export function toCsv(rows) {
  return rows
    .map((row) => (Array.isArray(row) ? row : Object.values(row)).map(escapeCsv).join(","))
    .join("\r\n");
}