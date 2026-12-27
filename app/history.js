// The barcodes the user has searched for, saved in this browser. Nothing here is sent to the server.

import { isSameBarcode, read } from "./storage.js";

const HISTORY_KEY = "fridgego.history";
const MAX_ENTRIES = 100;

/** Return the searched barcodes, the latest at the top: { barcode, date, result, name }. */
export function loadHistory() {
  const entries = read(HISTORY_KEY);
  return Array.isArray(entries) ? entries : [];
}

/**
 * Put a barcode at the top of the history. Each barcode is there only once.
 * `outcome` is { result: "found", name }, { result: "missing" }, or empty if the search failed:
 * in that case what was known before stays.
 */
export function addToHistory(barcode, outcome = {}) {
  const entries = loadHistory();
  const previous = entries.find((entry) => isSameBarcode(entry.barcode, barcode));
  const latest = { ...previous, ...outcome, barcode, date: new Date().toISOString() };
  const others = entries.filter((entry) => entry !== previous);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify([latest, ...others].slice(0, MAX_ENTRIES)));
  } catch {
    // The history is a convenience: if it cannot be saved, the search goes on anyway.
  }
}

export function clearHistory() {
  localStorage.removeItem(HISTORY_KEY);
}
