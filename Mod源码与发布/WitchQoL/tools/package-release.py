"""Build the distributable from the current formal bundle and installer.

Only staged payload is shipped: no backups, savedata, diagnostics, research or old builds.
Run with the bundled Python after `node tools/build.cjs` and README edits.
"""
from pathlib import Path
import hashlib
import re
import shutil
import zipfile

ROOT = Path(__file__).resolve().parent.parent
RELEASE = ROOT / "release"
BUNDLE = RELEASE / "WitchQoL" / "script.js"
bundle_bytes = BUNDLE.read_bytes()
match = re.match(rb"/\*! WitchQoL v(\d+\.\d+\.\d+) \| bundled from src/core\.js", bundle_bytes)
assert match, "release/WitchQoL/script.js is not a formal build; run tools/build.cjs first"
version = match.group(1).decode("ascii")
stage = RELEASE / f"WitchQoL-{version}"
archive = RELEASE / f"WitchQoL-{version}.zip"

# Rebuild the whole stage from canonical sources. Never carry old files forward.
if stage.exists():
    shutil.rmtree(stage)
stage.mkdir(parents=True)

payload = {
    "mod/WitchQoL/script.js": BUNDLE,
    "install.ps1": ROOT / "installer" / "install.ps1",
    "uninstall.ps1": ROOT / "installer" / "uninstall.ps1",
    "一键安装.cmd": ROOT / "installer" / "一键安装.cmd",
    "一键卸载.cmd": ROOT / "installer" / "一键卸载.cmd",
    "README.md": ROOT / "README.md",
}
for rel, src in payload.items():
    assert src.is_file(), f"missing packaging source: {src}"
    dst = stage / rel
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src, dst)

assert (stage / "install.ps1").read_bytes().startswith(bytes([0xEF, 0xBB, 0xBF])), "install.ps1 needs UTF-8 BOM for Windows PowerShell"
assert (stage / "uninstall.ps1").read_bytes().startswith(bytes([0xEF, 0xBB, 0xBF])), "uninstall.ps1 needs UTF-8 BOM"
assert (stage / "mod/WitchQoL/script.js").read_bytes() == bundle_bytes
assert not (stage / "mod/WitchQoL/core-v020.bin").exists()
assert not any("backup" in p.name.lower() or "savedata" in p.name.lower() for p in stage.rglob("*"))

checksum_file = stage / "SHA256SUMS.txt"
payload_files = sorted(p for p in stage.rglob("*") if p.is_file() and p != checksum_file)
lines = []
for p in payload_files:
    rel = p.relative_to(stage).as_posix()
    lines.append(f"{hashlib.sha256(p.read_bytes()).hexdigest()}  {rel}")
checksum_file.write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")
files = sorted(p for p in stage.rglob("*") if p.is_file())
with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for p in files:
        z.write(p, p.relative_to(stage).as_posix())
with zipfile.ZipFile(archive, "r") as z:
    assert z.testzip() is None
    assert z.namelist() == [p.relative_to(stage).as_posix() for p in files]
    for p in files:
        rel = p.relative_to(stage).as_posix()
        raw = p.read_bytes()
        assert z.read(rel) == raw, rel
        print(f"{hashlib.sha256(raw).hexdigest()}  {rel}  ({len(raw)} bytes)")
for line in checksum_file.read_text(encoding="utf-8").splitlines():
    digest, rel = line.split("  ", 1)
    raw = (stage / rel).read_bytes()
    assert hashlib.sha256(raw).hexdigest() == digest, rel
print(f"version={version}")
print(f"archive={archive} bytes={archive.stat().st_size} sha256={hashlib.sha256(archive.read_bytes()).hexdigest()}")
print(f"verified {len(files)} archive members and {len(payload_files)} checksums")
