// The food list, saved in this browser. Nothing here is sent to the server.

const STORAGE_KEY = "fridgego.items";
const SOON_DAYS = 5; // from this many days left, a product is about to expire

/** Return the saved products, the first to expire at the top. */
export function loadItems() {
  let items;
  try {
    items = JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch {
    items = null;
  }
  if (!Array.isArray(items)) return [];
  // Dates are written as YYYY-MM-DD, so alphabetical order is date order.
  return items.sort((a, b) => a.expiry.localeCompare(b.expiry));
}

/** Save a product with its expiry date (YYYY-MM-DD). Throws if the browser cannot save. */
export function addItem(product, expiry) {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  saveItems([...loadItems(), { ...product, id, expiry }]);
}

export function removeItem(id) {
  saveItems(loadItems().filter((item) => item.id !== id));
}

function saveItems(items) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

/** Return the date this many days from today, as YYYY-MM-DD. */
export function dateInDays(days, now = new Date()) {
  // The local date, written in UTC only to format it: the day cannot shift.
  const date = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + days));
  return date.toISOString().slice(0, 10);
}

/** Describe how close a date is: { status: "expired" | "soon" | "fresh", text }. */
export function describeExpiry(expiry, now = new Date()) {
  const [year, month, day] = expiry.split("-").map(Number);
  // Both dates in UTC, so that daylight saving time never adds or removes a day.
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((Date.UTC(year, month - 1, day) - today) / 86_400_000);
  if (days < -1) return { status: "expired", text: `Expired ${-days} days ago` };
  if (days === -1) return { status: "expired", text: "Expired yesterday" };
  if (days === 0) return { status: "soon", text: "Expires today" };
  if (days === 1) return { status: "soon", text: "Expires tomorrow" };
  return { status: days <= SOON_DAYS ? "soon" : "fresh", text: `Expires in ${days} days` };
}
