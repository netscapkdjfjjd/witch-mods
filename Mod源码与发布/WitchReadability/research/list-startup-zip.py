import zipfile
p=r'D:/steam/steamapps/common/魔女黏糊笔记/asset/json/startup.json'
try:
    z=zipfile.ZipFile(p)
    for i,x in enumerate(z.infolist()):
        if i<25: print(x.filename, x.file_size, x.compress_size)
    print('total',len(z.infolist()))
    print(z.namelist()[-20:])
except Exception as e: print(type(e).__name__,str(e))