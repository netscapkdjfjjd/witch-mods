import zipfile,json,sys,io,time
sys.stdout.reconfigure(encoding="utf-8")
base=r"D:/steam/steamapps/common/魔女黏糊笔记/"
for rel in ["asset/json/startup.json","asset/assetList.json"]:
    p=base+rel
    print("=====",rel)
    try:
        z=zipfile.ZipFile(p)
        for i in z.infolist(): print("  entry",i.filename,i.file_size,i.compress_size)
        inner=z.read(z.namelist()[0])
        print("  inner head",inner[:120])
        try:
            d=json.loads(inner)
            print("  JSON type",type(d).__name__, (list(d.keys())[:50] if isinstance(d,dict) else len(d)))
        except Exception as e:
            print("  not JSON",e)
            out=io.open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchEffects/research/"+rel.split("/")[-1]+".unzipped.bin","wb"); out.write(inner); out.close()
    except Exception as e:
        print("  zip err",repr(e))
