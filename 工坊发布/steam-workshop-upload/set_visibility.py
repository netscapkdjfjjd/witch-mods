# -*- coding: utf-8 -*-
"""Set visibility of a Workshop item (e.g. hide while revising). Usage: python set_visibility.py <itemId> <public|unlisted|private|friends> [note]"""
import os, sys, time, ctypes, struct
sys.path.insert(0, r'D:\360\魔女黏糊笔记Mod工作区\工坊发布\steam-workshop-upload')
import upload_witchflow as uw

item_id = int(sys.argv[1]); vis_name = sys.argv[2]
note = sys.argv[3] if len(sys.argv) > 3 else ''
steam = uw.Steam()
try:
    d = steam.dll
    for attempt in range(1, 5):
        handle = d.SteamAPI_ISteamUGC_StartItemUpdate(steam.ugc, uw.APPID, item_id)
        print('attempt', attempt, 'handle', hex(handle), flush=True)
        if not handle or handle == 0xFFFFFFFFFFFFFFFF:
            raise SystemExit('StartItemUpdate failed')
        ok = bool(d.SteamAPI_ISteamUGC_SetItemVisibility(steam.ugc, handle, uw.VISIBILITY[vis_name]))
        print('SetItemVisibility(%s) -> %s' % (vis_name, ok), flush=True)
        if not ok:
            time.sleep(5); continue
        call = d.SteamAPI_ISteamUGC_SubmitItemUpdate(steam.ugc, handle, note.encode('utf-8') if note else None)
        if not call:
            time.sleep(5); continue
        cb_id, data = steam.pump(call, timeout=300, progress_handle=handle, progress_label='visibility')
        e_result = struct.unpack_from('<i', data, 0)[0] if len(data) >= 4 else None
        print('SubmitItemUpdateResult eResult=%s' % e_result, flush=True)
        if e_result == uw.ERESULT_OK:
            print('DONE itemState=', steam.item_state(item_id))
            break
        time.sleep(8)
    else:
        raise SystemExit('failed after retries')
finally:
    steam.close()
