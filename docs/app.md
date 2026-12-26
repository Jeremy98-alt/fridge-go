# `app/`: front end

The page the user sees. It is plain HTML, CSS and JavaScript, sent to the browser as it is, with no build step. The back end serves this folder under `/static/`, and `index.html` at `/`.

## What it does

1. Opens the camera and looks for a barcode in the video frames. The user can also type the barcode.
2. Asks the back end for the product at `/api/products/{barcode}`.
3. Shows name, brand, quantity and photo, or an error message. Closing the product goes back to the barcode field, with the number still there.
4. Adds the product to the food list with its expiry date. The +3, +5 and +10 days buttons fill in the date, counting from today. The list shows the first to expire at the top, in red if expired and in yellow if 5 days or less are left.

## What is inside

| File | Role |
| --- | --- |
| `index.html` | The single page of the app |
| `app.js` | Camera, barcode reading, search, result and food list on the page |
| `fridge.js` | Saves the food list and works out how many days are left |
| `style.css` | Colors and layout |
| `manifest.webmanifest` | Name, colors and icons for adding the app to the home screen |
| `fonts/`, `img/` | Typeface, logo and icons |
| `vendor/` | zxing-wasm, the third-party library that reads barcodes |

## Good to know

- The camera only works over `https` or on `localhost`.
- The camera turns off after a successful read, or when the user leaves the page.
- Barcodes are read in the browser: no video is sent to the server.
- The food list is saved in the browser with `localStorage`, and never sent to the server. Each device, browser and web address has its own list, so a Vercel preview does not show the products of the live app.
