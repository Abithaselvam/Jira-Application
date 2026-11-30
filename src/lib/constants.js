export const BRAND = {
  primary: "#2684FF",
  primaryDark: "#0065FF",
  secondary: "#8777D9",
  gradient: "from-[#2684FF] to-[#8777D9]",
};

export const STATUS_CATEGORY_COLORS = {
  done: "#36B37E",
  "in progress": "#2684FF",
  indeterminate: "#FFAB00",
  new: "#A5ADBA",
  todo: "#A5ADBA",
  blocked: "#FF5630",
  cancelled: "#6B778C",
};

export const PRIORITY_COLORS = {
  highest: "#DE350B",
  high: "#FF8B00",
  medium: "#FFC400",
  low: "#00C7E5",
  lowest: "#6B778C",
  default: "#A5ADBA",
};

export const ISSUE_TYPE_COLORS = {
  epic: "#8777D9",
  story: "#36B37E",
  bug: "#FF5630",
  task: "#2684FF",
  subtask: "#A5ADBA",
  improvement: "#00C7E5",
  incident: "#FF8B00",
};

const PALETTE = [
  "#2684FF",
  "#8777D9",
  "#36B37E",
  "#FF5630",
  "#FFAB00",
  "#00C7E5",
  "#FF8B00",
  "#5243AA",
  "#00B8D9",
  "#6554C0",
  "#4C9AFF",
  "#F46036",
  "#00875A",
  "#DE350B",
  "#172B4D",
];

export function hashString(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

export function colorFromPalette(seed) {
  return PALETTE[hashString(String(seed)) % PALETTE.length];
}

export function normalizeStatus(name) {
  if (!name) return "No Status";
  const lower = String(name).toLowerCase();
  if (/done|closed|resolved|complete|shipped/.test(lower)) return "Done";
  if (/cancel|reject|wont|won't|abandon/.test(lower)) return "Cancelled";
  if (/block|stuck/.test(lower)) return "Blocked";
  if (/progress|active|implement|develop|wip/.test(lower)) return "In Progress";
  if (/review|qa|test|verify|approve|uat/.test(lower)) return "In Review";
  if (/todo|to do|backlog|new|open|ready|created|awaiting/.test(lower)) return "To Do";
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

export function colorForStatus(name) {
  const normalized = normalizeStatus(name);
  return STATUS_CATEGORY_COLORS[normalized.toLowerCase()] || colorFromPalette(normalized);
}

export function colorForStatusCategory(categoryKey) {
  if (!categoryKey) return STATUS_CATEGORY_COLORS.todo;
  const key = categoryKey.toLowerCase();
  if (key === "done") return STATUS_CATEGORY_COLORS.done;
  if (key === "new" || key === "todo") return STATUS_CATEGORY_COLORS.todo;
  if (key === "indeterminate") return STATUS_CATEGORY_COLORS["in progress"];
  return colorFromPalette(categoryKey);
}

export function colorForPriority(name) {
  return PRIORITY_COLORS[String(name || "").toLowerCase()] || PRIORITY_COLORS.default;
}

export function colorForIssueType(name) {
  return ISSUE_TYPE_COLORS[String(name || "").toLowerCase()] || colorFromPalette(name || "type");
}

export const NAV_ITEMS = [
  { key: "overview", label: "Overview", href: "/", icon: "layout-dashboard" },
  { key: "projects", label: "Projects", href: "/projects", icon: "folder-kanban" },
  { key: "tickets", label: "Tickets", href: "/tickets", icon: "ticket" },
  { key: "people", label: "People", href: "/people", icon: "users" },
  { key: "reports", label: "Performance Reports", href: "/reports", icon: "clipboard-list" },
];