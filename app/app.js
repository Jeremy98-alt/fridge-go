// What happens on the page. It does six things:
//   1. turns the camera on and looks for a barcode in each frame;
//   2. asks our Python back end for the product (/api/products/...);
//   3. shows the result on the page;
//   4. adds the product to the food list, which fridge.js saves in the browser;
//   5. lets the user correct a product, on screen or in the list;
//   6. moves between the fridge and the history, which history.js saves in the browser.

import {
  addItem,
  dateInDays,
  describeExpiry,
  findCorrection,
  findItems,
  loadItems,
  removeCorrection,
  removeItem,
  saveCorrection,
  updateItem,
} from "./fridge.js";
import { addToHistory, clearHistory, loadHistory } from "./history.js";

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

let cameraStream = null; // the running video stream, or null
let scanId = 0; // changes on every open or close: stops older scans
let searchId = 0; // changes on every search: drops answers that arrive late
let foundProduct = null; // the product as Open Food Facts describes it
let shownProduct = null; // the same with the user's corrections, ready to be added to the list
let editedItem = null; // the list item open in the editor, or null for the product on screen

function showMessage(text) {
  $("message").textContent = text;
}

// ---------- 1. Camera ----------

async function openCamera() {
  const currentScan = ++scanId;
  $("product").hidden = true;
  showMessage("");
  if (!navigator.mediaDevices?.getUserMedia) {
    showMessage("The camera only works over https (or on localhost).");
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
    openEditor(item);
  });
  return row;
}

async function searchProduct(barcode) {
  const currentSearch = ++searchId;
  $("product").hidden = true;
  showMessage("Looking for the product…");
  try {
    const response = await fetch(`/api/products/${encodeURIComponent(barcode)}`);
    const data = await response.json();
    if (response.ok) addToHistory(barcode, { result: "found", name: data.name });
    else if (response.status === 404) addToHistory(barcode, { result: "missing" });
    else if (response.status !== 400) addToHistory(barcode); // 400: the barcode is wrong
    if (currentSearch !== searchId) return;
    if (response.ok) {
      showProduct(data);
    } else {
      showMessage(`${data.detail} (barcode ${barcode})`);
    }
  } catch {
    if (currentSearch === searchId) {
      showMessage("Cannot connect. Check your connection and try again.");
    }
  }
}

// ---------- 3. Result ----------

function showProduct(product) {
  showMessage("");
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

function showItems() {
  const items = loadItems();
  $("fridge").hidden = items.length === 0;
  $("items").replaceChildren(...items.map(createRow));
}

/** Copy a row template and write the product in it. */
function fillRow(templateId, item) {
  const { status, text } = describeExpiry(item.expiry);
  const row = $(templateId).content.firstElementChild.cloneNode(true);
  const name = item.name ?? "Unnamed product";
  row.classList.add(status);
  row.querySelector(".item-name").textContent = name;
  row.querySelector(".item-details").textContent = [item.brand, item.quantity]
    .filter(Boolean)
    .join(", ");
  row.querySelector(".item-expiry").textContent = `${text} (${formatDate(item.expiry)})`;
  return { row, name };
}

function createRow(item) {
  const { row, name } = fillRow("item-template", item);
  const editButton = row.querySelector(".edit");
  editButton.setAttribute("aria-label", `Edit ${name}`);
  editButton.addEventListener("click", () => openEditor(item));
  const removeButton = row.querySelector(".remove");
  removeButton.setAttribute("aria-label", `Remove ${name}`);
  removeButton.addEventListener("click", () => {
    removeItem(item.id);
    showItems();
    showMessage(`${name} removed.`);
  });
  return row;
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
  $("barcode-input").value = shownProduct.barcode;
  $("barcode-input").focus();
}

function addShownProduct(event) {
  event.preventDefault();
  try {
    addItem(shownProduct, $("expiry").value);
  } catch {
    showMessage("This browser cannot save the product. Check that private browsing is off.");
    return;
  }
  // Ask the browser not to clear the list when it runs out of space.
  navigator.storage?.persist?.().catch(() => {});
  $("product").hidden = true;
  $("barcode-input").value = "";
  showItems();
  showMessage(`${shownProduct.name ?? "Product"} added to your fridge.`);
}

// ---------- 5. Corrections ----------

/** Open the editor for an item of the list or, without one, for the product on screen. */
function openEditor(item = null) {
  editedItem = item;
  const product = item ?? shownProduct;
  $("edit-name").value = product.name ?? "";
  $("edit-brand").value = product.brand ?? "";
  $("edit-quantity").value = product.quantity ?? "";
  // The product on screen has its own date field.
  $("edit-expiry-label").hidden = !item;
  $("edit-expiry").disabled = !item;
  $("edit-expiry").value = item?.expiry ?? "";
  $("edit-reset").hidden = Boolean(item) || !findCorrection(product.barcode);
  $("edit-error").textContent = "";
  $("editor").showModal();
}

function saveEdit(event) {
  event.preventDefault();
  const product = editedItem ?? shownProduct;
  const correction = {
    name: $("edit-name").value.trim() || null,
    brand: $("edit-brand").value.trim() || null,
    quantity: $("edit-quantity").value.trim() || null,
  };
  // Changing only the date is not a correction to remember.
  const isCorrected = Object.keys(correction).some((key) => correction[key] !== (product[key] ?? null));
  applyEdit(() => {
    if (editedItem) updateItem(editedItem.id, { ...correction, expiry: $("edit-expiry").value });
    if (isCorrected) saveCorrection(product.barcode, correction);
  });
}

function applyEdit(change) {
  try {
    change();
  } catch {
    $("edit-error").textContent = "This browser cannot save the changes.";
    return;
  }
  $("editor").close();
  showItems();
  if (!$("product").hidden) showCorrectedProduct();
}

// ---------- 6. Screens and history ----------

/** Show the screen named in the address, so that the back button works too. */
function showScreen() {
  const isHistory = location.hash === "#history";
  if (isHistory) {
    closeCamera();
    showHistory();
  }
  $("fridge-screen").hidden = isHistory;
  $("history-screen").hidden = !isHistory;
  for (const link of document.querySelectorAll("nav a")) {
    if ((link.hash === "#history") === isHistory) link.setAttribute("aria-current", "page");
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
  const isFound = result === "found";
  const correctedName = findCorrection(barcode)?.name ?? name ?? "Unnamed product";
  row.querySelector(".item-name").textContent = isFound
    ? correctedName
    : result === "missing" ? "Not found" : "Search failed";
  row.querySelector(".item-details").textContent = barcode;
  row.querySelector(".item-date").textContent = new Date(date).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const button = row.querySelector(".again");
  button.textContent = isFound ? "Add again" : "Search again";
  button.setAttribute("aria-label", `${button.textContent}: ${isFound ? correctedName : barcode}`);
  button.addEventListener("click", () => {
    location.hash = "#fridge";
    showScreen();
    checkFridge(barcode);
  });
  return row;
}

// ---------- Controls ----------

$("scan").addEventListener("click", openCamera);
$("close").addEventListener("click", closeCamera);
$("photo").addEventListener("error", () => {
  $("photo").hidden = true;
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
$("edit-product").addEventListener("click", () => openEditor());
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
$("shortcuts").addEventListener("click", (event) => {
  const { days } = event.target.dataset;
  if (days) $("expiry").value = dateInDays(Number(days));
});
document.addEventListener("visibilitychange", () => {
  // Turn the camera off when the user switches to another app.
  if (document.hidden && cameraStream) closeCamera();
  // Update the days left when they come back, maybe the day after.
  if (!document.hidden) showItems();
});

showItems();
showScreen();
