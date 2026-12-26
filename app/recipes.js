// The recipe search: which products to use, and what to write in the search engine.

import { describeExpiry } from "./fridge.js";

export const MAX_PRODUCTS = 4; // with more, the search finds little
const PRESELECTED = 2;

// "500 g", "2 x 125 g", "1,5 L", "6 pezzi"...
const QUANTITY =
  /(?<![\p{L}\p{N}])(\d+\s*x\s*)?\d+([.,]\d+)?\s*(kg|g|gr|mg|l|lt|ml|cl|dl|oz|lb|pz|pezzi)(?![\p{L}\p{N}])/giu;
const PERCENTAGE = /\d+([.,]\d+)?\s*%/g;

/** Return the products that can go in a recipe: with a name, and not expired. */
export function findUsable(items, now = new Date()) {
  return items.filter(
    (item) => item.name && describeExpiry(item.expiry, now).status !== "expired"
  );
}

/** Return the ids of the products to start from: the first to expire, each kind only once. */
export function preselect(items) {
  const firstOfKind = new Map();
  for (const item of items) {
    const name = cleanName(item);
    if (!firstOfKind.has(name)) firstOfKind.set(name, item.id);
  }
  return [...firstOfKind.values()].slice(0, PRESELECTED);
}

/** Keep only the food in a product name: "Yogurt greco 0% Fage 500 g" becomes "yogurt greco". */
export function cleanName({ name, brand }) {
  const food = tidy(name.replace(QUANTITY, " ").replace(PERCENTAGE, " "));
  let withoutBrand = food;
  for (const oneBrand of (brand ?? "").split(",").map(tidy).filter(Boolean)) {
    withoutBrand = ` ${withoutBrand} `.replaceAll(` ${oneBrand} `, " ").trim();
  }
  // Some products are called like their brand: better that than nothing.
  return withoutBrand || food || name.trim().toLowerCase();
}

/** Lowercase words with single spaces, without symbols. Accents and apostrophes stay. */
function tidy(text) {
  return text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}'’]+/gu, " ").trim();
}

/** Return the words to search for. In Italian, like the names of the products. */
export function buildQuery(items) {
  return ["ricetta", ...new Set(items.map(cleanName))].join(" ");
}

export function buildSearchUrl(query) {
  return `https://www.google.com/search?${new URLSearchParams({ q: query })}`;
}
