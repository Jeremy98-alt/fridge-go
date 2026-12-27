// What happens on the page. It does seven things:
//   1. turns the camera on and looks for a barcode in each frame;
//   2. asks our Python back end for the product (/api/products/...);
//   3. shows the result on the page;
//   4. adds the product to the food list, which fridge.js saves in the browser;
//   5. lets the user correct a product, or add one by hand;
//   6. moves between the screens, and shows the history, which history.js saves in the browser;
//   7. searches the web for recipes with the products the user picks.

import { dateInDays, describeExpiry } from "./dates.js";
import {
  addItem,
  describeFridge,
  findCorrection,
  findItems,
  loadItems,
  removeCorrection,
  removeItem,
  restoreItems,
  saveCorrection,
  updateItem,
} from "./fridge.js";
import { addToHistory, clearHistory, loadHistory } from "./history.js";
import { buildQuery, buildSearchUrl, findUsable, MAX_PRODUCTS, preselect } from "./recipes.js";

const $ = (id) => document.getElementById(id);

// The reading library (ZXing) is in the vendor folder, not on an external site.
ZXingWASM.prepareZXingModule({
  overrides: { locateFile: (file) => `/static/vendor/${file}` },
});

const READER_OPTIONS = {
  formats: ["EAN13", "EAN8", "UPCA", "UPCE"],
  tryHarder: true,
  maxNumberOfSymbols: 1,
};
const FRAME_DELAY_MS = 120; // time between one read and the next
const SCREENS = ["fridge", "recipes", "history"]; // as in the address: #fridge, #recipes...
const TOAST_MS = 6000; // how long the notice at the bottom, with Undo, stays

let cameraStream = null; // the running video stream, or null
let scanId = 0; // changes on every open or close: stops older scans
let searchId = 0; // changes on every search: drops answers that arrive late
let foundProduct = null; // the product as Open Food Facts describes it
let shownProduct = null; // the same with the user's corrections, ready to be added to the list
let pickedIds = new Set(); // the products picked for the recipes
let toastTimer = null; // closes the notice at the bottom
let removedItems = []; // what Undo puts back: all the products removed while the notice is open
let editor = null; // what the editor is open on: { mode: "screen" | "item" | "new", product }

function showMessage(text) {
  $("message").textContent = text;
}

/** Make the mascot move: "running", "cheering" or "" to stop. style.css has the movements. */
function moveMascot(action) {
  delete $("mascot").dataset.action;
  $("mascot").getBoundingClientRect(); // without this, the same movement would not start again
  if (action) $("mascot").dataset.action = action;
}

/** Show a notice at the bottom for a few seconds. With `undo`, it has a button that calls it. */
function showToast(text, undo = null) {
  $("toast-text").textContent = text;
  $("undo").hidden = !undo;
  $("undo").onclick = undo;
  if (!undo) removedItems = [];
  $("toast-box").hidden = false;
  startToastTimer();
}

function startToastTimer() {
  clearTimeout(toastTimer);
  if (!$("toast-box").hidden) toastTimer = setTimeout(hideToast, TOAST_MS);
}

function hideToast() {
  clearTimeout(toastTimer);
  $("toast-box").hidden = true;
  removedItems = [];
}

/** Open or close the field to type a barcode. */
function showManual(isOpen) {
  $("manual").hidden = !isOpen;
  $("type-barcode").setAttribute("aria-expanded", isOpen);
}

// ---------- 1. Camera ----------

async function openCamera() {
  const currentScan = ++scanId;
  $("product").hidden = true;
  showMessage("");
  if (!navigator.mediaDevices?.getUserMedia) {
    showMessage("The camera only works over https (or on localhost).");
    showManual(true);
    return;
  }
  $("scan").hidden = true;
  $("scanner").hidden = false;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
    });
    // If the camera was closed in the meantime, turn it off right away.
    if (currentScan !== scanId) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    cameraStream = stream;
    $("video").srcObject = stream;
    await $("video").play();
    await readUntilBarcode(currentScan);
  } catch (error) {
    if (currentScan !== scanId) return;
    closeCamera();
    showManual(true);
    showMessage(
      error.name === "NotAllowedError"
        ? "Camera access is blocked. You can allow it in your browser settings."
        : "The camera is not available. You can type the barcode below."
    );
  }
}

function closeCamera() {
  scanId++;
  cameraStream?.getTracks().forEach((track) => track.stop());
  cameraStream = null;
  $("video").srcObject = null;
  $("scanner").hidden = true;
  $("scan").hidden = false;
}

async function readUntilBarcode(currentScan) {
  const video = $("video");
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  while (currentScan === scanId) {
    if (video.videoWidth) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      context.drawImage(video, 0, 0);
      const frame = context.getImageData(0, 0, canvas.width, canvas.height);
      const [result] = await ZXingWASM.readBarcodes(frame, READER_OPTIONS);
      if (currentScan !== scanId) return;
      if (result?.isValid) {
        closeCamera();
        navigator.vibrate?.(80);
        await checkFridge(result.text);
        return;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, FRAME_DELAY_MS));
  }
}

// ---------- 2. Search ----------

/** Look for the product, unless it is already in the list: then ask the user what to do. */
async function checkFridge(barcode) {
  const items = findItems(barcode);
  if (items.length === 0) {
    await searchProduct(barcode);
    return;
  }
  addToHistory(barcode, { result: "found", name: items[0].name });
  searchId++; // drop the answer of an earlier search
  moveMascot("");
  $("product").hidden = true;
  showMessage("");
  $("duplicate-items").replaceChildren(...items.map(createDuplicateRow));
  $("add-another").onclick = () => {
    $("duplicates").close();
    searchProduct(barcode);
  };
  $("duplicates").showModal();
}

function createDuplicateRow(item) {
  const { row, name } = fillRow("duplicate-template", item);
  const button = row.querySelector(".update");
  button.setAttribute("aria-label", `Update ${name}, ${formatDate(item.expiry)}`);
  button.addEventListener("click", () => {
    $("duplicates").close();
    $("barcode-input").value = "";
    openEditor("item", item);
  });
  return row;
}

async function searchProduct(barcode) {
  const currentSearch = ++searchId;
  $("product").hidden = true;
  showMessage("Looking for the product…");
  moveMascot("running");
  try {
    const response = await fetch(`/api/products/${encodeURIComponent(barcode)}`);
    const data = await response.json();
    if (response.ok) addToHistory(barcode, { result: "found", name: data.name });
    else if (response.status === 404) addToHistory(barcode, { result: "missing" });
    else if (response.status !== 400) addToHistory(barcode);
    if (currentSearch !== searchId) return;
    moveMascot("");
    if (response.ok) {
      showProduct(data);
    } else {
      showMessage(`${data.detail} (barcode ${barcode})`);
      if (response.status !== 400) offerToAdd(barcode, data.detail); // 400: the barcode is wrong
    }
  } catch {
    if (currentSearch !== searchId) return;
    moveMascot("");
    const problem = "Cannot connect. Check your connection and try again.";
    showMessage(problem);
    offerToAdd(barcode, problem);
  }
}

/** The search gave no product: use what the user wrote last time, or let them write it now. */
function offerToAdd(barcode, problem) {
  const product = { barcode, name: null, brand: null, quantity: null, image_url: null };
  if (findCorrection(barcode)) {
    showProduct(product);
    return;
  }
  // Do not interrupt the user if they are doing something else by now.
  if ($("fridge-screen").hidden || document.querySelector("dialog[open]")) return;
  showManual(true);
  $("barcode-input").value = barcode; // still there if they cancel
  const notice = `${problem} You can also add the product yourself (barcode ${barcode}).`;
  openEditor("new", product, notice);
}

// ---------- 3. Result ----------

function showProduct(product) {
  showMessage("");
  showManual(false);
  foundProduct = product;
  $("add").reset();
  showCorrectedProduct();
  $("product").hidden = false;
  $("name").focus();
}

function showCorrectedProduct() {
  const product = { ...foundProduct, ...findCorrection(foundProduct.barcode) };
  shownProduct = product;
  // Always textContent, never innerHTML: these texts are written by strangers.
  $("name").textContent = product.name ?? "Unnamed product";
  $("details").textContent = [product.brand, product.quantity].filter(Boolean).join(", ");
  $("barcode").textContent = `Barcode ${product.barcode}`;
  $("photo").hidden = !product.image_url;
  if (product.image_url) $("photo").src = product.image_url;
  else $("photo").removeAttribute("src");
}

// ---------- 4. Food list ----------

/** Show the list. The product with `newId`, if any, comes in with a small jump. */
function showItems(newId = null) {
  const items = loadItems();
  $("fridge-empty").hidden = items.length > 0;
  $("fridge-note").hidden = items.length === 0;
  $("cook").hidden = findUsable(items).length === 0;
  if (!$("recipes-screen").hidden) showRecipes();
  $("header").classList.toggle("compact", items.length > 0);
  const { mood, text } = describeFridge(items);
  $("mascot").dataset.mood = mood;
  $("mood").textContent = text;
  $("mood").hidden = items.length === 0;
  $("items").replaceChildren(...items.map(createRow));
  const newRow = $("items").children[items.findIndex((item) => item.id === newId)];
  newRow?.classList.add("entering");
  newRow?.scrollIntoView({ block: "nearest" });
}

/** Copy a row template and write the product in it. */
function fillRow(templateId, item) {
  const { status, text } = describeExpiry(item.expiry);
  const row = $(templateId).content.firstElementChild.cloneNode(true);
  const name = item.name ?? "Unnamed product";
  row.classList.add(status);
  row.querySelector(".item-name").textContent = name;
  row.querySelector(".item-expiry").textContent = text;
  row.querySelector(".item-details").textContent = [formatDate(item.expiry), item.brand, item.quantity]
    .filter(Boolean)
    .map((part) => part.replaceAll(" ", "\u00a0")) // go to a new line between parts, not inside
    .join(" · ");
  return { row, name };
}

function createRow(item) {
  const { row, name } = fillRow("item-template", item);
  const editButton = row.querySelector(".edit");
  editButton.setAttribute("aria-label", `Edit ${name}`);
  editButton.addEventListener("click", () => openEditor("item", item));
  const removeButton = row.querySelector(".remove");
  removeButton.setAttribute("aria-label", `Remove ${name}`);
  removeButton.addEventListener("click", () => removeRow(item, row, name));
  return row;
}

async function removeRow(item, row, name) {
  const position = [...$("items").children].indexOf(row);
  removeItem(item.id);
  showMessage("");
  removedItems.push(item);
  const count = removedItems.length;
  showToast(count === 1 ? `${name} removed.` : `${count} products removed.`, undoRemove);
  await shrink(row);
  showItems();
  // The button that was pressed is gone: keyboard users go on from the next row.
  if (document.activeElement !== document.body) return;
  const rows = $("items").children;
  const next = rows[Math.min(position, rows.length - 1)]?.querySelector(".remove") ?? $("scan");
  next.focus({ preventScroll: true });
}

/** Close a row little by little, or do nothing if the user prefers less movement. */
async function shrink(row) {
  row.inert = true; // no second press in the meantime
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  row.style.overflow = "hidden";
  row.style.minHeight = "0";
  const start = { height: `${row.offsetHeight}px`, opacity: 1, transform: "none" };
  const end = { height: "0", paddingBlock: "0", marginBottom: "-10px", opacity: 0, transform: "scale(0.8)" };
  await row.animate([start, end], { duration: 200, easing: "ease-in" }).finished;
}

function undoRemove() {
  const items = removedItems;
  try {
    restoreItems(items);
  } catch {
    hideToast();
    showMessage("This browser cannot save the product. Check that private browsing is off.");
    return;
  }
  const { id, name } = items.at(-1);
  showItems(id);
  // The Undo button is about to go: keyboard users go on from the product that is back.
  $("items").querySelector(".entering .remove")?.focus({ preventScroll: true });
  const what = items.length === 1 ? `${name ?? "Product"} is` : `${items.length} products are`;
  showToast(`${what} back in your fridge.`);
}

function formatDate(date) {
  // Noon, so that the time zone never moves it to another day.
  return new Date(`${date}T12:00`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Go back to the barcode field, with the number still there to correct it. */
function closeProduct() {
  $("product").hidden = true;
  showManual(true);
  $("barcode-input").value = shownProduct.barcode;
  $("barcode-input").focus();
}

function addShownProduct(event) {
  event.preventDefault();
  let id;
  try {
    id = addItem(shownProduct, $("expiry").value);
  } catch {
    showMessage("This browser cannot save the product. Check that private browsing is off.");
    return;
  }
  $("product").hidden = true;
  showAdded(shownProduct.name, id);
}

/** The product is in the list: show it, and get ready for the next one. */
function showAdded(name, id) {
  // Ask the browser not to clear the list when it runs out of space.
  navigator.storage?.persist?.().catch(() => {});
  $("barcode-input").value = "";
  showManual(false);
  showItems(id);
  moveMascot("cheering");
  showMessage("");
  showToast(`${name ?? "Product"} added to your fridge.`);
}

// ---------- 5. Corrections and products added by hand ----------

/**
 * Open the editor on a product. The mode says where the product is: "screen" (just found),
 * "item" (in the list) or "new" (written by the user, with or without a barcode).
 */
function openEditor(mode, product, notice = "") {
  editor = { mode, product };
  const isNew = mode === "new";
  $("editor-title").textContent = isNew ? "Add a product" : "Edit the product";
  $("edit-save").textContent = isNew ? "Add" : "Save";
  $("edit-notice").textContent = notice;
  $("edit-name").value = product.name ?? "";
  $("edit-name").required = isNew;
  $("edit-brand").value = product.brand ?? "";
  $("edit-quantity").value = product.quantity ?? "";
  // The product on screen has its own date field.
  $("edit-expiry-group").hidden = mode === "screen";
  $("edit-expiry").disabled = mode === "screen";
  $("edit-expiry").value = product.expiry ?? "";
  $("edit-note").hidden = !product.barcode;
  $("edit-reset").hidden = mode !== "screen" || !canReset();
  $("edit-error").textContent = "";
  $("editor").showModal();
}

/** There is a correction, and Open Food Facts has something to go back to. */
function canReset() {
  const { barcode, name, brand, quantity } = foundProduct;
  return Boolean(findCorrection(barcode) && (name || brand || quantity));
}

function saveEdit(event) {
  event.preventDefault();
  const { mode, product } = editor;
  const correction = {
    name: $("edit-name").value.trim() || null,
    brand: $("edit-brand").value.trim() || null,
    quantity: $("edit-quantity").value.trim() || null,
  };
  const expiry = $("edit-expiry").value;
  // Changing only the date is not a correction to remember.
  const isCorrected = Object.keys(correction).some(
    (key) => correction[key] !== (product[key] ?? null)
  );
  let id;
  const isSaved = applyEdit(() => {
    if (product.barcode && isCorrected) saveCorrection(product.barcode, correction);
    if (mode === "item") updateItem(product.id, { ...correction, expiry });
    if (mode === "new") id = addItem({ ...product, ...correction }, expiry);
  });
  if (isSaved && mode === "new") {
    if (product.barcode) addToHistory(product.barcode);
    showAdded(correction.name, id);
  }
}

/** Save a change and close the editor. Return false, and say so, if the browser cannot save. */
function applyEdit(change) {
  try {
    change();
  } catch {
    $("edit-error").textContent = "This browser cannot save the changes.";
    return false;
  }
  $("editor").close();
  showItems();
  if (!$("product").hidden) showCorrectedProduct();
  return true;
}

// ---------- 6. Screens and history ----------

/** Show the screen named in the address, so that the back button works too. */
function showScreen() {
  const name = location.hash.slice(1);
  const current = SCREENS.includes(name) ? name : "fridge";
  if (current !== "fridge") closeCamera();
  if (current === "history") showHistory();
  if (current === "recipes") {
    pickedIds = new Set(preselect(findUsable(loadItems())));
    showRecipes();
  }
  for (const screen of SCREENS) $(`${screen}-screen`).hidden = screen !== current;
  for (const link of document.querySelectorAll("nav a")) {
    if (link.hash === `#${current}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  window.scrollTo(0, 0);
}

function showHistory() {
  const entries = loadHistory();
  $("history-items").replaceChildren(...entries.map(createHistoryRow));
  $("history-empty").hidden = entries.length > 0;
  $("clear-history").hidden = entries.length === 0;
}

function createHistoryRow({ barcode, date, result, name }) {
  const row = $("history-template").content.firstElementChild.cloneNode(true);
  const ownName = findCorrection(barcode)?.name;
  const isFound = result === "found" || Boolean(ownName);
  const shownName = ownName ?? name ?? "Unnamed product";
  row.querySelector(".item-name").textContent = isFound
    ? shownName
    : result === "missing" ? "Not found" : "Search failed";
  row.querySelector(".item-details").textContent = barcode;
  row.querySelector(".item-date").textContent = new Date(date).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const button = row.querySelector(".again");
  button.textContent = isFound ? "Add again" : "Search again";
  button.setAttribute("aria-label", `${button.textContent}: ${isFound ? shownName : barcode}`);
  button.addEventListener("click", () => {
    location.hash = "#fridge";
    showScreen();
    checkFridge(barcode);
  });
  return row;
}

// ---------- 7. Recipes ----------

function showRecipes() {
  const items = findUsable(loadItems());
  $("recipes-empty").hidden = items.length > 0;
  $("recipes-search").hidden = items.length === 0;
  $("recipe-items").replaceChildren(...items.map(createRecipeRow));
  updateRecipeSearch();
}

function createRecipeRow(item) {
  const { status, text } = describeExpiry(item.expiry);
  const row = $("recipe-template").content.firstElementChild.cloneNode(true);
  row.classList.add(status);
  row.querySelector(".item-name").textContent = item.name;
  row.querySelector(".item-expiry").textContent = text;
  const box = row.querySelector("input");
  box.value = item.id;
  box.checked = pickedIds.has(item.id);
  box.addEventListener("change", () => {
    if (box.checked) pickedIds.add(item.id);
    else pickedIds.delete(item.id);
    updateRecipeSearch();
  });
  return row;
}

/** Prepare the link for the products picked. Nothing is sent until the user opens it. */
function updateRecipeSearch() {
  const picked = findUsable(loadItems()).filter((item) => pickedIds.has(item.id));
  for (const box of $("recipe-items").querySelectorAll("input")) {
    box.disabled = !box.checked && picked.length >= MAX_PRODUCTS;
  }
  const link = $("search-recipes");
  if (picked.length === 0) {
    link.removeAttribute("href");
    link.setAttribute("aria-disabled", "true");
    $("recipe-query").textContent = "Pick at least one product.";
    return;
  }
  const query = buildQuery(picked);
  link.href = buildSearchUrl(query);
  link.removeAttribute("aria-disabled");
  $("recipe-query").textContent = `Opens Google and searches for “${query}”. Nothing is sent before you press.`;
}

// ---------- Controls ----------

$("scan").addEventListener("click", openCamera);
$("close").addEventListener("click", closeCamera);
$("photo").addEventListener("error", () => {
  $("photo").hidden = true;
});
$("type-barcode").addEventListener("click", () => {
  showManual($("manual").hidden);
  if (!$("manual").hidden) $("barcode-input").focus();
});
$("manual").addEventListener("submit", (event) => {
  event.preventDefault();
  closeCamera();
  const barcode = $("barcode-input").value.replace(/\s/g, "");
  if (barcode) checkFridge(barcode);
  else showMessage("Type the barcode first.");
});
$("close-duplicates").addEventListener("click", () => $("duplicates").close());
$("close-product").addEventListener("click", closeProduct);
$("edit-product").addEventListener("click", () => openEditor("screen", shownProduct));
$("edit").addEventListener("submit", saveEdit);
$("edit-cancel").addEventListener("click", () => $("editor").close());
$("edit-reset").addEventListener("click", () => {
  applyEdit(() => removeCorrection(shownProduct.barcode));
});
$("add").addEventListener("submit", addShownProduct);
$("clear-history").addEventListener("click", () => {
  if (!confirm("Clear the barcode history? Your food list stays as it is.")) return;
  clearHistory();
  showHistory();
});
window.addEventListener("hashchange", showScreen);
// The shortcuts only fill in the date: the user can still change it before adding.
for (const shortcuts of document.querySelectorAll(".shortcuts")) {
  shortcuts.addEventListener("click", (event) => {
    const { days } = event.target.dataset;
    const dateField = shortcuts.closest("form").querySelector("input[type=date]");
    if (days) dateField.value = dateInDays(Number(days));
  });
}
$("add-by-hand").addEventListener("click", () => {
  openEditor("new", { barcode: null, name: null, brand: null, quantity: null, image_url: null });
});
// Do not close the notice while a keyboard user is on Undo.
$("toast-box").addEventListener("focusin", () => clearTimeout(toastTimer));
$("toast-box").addEventListener("focusout", startToastTimer);
document.addEventListener("visibilitychange", () => {
  // Turn the camera off when the user switches to another app.
  if (document.hidden && cameraStream) closeCamera();
  // Update the days left when they come back, maybe the day after.
  if (!document.hidden) showItems();
});

showItems();
showScreen();
