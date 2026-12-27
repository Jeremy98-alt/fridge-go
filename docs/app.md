# `app/`: front end

The page the user sees. It is plain HTML, CSS and JavaScript, sent to the browser as it is, with no build step. The back end serves this folder under `/static/`, and `index.html` at `/`.

## What it does

1. Opens the camera and looks for a barcode in the video frames. The user can also type the barcode, in a field that opens with **Type the barcode**.
2. If the barcode is already in the food list, says so and lets the user update that product or add another one. Otherwise, asks the back end for the product at `/api/products/{barcode}`.
3. Shows name, brand, quantity and photo. If the product is not found, or the search fails, opens a window to write it by hand. The app remembers it for the next scan. The same window opens with **Add by hand**. If the barcode has a wrong digit, only shows a message. Closing the product goes back to the barcode field, with the number still there.
4. Adds the product to the food list with its expiry date. The +3, +5 and +10 days buttons fill in the date, counting from today. The list shows the first to expire at the top, in red if expired and in yellow if 5 days or less are left. The pencil opens a product to edit it. The bin removes it, and **Undo** puts it back within 6 seconds. If other products are removed in the meantime, it puts them all back.
5. Lets the user correct name, brand and quantity, before adding the product or from the list, where the expiry date can change too. The correction is used again at the next scan of the same barcode. It does not change other products already in the list. **Reset**, in the product box, goes back to the Open Food Facts data.
6. Keeps a history of the last 100 barcodes searched, also when the product was not found. Each barcode is there once, with the date of the last search. Barcodes with a wrong digit are not saved. A bar at the bottom moves between the screens: `#fridge`, `#recipes` and `#history`.
7. Shows how the fridge is doing with the mascot: happy if all is fresh, worried if something expires soon, sad if something is expired. A balloon says the same in words. The mascot runs during a search and jumps when a product is added.
8. Searches the web for recipes. The user picks up to 4 products: the 2 that expire first are already picked, and expired ones are not shown. The link opens Google in a new tab with a search in Italian, such as `ricetta zucchine yogurt greco`. Brand, quantity and percentages are taken out of the names.

## What is inside

| File | Role |
| --- | --- |
| `index.html` | The single page of the app |
| `app.js` | Camera, barcode reading, search, result and food list on the page |
| `fridge.js` | Saves the food list and the corrections, and sums up the list for the mascot |
| `history.js` | Saves the barcode history |
| `storage.js` | What `fridge.js` and `history.js` share: reads saved data and compares barcodes |
| `dates.js` | Writes expiry dates and works out how many days are left |
| `recipes.js` | Picks the products for a recipe, cleans their names and writes the search |
| `style.css` | Colors, layout and movements |
| `manifest.webmanifest` | Name, colors and icons for adding the app to the home screen |
| `fonts/`, `img/` | Typeface, logo and icons |
| `vendor/` | zxing-wasm, the third-party library that reads barcodes |

## Good to know

- The mascot is drawn inside `index.html`, so that `style.css` can move it and change its face. `img/logo.svg`, used by the README, has the same drawing: change both. `img/wordmark.svg` is only the name.
- Movements are off when the device asks for less movement (`prefers-reduced-motion`).
- The camera only works over `https` or on `localhost`.
- The camera turns off after a successful read, or when the user leaves the page.
- Barcodes are read in the browser: no video is sent to the server.
- The food list, the corrections and the history are saved in the browser with `localStorage`, and never sent to the server. The recipe search sends the names of the picked products to Google, only when the user opens it. Each device, browser and web address has its own list, so a Vercel preview does not show the products of the live app.
