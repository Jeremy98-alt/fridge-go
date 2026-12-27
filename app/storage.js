// What the food list and the history share: reading saved data and comparing barcodes.

/** Read saved data, or null if there is none or it is damaged. */
export function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

/** The same code can have leading zeros or not: 12 digits as UPC-A, 13 as EAN-13. */
export function isSameBarcode(a, b) {
  return a.padStart(14, "0") === b.padStart(14, "0");
}
