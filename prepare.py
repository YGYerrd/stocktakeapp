"""Prepare local-only web assets from the supplied test APK and HARMONiQ workbook."""
import json
import sys
from pathlib import Path
from zipfile import ZipFile
from openpyxl import load_workbook

out = Path('dist')
out.mkdir(exist_ok=True)
with ZipFile(sys.argv[1]) as apk:
    products = apk.read('assets/public/system-products.js').decode().split('var system_products_default = ',1)[1].split(';\n',1)[0]
    print(products.count('], [') + 1, 'catalogue entries')
    (out/'catalogue.js').write_text('window.catalogue = '+products+';')
sheet = load_workbook(sys.argv[2],read_only=True,data_only=True).active
rows = list(sheet.values)
print(len(rows)-1, 'assigned products')
(out/'stock.js').write_text('window.stock = '+json.dumps(rows,ensure_ascii=False)+';')

# Only the product hierarchy travels with the app. Do not import stock balances.
import csv
families = {}
codes = []
with open(sys.argv[3], encoding='utf-8-sig', newline='') as f:
    for product in csv.DictReader(f):
        code = product['Code'].strip().upper()
        path = tuple(product[k].strip() for k in ('Group','Category'))
        codes.append((code, families.setdefault(path, len(families))))
print(len(codes), 'product classifications')
(out/'families.js').write_text('window.families = '+json.dumps(
    [list(families),codes], separators=(',',':'))+';')

# Descriptions can disagree with the bin ID. Only the primary key is authoritative.
bins_sheet = load_workbook(sys.argv[4],read_only=True,data_only=True).active
records = iter(bins_sheet.values)
column = next(records).index('Primary Stock Bin')
bins = [str(row[column]).strip().upper() for row in records if row[column]]
if not bins or len(set(bins)) != len(bins):
    raise ValueError('StockBin export is empty or contains duplicate bin codes')
(out/'bins.js').write_text('window.stockBins = '+json.dumps(bins,separators=(',',':'))+';')
print(len(bins), 'bin destinations')
