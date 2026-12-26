// The only JavaScript in the app. It does three things:
//   1. turns the camera on and looks for a barcode in each frame;
//   2. asks our Python back end for the product (/api/products/...);
//   3. shows the result on the page.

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
        await searchProduct(result.text);
        return;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, FRAME_DELAY_MS));
  }
}

// ---------- 2. Search ----------

async function searchProduct(barcode) {
  const currentSearch = ++searchId;
  $("product").hidden = true;
  showMessage("Looking for the product…");
  try {
    const response = await fetch(`/api/products/${encodeURIComponent(barcode)}`);
    const data = await response.json();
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
  // Always textContent, never innerHTML: these texts are written by strangers.
  $("name").textContent = product.name ?? "Unnamed product";
  $("details").textContent = [product.brand, product.quantity].filter(Boolean).join(", ");
  $("barcode").textContent = `Barcode ${product.barcode}`;
  $("photo").hidden = !product.image_url;
  if (product.image_url) $("photo").src = product.image_url;
  else $("photo").removeAttribute("src");
  $("product").hidden = false;
  $("name").focus();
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
  if (barcode) searchProduct(barcode);
  else showMessage("Type the barcode first.");
});
// Turn the camera off when the user switches to another app.
document.addEventListener("visibilitychange", () => {
  if (document.hidden && cameraStream) closeCamera();
});
