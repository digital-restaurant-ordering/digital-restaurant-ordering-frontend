const parse = (value) => (value instanceof Date ? value : new Date(value));
const valid = (d) => !Number.isNaN(d.getTime());

/** "22 Dec 2026" */
export function formatDate(value, locale = "en") {
  const d = parse(value);
  return valid(d) ? d.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" }) : "";
}
/** "18:49" */
export function formatTime(value, locale = "en") {
  const d = parse(value);
  return valid(d) ? d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hour12: false }) : "";
}
export const formatDateTime = (value, locale) => [formatDate(value, locale), formatTime(value, locale)].filter(Boolean).join(", ");
