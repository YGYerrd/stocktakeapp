# Powerdrive Warehouse Test 2.0.1

This side-by-side Android test package uses the Capacitor shell, offline catalogue and native plugins from the supplied 1.4.0 test APK. It uses the same package ID and test signature as the 1.5.0 through 1.7.0 Warehouse builds and a separate ID from the original Stocktake 1.4.0. Keep the original app installed. To migrate counts, use Back up work in the original app, then Settings → Stocktake Management → Restore session in PD Warehouse Test. Restore replaces the active list. Save a backup before replacing a stocktake, resetting or changing device.

On first launch the provided workbook is loaded with blank counts. Choose an area, rack and bin, then identify the operator. Tap a highlighted rack or a rack card for the 2D shelf. Letters run down the left, starting at A. Numbers run left to right starting at 01. Swipe or use the arrows to move along wide shelves. The two axes stay visible. Bins marked No products can be opened with a tap, swipe or arrow. Use Add product to record stock there. The grid fills missing positions to the width of each bay. Check the physical bin label before adding stock. Numeric-only racks use one row. Multiple codes at one coordinate have separate buttons. High racks and numbered aisles have bay buttons. Other codes use tiles when no coordinate can be inferred. Open only hides completed bins in place. A blank is unresolved. Type 0 for no stock. Next or Enter centres the next product. Tap Change bin to show the optional quick note and move controls. Swipe the bin heading left to see the bin to the right, right to go left, up to look below or down to look above. Swipes include empty positions within the selected bay. Scroll the product list normally. Empty bin explicitly sets every product to zero. Undo covers the last quantity or completion in the current bin until switching bins or reloading. Reopen a completed bin to correct it and complete it again. Regenerate any affected exports.

## Move counted stock

1. Enter a positive count for the product and batch. Tap **Change bin** and optionally enter a quick note. Notes save even if you leave the product in place.
2. Tap **Choose destination bin** and enter the StockBin code with or without the warehouse prefix. Confirm the entire count. The picker uses the Primary Stock Bin column from the supplied export. Bin descriptions can differ from those IDs.
3. The line leaves the source and appears in the destination. If the same product is already there, keep its original quantity separate from the moved stock. Check both lines without counting any units twice. The app reopens completed destinations. Hidden stock at an off-map destination remains separate.
4. Complete the destination before exporting. Review moves under **Settings → Bin transfers**. To correct a move, reopen the destination if needed and move the line again. Returning to the original bin cancels the transfer. The audit retains every move.
5. **Export counts** generates HARMONiQ counts against original bins. Save the second CSV when prompted for completed positive moves. Re-save the matching snapshot from Export history if the second save is interrupted. The independent Bin transfers export uses current counts. Repeated exports are full snapshots. Process each transfer only once.
6. Import counts first. The counts CSV uses Product, StockBin, QuantityCounted, ProductBatch and Reason. StockBin is the original location. Missing batch and reason values are blank. The transfer CSV uses Number, Particulars, Reason, Product, Quantity, FromStockBin and ToStockBin. Number stays blank, Particulars is Stock Bin Transfer and Reason is BT. Each move goes from the original bin to the final destination. Confirm the mapping with your HARMONiQ administrator before importing transfers. The app never posts directly to the ERP.

## Find a product

Open Products to browse the offline catalogue and uploaded products. Search by code, part of a code, description or a combination such as `deep groove 620`. The list shows 40 products at a time. Use Counting bins for products in the current assignment or Uncounted for outstanding counts. A recorded zero counts as complete for the line.

Tap the relevant bin and batch to focus the matching quantity. Completed bins remain read-only until reopened. Return to Products to keep the current search and page. For an item outside the assignment, Found in bin asks for the physical counting bin and opens the same transfer screen as Add product.

## Data conventions

- XLSX reads the first sheet. CSV accepts comma, semicolon or tab. Product and Stock Bin are required. Product, full bin and batch identify each line. Assignment import preserves existing results and reopens bins receiving new lines.
- The seven warehouse areas follow the shelf plan below. Numbered R aisles, WORKSHOP and WS locations are outside the default selection. A nonblank Area field on an import can override the default per line.

| Priority | Area | Shelves |
| --- | --- | --- |
| 1 | Wedge Belts | HR, W |
| 2 | B-Belts | Y |
| 3 | V-Belts | U |
| 4 | SKF Area | A, B, C, D, E, F, G, H, I, X, L, Z |
| 5 | Pulleys | J, K |
| 6 | Bulk | BLK |
| 7 | Housings, Couplings | M, Q, S, N, P, R, T |

- On a new import, numeric zero Expected rows are excluded. Blank and negative balances are retained for investigation. The bundled example excludes 3,052 of 14,300 rows. Empty positions do not add lines to the stocktake or exports. Shared locations have one completion state. A zero explicitly counted by the operator is still exported.
- Existing sessions and backups retain their original lines. To start a fresh stocktake, back up current work before using Import stocktake. A replacement import discards the previous counts. Use Import assignment to add lines within the same stocktake.

## Counting stock found elsewhere

1. Under Settings → Counting locations choose which areas staff count, or enter exact bin codes. A bin list overrides area selection. The app treats unselected locations as backroom references. Use the full warehouse export for this lookup. An omitted location cannot be checked. Location selection is local to this device.
2. In the destination bin, tap **Add product** and search for the product. Choose the source bin and batch if several lines match. Reopen a completed source before moving it.
3. Confirm the full quantity physically counted and tap **Move**. The whole line moves, including any note. An existing line in the destination stays separate. Use Change bin to return the line to its original location and cancel the transfer.
4. Complete the destination. Export the counts and matching transfers as described above. For example, moving a count of 4 from MAIN to AA01 exports one count of 4 against MAIN and one transfer of 4 to AA01. Do not use this for a split quantity.
5. Catalogue products without a stocktake line are added as unexpected stock. Existing unexpected lines from older sessions may still require location checks. Reconcile separate device exports before importing into HARMONiQ.

## Offline desktop edition

Run `npm run desktop` after preparing the data below. Distribute only `dist/Powerdrive_Warehouse_Offline.html`. The file contains private stock information, the complete catalogue and the StockBin directory. No installation or network connection is required. Use a regular Chrome or Edge profile that permits local HTML and browser storage.

Open the file, set your operator and check the loaded assignment. Use Settings to import a different workbook or CSV. Use the Scan bin field with a keyboard-style scanner or enter a bin code. The file does not require camera access.

Counts autosave to IndexedDB in the browser profile. Reopen the same file in the same profile. The original HTML on disk stays unchanged. A renamed or duplicated starter file can share the same session in one profile. Use **Save portable copy** to download an independent HTML snapshot containing the app and current work. Make a fresh copy before switching computers, changing browsers or clearing data. Open the newest copy and continue in one place. Copies never synchronise. A second tab for the same session is blocked where Web Locks are available.

Use Settings to export CSVs. Save the matching transfer CSV when prompted. A JSON backup can also be restored using Settings. Use only trusted stocktake files.

For an offline test run `node tests/desktop.cjs "/path/to/StockTakeItem.xlsx"` with a local Chromium test binary specified by the CHROMIUM environment variable.

## Rebuild

Use Node 22+, Python 3 with openpyxl, the original test APK and both the workbook and stock-position CSV. Run from this directory.

```sh
npm ci
python prepare.py "/path/to/original.apk" "/path/to/export.xlsx" "/path/to/stock position(4).csv" "/path/to/StockBin.xlsx"
npm run build
npm test
python -m http.server 4312 --bind 127.0.0.1 --directory dist
```

With the server running, run `node tests/workflow.cjs "/path/to/export.xlsx"` in another terminal using Chromium at /usr/bin/chromium. This browser test expects the supplied export. Run `node tests/transfers.cjs` to check paired exports and interrupted saves. Run `node tests/products.cjs` to test product search and direct counting. Run `node tests/backroom.cjs` to verify the backroom workflow on the bundled data. The generated assets contain private inventory data and are ignored by Git.

To package the exact supplied 1.4.0 Android shell, use the Android SDK apksigner with a test keystore. Keep signing material private. The original native Android project and production signing credentials were unavailable. The packaging script depends on this specific manifest and is not a general APK builder.

```sh
python package_apk.py "/path/to/original.apk" unsigned.apk
apksigner sign --ks /path/to/test.jks --out warehouse.apk unsigned.apk
apksigner verify --verbose warehouse.apk
```

Check installation, barcode scanning, native file picker and export on target Android devices. The browser test does not exercise the native plugins.
