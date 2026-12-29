# -*- coding: utf-8 -*-
import os, sys, time, json, shutil, ctypes, struct
sys.path.insert(0, r'D:\360\魔女黏糊笔记Mod工作区\工坊发布\steam-workshop-upload')
import upload_witchflow as uw
ITEM_ID = 3864949200
state_file = os.path.join(uw.WORK, 'item-state-readability.json')
backup = state_file + '.bak-before-preview-cleanup'
if not os.path.exists(backup):
    shutil.copyfile(state_file, backup)
    print('state backup ->', backup)
steam = uw.Steam()
try:
    d = steam.dll
    d.SteamAPI_ISteamUGC_RemoveItemPreview.restype = ctypes.c_bool
    d.SteamAPI_ISteamUGC_RemoveItemPreview.argtypes = [ctypes.c_void_p, ctypes.c_uint64, ctypes.c_uint32]
    handle = d.SteamAPI_ISteamUGC_StartItemUpdate(steam.ugc, uw.APPID, ITEM_ID)
    print('update handle:', hex(handle))
    if not handle or handle == 0xFFFFFFFFFFFFFFFF:
        raise SystemExit('StartItemUpdate failed')
    for idx in (1, 0):
        ok = bool(d.SteamAPI_ISteamUGC_RemoveItemPreview(steam.ugc, handle, idx))
        print('RemoveItemPreview[%d] -> %s' % (idx, ok))
        if not ok:
            raise SystemExit('RemoveItemPreview[%d] failed' % idx)
    main_preview = os.path.abspath(os.path.join(uw.WORK, 'previews_readability', '01_hero.jpg'))
    ok = bool(d.SteamAPI_ISteamUGC_SetItemPreview(steam.ugc, handle, main_preview.encode('utf-8')))
    print('SetItemPreview(01_hero) ->', ok)
    if not ok:
        raise SystemExit('SetItemPreview failed')
    ok = bool(d.SteamAPI_ISteamUGC_SetItemVisibility(steam.ugc, handle, uw.VISIBILITY['public']))
    print('SetItemVisibility(public) ->', ok)
    if not ok:
        raise SystemExit('SetItemVisibility failed')
    note = '清理早期两张原始窗口截图预览，仅保留游戏风格预览图（01_hero、02_enemy、03_active）；内容与 0.3.4 脚本不变。'
    call = d.SteamAPI_ISteamUGC_SubmitItemUpdate(steam.ugc, handle, note.encode('utf-8'))
    if not call:
        raise SystemExit('SubmitItemUpdate invalid call handle')
    cb_id, data = steam.pump(call, timeout=600, progress_handle=handle, progress_label='preview-cleanup')
    e_result = struct.unpack_from('<i', data, 0)[0] if len(data) >= 4 else None
    needs = bool(data[4]) if len(data) >= 5 else None
    pub_id = struct.unpack_from('<Q', data, 8)[0] if len(data) >= 16 else ITEM_ID
    print('SubmitItemUpdateResult eResult=%s publishedFileId=%s needsLegalAgreement=%s callbackId=%s' % (e_result, pub_id, needs, cb_id))
    if e_result != uw.ERESULT_OK:
        raise SystemExit('SubmitItemUpdate failed: EResult=%s' % e_result)
    print('itemState after cleanup:', steam.item_state(ITEM_ID))
    st = json.load(open(state_file, encoding='utf-8'))
    st['preview'] = main_preview
    st['extraPreviews'] = [os.path.abspath(os.path.join(uw.WORK, 'previews_readability', n)) for n in ['02_enemy.jpg', '03_active.jpg']]
    st['lastUploadAt'] = time.strftime('%Y-%m-%dT%H:%M:%S%z')
    st['changeNote'] = note
    st['previewCleanup'] = {'removedStaleExtraPreviews': 2, 'kept': ['01_hero.jpg', '02_enemy.jpg', '03_active.jpg']}
    json.dump(st, open(state_file, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
    print('state updated')
finally:
    steam.close()
