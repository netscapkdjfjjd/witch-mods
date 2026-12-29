import zipfile, pathlib, struct
root=pathlib.Path(r'D:\steam\steamapps\common\魔女黏糊笔记\savedata')
for p in sorted(root.glob('*')):
    if not p.is_file(): continue
    b=p.read_bytes()[:48]
    print(p.name,p.stat().st_size,b[:16].hex(),repr(b[:8]))
    if zipfile.is_zipfile(p):
        with zipfile.ZipFile(p) as z:
            for i in z.infolist(): print('   ',i.filename,i.file_size,i.compress_size,i.compress_type,hex(i.flag_bits))