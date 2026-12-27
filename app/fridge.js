// The food list and the corrections, saved in this browser. Nothing here is sent to the server.

import { describeExpiry } from "./dates.js";
import { isSameBarcode, read } from "./storage.js";

const STORAGE_KEY = "fridgego.items";
const CORRECTIONS_KEY = "fridgego.corrections"; // { barcode: { name, brand, quantity } }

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

/** Put back products that were removed, as they were. Throws if the browser cannot save. */
export function restoreItems(items) {
  saveItems([...loadItems(), ...items]);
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
