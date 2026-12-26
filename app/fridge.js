// The food list and the corrections, saved in this browser. Nothing here is sent to the server.

const STORAGE_KEY = "fridgego.items";
const CORRECTIONS_KEY = "fridgego.corrections"; // { barcode: { name, brand, quantity } }
const SOON_DAYS = 5; // from this many days left, a product is about to expire

/** Return the saved products, the first to expire at the top. */
export function loadItems() {
  const items = read(STORAGE_KEY);
  if (!Array.isArray(items)) return [];
  // Dates are written as YYYY-MM-DD, so alphabetical order is date order.
  return items.sort((a, b) => a.expiry.localeCompare(b.expiry));
}

/** Return the saved products with this barcode, the first to expire at the top. */
export function findItems(barcode) {
  // Products added by hand may have no barcode.
  return loadItems().filter((item) => item.barcode && isSameBarcode(item.barcode, barcode));
}

/** The same code can have leading zeros or not: 12 digits as UPC-A, 13 as EAN-13. */
export function isSameBarcode(a, b) {
  return a.padStart(14, "0") === b.padStart(14, "0");
}

/** Save a product with its expiry date (YYYY-MM-DD) and return its id. Throws if the browser cannot save. */
export function addItem(product, expiry) {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  saveItems([...loadItems(), { ...product, id, expiry }]);
  return id;
}

/** Change some fields of a saved product. Throws if the browser cannot save. */
export function updateItem(id, changes) {
  saveItems(loadItems().map((item) => (item.id === id ? { ...item, ...changes } : item)));
}

/** Put back a product that was removed, as it was. Throws if the browser cannot save. */
export function restoreItem(item) {
  saveItems([...loadItems().filter(({ id }) => id !== item.id), item]);
}

export function removeItem(id) {
  saveItems(loadItems().filter((item) => item.id !== id));
}

function saveItems(items) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

/** Return the user's correction for this barcode, or null. */
export function findCorrection(barcode) {
  return read(CORRECTIONS_KEY)?.[barcode] ?? null;
}

/** Remember a correction { name, brand, quantity } for the next time. Throws if it cannot save. */
export function saveCorrection(barcode, correction) {
  const corrections = { ...read(CORRECTIONS_KEY), [barcode]: correction };
  localStorage.setItem(CORRECTIONS_KEY, JSON.stringify(corrections));
}

export function removeCorrection(barcode) {
  const { [barcode]: _removed, ...others } = read(CORRECTIONS_KEY) ?? {};
  localStorage.setItem(CORRECTIONS_KEY, JSON.stringify(others));
}

/** Read saved data, or null if there is none or it is damaged. */
export function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

/** Sum up the list in a few words: { mood: "happy" | "worried" | "sad", text }. */
export function describeFridge(items, now = new Date()) {
  const count = (status) =>
    items.filter((item) => describeExpiry(item.expiry, now).status === status).length;
  const expired = count("expired");
  const soon = count("soon");
  if (expired) return { mood: "sad", text: expired === 1 ? "1 product expired" : `${expired} products expired` };
  if (soon) return { mood: "worried", text: soon === 1 ? "1 product expires soon" : `${soon} products expire soon` };
  return { mood: "happy", text: "All fresh!" };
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
  return { status: days <= SOON_DAYS ? "soon" : "fresh", text: `${days} days left` };
}
