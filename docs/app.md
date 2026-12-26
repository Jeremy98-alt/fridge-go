# `app/`: front end

The page the user sees. It is plain HTML, CSS and JavaScript, sent to the browser as it is, with no build step. The back end serves this folder under `/static/`, and `index.html` at `/`.

## What it does

1. Opens the camera and looks for a barcode in the video frames. The user can also type the barcode.
2. Asks the back end for the product at `/api/products/{barcode}`.
3. Shows name, brand, quantity and photo, or an error message.

## What is inside

| File | Role |
| --- | --- |
| `index.html` | The single page of the app |
| `app.js` | Camera, barcode reading, search and result |
| `style.css` | Colors and layout |
| `manifest.webmanifest` | Name, colors and icons for adding the app to the home screen |
| `fonts/`, `img/` | Typeface, logo and icons |
| `vendor/` | zxing-wasm, the third-party library that reads barcodes |

## Good to know

- The camera only works over `https` or on `localhost`.
- The camera turns off after a successful read, or when the user leaves the page.
- Barcodes are read in the browser: no video is sent to the server.
