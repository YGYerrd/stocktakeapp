"""Repackage the supplied 1.4.0 test shell for side-by-side testing. Sign separately."""
import struct
import sys
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_STORED, ZIP_DEFLATED

old = 'au.com.powerdrive.stocktake'
new = 'au.com.powerdrive.warehouse'

def utf(s):
    return s.encode('utf-16le')

def manifest(data):
    # Preserve the class in the original DEX while isolating all provider authorities.
    assert data.count(utf(old)) == 6 and utf('1.4.0-test') in data
    data = data.replace(utf(old), utf(new)).replace(utf(new+'.MainActivity'), utf(old+'.MainActivity'))
    data = data.replace(utf('1.4.0-test'), utf('2.0.1-test'))
    pos = 8
    while pos < len(data):
        kind, header, length = struct.unpack_from('<HHI',data,pos)
        if kind == 0x102:  # first XML start element is manifest
            attr = pos + header + 20
            assert struct.unpack_from('<5I', data, attr)[1:] == (18, 0xffffffff, 0x10000008, 140)
            return data[:attr+16] + struct.pack('<I',201) + data[attr+20:]
        if not length:
            break
        pos += length
    raise ValueError('Unrecognised manifest')

def write(target, name, data, compression):
    info = ZipInfo(name)
    info.compress_type = compression
    if compression == ZIP_STORED:
        alignment = 16384 if name.endswith('.so') else 4
        padding = -(target.fp.tell()+30+len(name.encode())+4) % alignment
        info.extra = struct.pack('<HH',0xcafe,padding) + bytes(padding)
    target.writestr(info,data)

with ZipFile(sys.argv[1]) as base, ZipFile(sys.argv[2],'w') as out:
    for info in base.infolist():
        name = info.filename
        if name.startswith('assets/public/') and not name.startswith('assets/public/cordova'):
            continue
        if name.startswith('META-INF/') and name.endswith(('.SF','.RSA','.DSA','.EC','.MF')):
            continue
        data = base.read(info)
        if name == 'AndroidManifest.xml':
            data = manifest(data)
        if name == 'resources.arsc':
            data = data.replace(utf(old),utf(new)).replace(old.encode(),new.encode())
            data = data.replace(b'PD Stocktake Test',b'PD Warehouse Test')
        if name == 'assets/capacitor.config.json':
            data = data.replace(old.encode(),new.encode()).replace(b'PD Stocktake Test',b'PD Warehouse Test')
        write(out,name,data,info.compress_type)
    for name in ['Powerdrive_Logo.svg','app.js','stock.js','bins.js','families.js','catalogue.js','index.html','native.css','style.css','native.js','inter.woff2','Inter-LICENSE.txt']:
        write(out,'assets/public/'+name,Path('dist',name).read_bytes(),ZIP_DEFLATED)
