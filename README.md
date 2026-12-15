# Powerdrive Warehouse Test 1.8.0

This side-by-side Android test package uses the Capacitor shell, offline catalogue and native plugins from the supplied 1.4.0 test APK. It uses the same package ID and test signature as the 1.5.0 through 1.7.0 Warehouse builds and a separate ID from the original Stocktake 1.4.0. Keep the original app installed. To migrate counts, use Back up work in the original app, then Settings → Stocktake Management → Restore session in PD Warehouse Test. Restore replaces the active list. Save a backup before replacing a stocktake, resetting or changing device.

On first launch the provided workbook is loaded with blank counts. Choose an area, rack and bin, then identify the operator. Tap a highlighted rack or a rack card for the 2D shelf. Letters run down the left, starting at A. Numbers run left to right starting at 01. Swipe or use the arrows to move along wide shelves. The two axes stay visible. Striped gaps are unassigned positions. Numeric-only racks use one row. Multiple codes at one coordinate have separate buttons. High racks and numbered aisles have bay buttons. Other codes use tiles when no coordinate can be inferred. Open only hides completed bins in place. A blank is unresolved. Type 0 for no stock. Next or Enter centres the next product. Tap Note to show or hide the note and reason fields. Swipe the bin heading left to see the bin to the right, right to go left, up to look below or down to look above. Swipes skip gaps within the selected bay. Scroll the product list normally. Empty bin explicitly sets every product to zero. Undo covers the last quantity or completion in the current bin until switching bins or reloading. Reopen a completed bin to correct it and complete it again. Regenerate any affected exports.

## Find a product

Open Products to browse the offline catalogue and uploaded products. Search by code, part of a code, description or a combination such as `deep groove 620`. The list shows 40 products at a time. Use Counting bins for products in the current assignment or Uncounted for outstanding counts. A recorded zero counts as complete for the line.

Tap the relevant bin and batch to focus the matching quantity. Completed bins remain read-only until reopened. Return to Products to keep the current search and page. For an item outside the assignment, Found in bin asks for the physical counting bin and opens the unexpected-product review. Backroom quantities are for reference only.

## Data conventions

- XLSX reads the first sheet. CSV accepts comma, semicolon or tab. Product and Stock Bin are required. Product, full bin and batch identify each line. Assignment import preserves existing results and reopens bins receiving new lines.
- The eleven priorities use physical rack codes and line-level stock-position classifications. GA is C-Belts. Other standard A–I and X locations form one SKF, Grease, Taperlocks area. R followed by a letter and digits uses coupling groups/categories to separate Couplings and Housings. Numbered R aisles are outside this plan. A nonblank Area field on an import can override the default per line.
- On a new import, numeric zero Expected rows are excluded. Blank and negative balances are retained for investigation. The bundled example excludes 3,052 of 14,300 rows. The default eleven areas contain 4,510 lines across 1,600 physical bins. The other 6,738 lines stay available for reference. Shared locations have one completion state. A zero explicitly counted by the operator is still exported.
- Existing sessions and backups retain their original lines. To start a fresh stocktake, back up current work before using Import stocktake. A replacement import discards the previous counts. Use Import assignment to add lines within the same stocktake.

## Counting stock found elsewhere

1. Under Settings → Counting locations choose which areas staff count, or enter exact bin codes. A bin list overrides area selection. The app treats unselected locations as backroom references. Use the full warehouse export for this lookup. An omitted location cannot be checked. Location selection is local to this device.
2. In the actual bin, tap Add product, type the code, select the product and check the batch. The uploaded balances, not the catalogue location, determine which bins need checking. Enter the quantity physically found and tap Add to counted list.
3. Complete the shelf bin. Under Settings → Location checks, open the product. Complete any other visible bins for that product and batch. Physically count what remains in each hidden location and enter the actual quantities, including verified zero. Confirm the combined count. A correction to a linked count may require a fresh check.
4. Export counts sends completed bins and the verified backroom lines for those finds. For example, if MAIN recorded 15 and you found 4 in AA01, enter 11 for MAIN only after physically verifying 11 remain. The CSV then has one line for AA01 with 4 and one for MAIN with 11. It does not post a transfer. A discrepancy can be real, so the application does not force counts to agree with the expected total.
5. Counts export pauses for unresolved finds in completed bins. Exceptions and audit exports remain available. JSON backup includes verification records. Checks cover the imported rows and counts on this device only. Reconcile separate device exports before importing a batch into HARMONiQ.

## Rebuild

Use Node 22+, Python 3 with openpyxl, the original test APK and both the workbook and stock-position CSV. Run from this directory.

```sh
npm ci
python prepare.py "/path/to/original.apk" "/path/to/export.xlsx" "/path/to/stock position(4).csv"
npm run build
npm test
python -m http.server 4312 --bind 127.0.0.1 --directory dist
```

With the server running, run `node tests/workflow.cjs "/path/to/export.xlsx"` in another terminal using Chromium at /usr/bin/chromium. This browser test expects the supplied export. Run `node tests/products.cjs` to test product search and direct counting. Run `node tests/backroom.cjs` to verify the backroom workflow on the bundled data. The generated assets contain private inventory data and are ignored by Git.

To package the exact supplied 1.4.0 Android shell, use the Android SDK apksigner with a test keystore. Keep signing material private. The original native Android project and production signing credentials were unavailable. The packaging script depends on this specific manifest and is not a general APK builder.

```sh
python package_apk.py "/path/to/original.apk" unsigned.apk
apksigner sign --ks /path/to/test.jks --out warehouse.apk unsigned.apk
apksigner verify --verbose warehouse.apk
```

Check installation, barcode scanning, native file picker and export on target Android devices. The browser test does not exercise the native plugins.
