# -*- coding: utf-8 -*-
import ctypes, json, os, shutil, struct, sys, time
WORK = r'D:\360\魔女黏糊笔记Mod工作区\工坊发布\steam-workshop-upload'
sys.path.insert(0, WORK)
import upload_witchflow as uw

ITEM_ID = 3864949200
OLD_EXTRA_COUNT = 6  # verified from public page DOM: 02,03,04old,02,03,04new
SRC = os.path.join(WORK, 'previews_readability_v2')
main_preview = os.path.join(SRC, '01_hero.jpg')
extras = [os.path.join(SRC, n) for n in ('02_slots.jpg', '03_detail.jpg', '04_usage.jpg')]
for p in [main_preview] + extras:
    if not os.path.exists(p):
        raise SystemExit('missing ' + p)

state_file = os.path.join(WORK, 'item-state-readability.json')
backup = state_file + '.bak-before-dupe-fix'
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

    # SteamUGC preview indices are evaluated against the pre-update list; remove each old extra index once, descending.
    for idx in range(OLD_EXTRA_COUNT - 1, -1, -1):
        ok = bool(d.SteamAPI_ISteamUGC_RemoveItemPreview(steam.ugc, handle, idx))
        print('RemoveItemPreview[%d] -> %s' % (idx, ok))
        if not ok:
            raise SystemExit('RemoveItemPreview[%d] failed' % idx)

    ok = bool(d.SteamAPI_ISteamUGC_SetItemPreview(steam.ugc, handle, main_preview.encode('utf-8')))
    print('SetItemPreview(01_hero v2) ->', ok)
    if not ok:
        raise SystemExit('SetItemPreview failed')

    for p in extras:
        ok = bool(d.SteamAPI_ISteamUGC_AddItemPreviewFile(steam.ugc, handle, p.encode('utf-8'), 0))
        print('AddItemPreviewFile(%s) -> %s' % (os.path.basename(p), ok))
        if not ok:
            raise SystemExit('AddItemPreviewFile failed: ' + p)

    ok = bool(d.SteamAPI_ISteamUGC_SetItemVisibility(steam.ugc, handle, uw.VISIBILITY['public']))
    print('SetItemVisibility(public) ->', ok)
    if not ok:
        raise SystemExit('SetItemVisibility failed')

    note = '预览图整理：去除重复项，保留 4 张暖色羊皮纸 / 魔女手账风格预览（01_hero、02_slots、03_detail、04_usage）；Mod 内容不变。'
    call = d.SteamAPI_ISteamUGC_SubmitItemUpdate(steam.ugc, handle, note.encode('utf-8'))
    if not call:
        raise SystemExit('SubmitItemUpdate invalid call handle')
    cb_id, data = steam.pump(call, timeout=900, progress_handle=handle, progress_label='readability-dupes')
    e_result = struct.unpack_from('<i', data, 0)[0] if len(data) >= 4 else None
    needs = bool(data[4]) if len(data) >= 5 else None
    pub_id = struct.unpack_from('<Q', data, 8)[0] if len(data) >= 16 else ITEM_ID
    print('SubmitItemUpdateResult eResult=%s publishedFileId=%s needsLegalAgreement=%s callbackId=%s' % (e_result, pub_id, needs, cb_id))
    if e_result != uw.ERESULT_OK:
        raise SystemExit('SubmitItemUpdate failed: EResult=%s' % e_result)

    print('itemState after update:', steam.item_state(ITEM_ID))
    st = json.load(open(state_file, encoding='utf-8'))
    st['preview'] = main_preview
    st['extraPreviews'] = extras
    st['lastUploadAt'] = time.strftime('%Y-%m-%dT%H:%M:%S%z')
    st['changeNote'] = note
    st['previewStyle'] = 'warm parchment / witch journal, 4 images'
    st.pop('previewCleanup', None)
    json.dump(st, open(state_file, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
    print('state updated')
finally:
    steam.close()