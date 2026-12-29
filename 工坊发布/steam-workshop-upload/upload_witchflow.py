"""Steam Workshop uploader for WitchFlow (appid 3265880) using the game's
steam_api64.dll flat interface + manual dispatch. Run with the bundled Python.

Usage:
  python upload_witchflow.py --check
  python upload_witchflow.py --content <dir> --preview <jpg/png> --extra-preview <jpg/png> [--extra-preview ...]
      --title-file <txt> --description-file <txt> --visibility public|unlisted|private|friends
      --change-note <text> [--item-id <id>]
"""
import argparse
import ctypes
import json
import os
import struct
import sys
import time

WORK = r'D:\360\魔女黏糊笔记Mod工作区\工坊发布\steam-workshop-upload'
DLL_PATH = os.path.join(WORK, 'steam_api64.dll')
APPID = 3265880
STATE_PATH = os.path.join(WORK, 'item-state.json')
VISIBILITY = {'public': 0, 'friends': 1, 'private': 2, 'unlisted': 3}
ERESULT_OK = 1


class CallbackMsg(ctypes.Structure):
    _fields_ = [
        ('m_hSteamUser', ctypes.c_int32),
        ('m_iCallback', ctypes.c_int32),
        ('m_pCallbackMsg', ctypes.c_void_p),
        ('m_cubParam', ctypes.c_uint32),
    ]


def setup_dll():
    os.chdir(WORK)
    dll = ctypes.WinDLL(DLL_PATH)
    dll.SteamAPI_Init.restype = ctypes.c_bool
    dll.SteamAPI_Init.argtypes = []
    dll.SteamAPI_Shutdown.restype = None
    dll.SteamAPI_Shutdown.argtypes = []
    dll.SteamAPI_GetHSteamPipe.restype = ctypes.c_int32
    dll.SteamAPI_GetHSteamPipe.argtypes = []
    dll.SteamAPI_ManualDispatch_Init.restype = None
    dll.SteamAPI_ManualDispatch_Init.argtypes = []
    dll.SteamAPI_ManualDispatch_RunFrame.restype = None
    dll.SteamAPI_ManualDispatch_RunFrame.argtypes = [ctypes.c_int32]
    dll.SteamAPI_ManualDispatch_GetNextCallback.restype = ctypes.c_bool
    dll.SteamAPI_ManualDispatch_GetNextCallback.argtypes = [ctypes.c_int32, ctypes.POINTER(CallbackMsg)]
    dll.SteamAPI_ManualDispatch_FreeLastCallback.restype = None
    dll.SteamAPI_ManualDispatch_FreeLastCallback.argtypes = [ctypes.c_int32]
    dll.SteamAPI_ManualDispatch_GetAPICallResult.restype = ctypes.c_bool
    dll.SteamAPI_ManualDispatch_GetAPICallResult.argtypes = [
        ctypes.c_int32, ctypes.c_uint64, ctypes.c_void_p, ctypes.c_int,
        ctypes.c_int, ctypes.POINTER(ctypes.c_bool)]
    dll.SteamAPI_SteamUGC_v016.restype = ctypes.c_void_p
    dll.SteamAPI_SteamUGC_v016.argtypes = []
    dll.SteamAPI_ISteamUGC_GetNumSubscribedItems.restype = ctypes.c_uint32
    dll.SteamAPI_ISteamUGC_GetNumSubscribedItems.argtypes = [ctypes.c_void_p]
    dll.SteamAPI_ISteamUGC_GetSubscribedItems.restype = ctypes.c_uint32
    dll.SteamAPI_ISteamUGC_GetSubscribedItems.argtypes = [ctypes.c_void_p, ctypes.POINTER(ctypes.c_uint64), ctypes.c_uint32]
    dll.SteamAPI_ISteamUGC_CreateItem.restype = ctypes.c_uint64
    dll.SteamAPI_ISteamUGC_CreateItem.argtypes = [ctypes.c_void_p, ctypes.c_uint32, ctypes.c_int]
    dll.SteamAPI_ISteamUGC_StartItemUpdate.restype = ctypes.c_uint64
    dll.SteamAPI_ISteamUGC_StartItemUpdate.argtypes = [ctypes.c_void_p, ctypes.c_uint32, ctypes.c_uint64]
    dll.SteamAPI_ISteamUGC_SetItemTitle.restype = ctypes.c_bool
    dll.SteamAPI_ISteamUGC_SetItemTitle.argtypes = [ctypes.c_void_p, ctypes.c_uint64, ctypes.c_char_p]
    dll.SteamAPI_ISteamUGC_SetItemDescription.restype = ctypes.c_bool
    dll.SteamAPI_ISteamUGC_SetItemDescription.argtypes = [ctypes.c_void_p, ctypes.c_uint64, ctypes.c_char_p]
    dll.SteamAPI_ISteamUGC_SetItemContent.restype = ctypes.c_bool
    dll.SteamAPI_ISteamUGC_SetItemContent.argtypes = [ctypes.c_void_p, ctypes.c_uint64, ctypes.c_char_p]
    dll.SteamAPI_ISteamUGC_SetItemPreview.restype = ctypes.c_bool
    dll.SteamAPI_ISteamUGC_SetItemPreview.argtypes = [ctypes.c_void_p, ctypes.c_uint64, ctypes.c_char_p]
    dll.SteamAPI_ISteamUGC_AddItemPreviewFile.restype = ctypes.c_bool
    dll.SteamAPI_ISteamUGC_AddItemPreviewFile.argtypes = [ctypes.c_void_p, ctypes.c_uint64, ctypes.c_char_p, ctypes.c_int]
    dll.SteamAPI_ISteamUGC_SetItemVisibility.restype = ctypes.c_bool
    dll.SteamAPI_ISteamUGC_SetItemVisibility.argtypes = [ctypes.c_void_p, ctypes.c_uint64, ctypes.c_int]
    dll.SteamAPI_ISteamUGC_SubmitItemUpdate.restype = ctypes.c_uint64
    dll.SteamAPI_ISteamUGC_SubmitItemUpdate.argtypes = [ctypes.c_void_p, ctypes.c_uint64, ctypes.c_char_p]
    dll.SteamAPI_ISteamUGC_GetItemUpdateProgress.restype = ctypes.c_int
    dll.SteamAPI_ISteamUGC_GetItemUpdateProgress.argtypes = [
        ctypes.c_void_p, ctypes.c_uint64, ctypes.POINTER(ctypes.c_uint64), ctypes.POINTER(ctypes.c_uint64)]
    dll.SteamAPI_ISteamUGC_GetItemState.restype = ctypes.c_uint32
    dll.SteamAPI_ISteamUGC_GetItemState.argtypes = [ctypes.c_void_p, ctypes.c_uint64]
    dll.SteamAPI_ISteamUGC_DeleteItem.restype = ctypes.c_bool
    dll.SteamAPI_ISteamUGC_DeleteItem.argtypes = [ctypes.c_void_p, ctypes.c_uint64]
    return dll


class Steam:
    def __init__(self):
        self.dll = setup_dll()
        if not self.dll.SteamAPI_Init():
            raise SystemExit('SteamAPI_Init failed (Steam not running / not logged in?)')
        self.pipe = self.dll.SteamAPI_GetHSteamPipe()
        self.dll.SteamAPI_ManualDispatch_Init()
        self.ugc = self.dll.SteamAPI_SteamUGC_v016()
        self.callbacks_seen = 0

    def close(self):
        try:
            self.dll.SteamAPI_Shutdown()
        except Exception:
            pass

    def pump(self, wanted_call=None, timeout=15.0, progress_handle=None, progress_label=''):
        """Pump callbacks. If wanted_call is given, wait for its result and return
        (callback_id, result_bytes). If None, pump briefly and return None."""
        start = time.time()
        last_progress = time.time()
        while True:
            self.dll.SteamAPI_ManualDispatch_RunFrame(self.pipe)
            while True:
                msg = CallbackMsg()
                if not self.dll.SteamAPI_ManualDispatch_GetNextCallback(self.pipe, ctypes.byref(msg)):
                    break
                try:
                    self.callbacks_seen += 1
                    if msg.m_iCallback == 703 and msg.m_pCallbackMsg:
                        raw = ctypes.string_at(msg.m_pCallbackMsg, 16)
                        hcall, cb_id, cub = struct.unpack_from('<QiI', raw, 0)
                        if wanted_call is not None and hcall == wanted_call:
                            size = int(cub)
                            buf = ctypes.create_string_buffer(size if size > 0 else 8)
                            failed = ctypes.c_bool(False)
                            ok = self.dll.SteamAPI_ManualDispatch_GetAPICallResult(
                                self.pipe, hcall, buf, size, cb_id, ctypes.byref(failed))
                            if not ok:
                                raise RuntimeError('GetAPICallResult failed for call %d' % hcall)
                            if failed.value:
                                raise RuntimeError('Steam API call failed: %d' % hcall)
                            return cb_id, ctypes.string_at(buf, size)
                finally:
                    self.dll.SteamAPI_ManualDispatch_FreeLastCallback(self.pipe)
            if wanted_call is None:
                return None
            if progress_handle is not None and time.time() - last_progress > 3.0:
                last_progress = time.time()
                processed = ctypes.c_uint64(0)
                total = ctypes.c_uint64(0)
                status = self.dll.SteamAPI_ISteamUGC_GetItemUpdateProgress(
                    self.ugc, progress_handle, ctypes.byref(processed), ctypes.byref(total))
                p = int(processed.value)
                t = int(total.value)
                pct = (' %.1f%%' % (100.0 * p / t)) if t else ''
                print('  [%s] status=%d bytes=%d/%d%s' % (progress_label, status, p, t, pct), flush=True)
            if time.time() - start > timeout:
                raise TimeoutError('Timed out waiting for Steam API call result')
            time.sleep(0.05)

    def create_item(self):
        call = self.dll.SteamAPI_ISteamUGC_CreateItem(self.ugc, APPID, 0)
        if not call:
            raise RuntimeError('CreateItem returned invalid call handle')
        cb_id, data = self.pump(call, timeout=60)
        if len(data) < 17:
            raise RuntimeError('CreateItemResult_t too small: %d' % len(data))
        e_result = struct.unpack_from('<i', data, 0)[0]
        file_id = struct.unpack_from('<Q', data, 8)[0]
        agreement = bool(data[16])
        print('CreateItemResult: eResult=%d publishedFileId=%d needsLegalAgreement=%s callbackId=%d' % (
            e_result, file_id, agreement, cb_id))
        if e_result != ERESULT_OK:
            raise RuntimeError('CreateItem failed: EResult=%d' % e_result)
        return file_id, agreement

    def update_item(self, file_id, title, description, content_dir, preview,
                    extra_previews, visibility, change_note):
        handle = self.dll.SteamAPI_ISteamUGC_StartItemUpdate(self.ugc, APPID, file_id)
        if not handle or handle == 0xFFFFFFFFFFFFFFFF:
            raise RuntimeError('StartItemUpdate failed: invalid handle')
        print('update handle:', hex(handle))
        steps = [
            ('SetItemTitle', lambda: self.dll.SteamAPI_ISteamUGC_SetItemTitle(self.ugc, handle, title.encode('utf-8'))),
            ('SetItemDescription', lambda: self.dll.SteamAPI_ISteamUGC_SetItemDescription(self.ugc, handle, description.encode('utf-8'))),
            ('SetItemContent', lambda: self.dll.SteamAPI_ISteamUGC_SetItemContent(self.ugc, handle, content_dir.encode('utf-8'))),
            ('SetItemVisibility', lambda: self.dll.SteamAPI_ISteamUGC_SetItemVisibility(self.ugc, handle, visibility)),
        ]
        if preview:
            steps.append(('SetItemPreview', lambda: self.dll.SteamAPI_ISteamUGC_SetItemPreview(self.ugc, handle, preview.encode('utf-8'))))
        for i, extra in enumerate(extra_previews or []):
            steps.append(('AddItemPreviewFile[%d]' % i, lambda p=extra: self.dll.SteamAPI_ISteamUGC_AddItemPreviewFile(self.ugc, handle, p.encode('utf-8'), 0)))
        for name, fn in steps:
            ok = bool(fn())
            print('%s -> %s' % (name, ok))
            if not ok:
                raise RuntimeError('%s failed' % name)
        call = self.dll.SteamAPI_ISteamUGC_SubmitItemUpdate(self.ugc, handle, change_note.encode('utf-8') if change_note else None)
        if not call:
            raise RuntimeError('SubmitItemUpdate returned invalid call handle')
        cb_id, data = self.pump(call, timeout=900, progress_handle=handle, progress_label='upload')
        e_result = struct.unpack_from('<i', data, 0)[0] if len(data) >= 4 else None
        needs = bool(data[4]) if len(data) >= 5 else None
        pub_id = struct.unpack_from('<Q', data, 8)[0] if len(data) >= 16 else file_id
        print('SubmitItemUpdateResult: eResult=%s publishedFileId=%s needsLegalAgreement=%s callbackId=%s' % (
            e_result, pub_id, needs, cb_id))
        if e_result != ERESULT_OK:
            raise RuntimeError('SubmitItemUpdate failed: EResult=%s' % e_result)
        return pub_id

    def item_state(self, file_id):
        return self.dll.SteamAPI_ISteamUGC_GetItemState(self.ugc, file_id)

    def subscribed(self):
        n = int(self.dll.SteamAPI_ISteamUGC_GetNumSubscribedItems(self.ugc))
        arr = (ctypes.c_uint64 * max(1, n))()
        got = int(self.dll.SteamAPI_ISteamUGC_GetSubscribedItems(self.ugc, arr, max(1, n)))
        return [int(arr[i]) for i in range(got)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--content')
    ap.add_argument('--preview')
    ap.add_argument('--extra-preview', action='append', default=[])
    ap.add_argument('--title-file')
    ap.add_argument('--description-file')
    ap.add_argument('--visibility', default='unlisted', choices=sorted(VISIBILITY))
    ap.add_argument('--change-note', default='')
    ap.add_argument('--item-id', type=int)
    ap.add_argument('--state-file', default=STATE_PATH)
    args = ap.parse_args()

    steam = Steam()
    try:
        if args.check:
            print('subscribed items:', steam.subscribed())
            if os.path.exists(args.state_file):
                st = json.load(open(args.state_file, encoding='utf-8'))
                if st.get('publishedFileId'):
                    print('tracked item state:', st, 'itemState=', steam.item_state(int(st['publishedFileId'])))
            return 0

        for label, path in [('content', args.content), ('preview', args.preview), ('title-file', args.title_file), ('description-file', args.description_file)]:
            if not path or not os.path.exists(path):
                raise SystemExit('missing --%s: %r' % (label, path))
        for p in args.extra_preview:
            if not os.path.exists(p):
                raise SystemExit('missing extra preview: %r' % p)

        content_dir = os.path.abspath(args.content)
        if not content_dir.endswith(os.sep):
            content_dir += os.sep
        preview = os.path.abspath(args.preview)
        extras = [os.path.abspath(p) for p in args.extra_preview]
        title = open(args.title_file, encoding='utf-8').read().strip()
        desc = open(args.description_file, encoding='utf-8').read()
        if not title:
            raise SystemExit('empty title')

        file_id = args.item_id
        if not file_id and os.path.exists(args.state_file):
            try:
                st = json.load(open(args.state_file, encoding='utf-8'))
                file_id = int(st.get('publishedFileId') or 0) or None
            except Exception:
                file_id = None

        if not file_id:
            file_id, agreement = steam.create_item()
            if agreement:
                print('WARNING: Steam reports the Workshop legal agreement has not been accepted for this app.')
            state = {'publishedFileId': file_id, 'createdAt': time.strftime('%Y-%m-%dT%H:%M:%S%z')}
            json.dump(state, open(args.state_file, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
        else:
            print('updating existing item', file_id)

        new_id = steam.update_item(
            file_id, title, desc, content_dir, preview, extras,
            VISIBILITY[args.visibility], args.change_note)
        state = {}
        if os.path.exists(args.state_file):
            try:
                state = json.load(open(args.state_file, encoding='utf-8'))
            except Exception:
                state = {}
        state.update({
            'publishedFileId': int(new_id or file_id),
            'title': title,
            'visibility': args.visibility,
            'contentDir': content_dir,
            'preview': preview,
            'extraPreviews': extras,
            'lastUploadAt': time.strftime('%Y-%m-%dT%H:%M:%S%z'),
            'changeNote': args.change_note,
        })
        json.dump(state, open(args.state_file, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
        pid = int(new_id or file_id)
        print('DONE publishedFileId=%d' % pid)
        print('URL https://steamcommunity.com/sharedfiles/filedetails/?id=%d' % pid)
        print('itemState after upload:', steam.item_state(pid))
        return 0
    finally:
        steam.close()


if __name__ == '__main__':
    sys.exit(main())
