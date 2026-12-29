#!/usr/bin/env python3
"""Rebuild and verify the standalone WitchPace release from formal inputs.

Run after tools/build.cjs has produced release/WitchPace/script.js:
    <bundled-python> tools/package-release.py

Outputs:
    release/WitchPace-<version>/   clean allowlisted payload + SHA256SUMS.txt
    release/WitchPace-<version>.zip

Only the seven documented members are staged or archived. Backups, saves,
diagnostic captures, OCR dependencies and knowledge/research files are never
inputs. All output is rebuilt from scratch and checked byte-for-byte.
"""
from __future__ import annotations

import hashlib
import os
from pathlib import Path
import re
import shutil
import tempfile
import zipfile
import zlib

ROOT = Path(__file__).resolve().parent.parent
MOD = "WitchPace"
SEMVER = r"\d+\.\d+\.\d+"
PS_BOM = b"\xef\xbb\xbf"
CHECKSUM_NAME = "SHA256SUMS.txt"
PAYLOAD_SOURCES = (
    ("mod/WitchPace/script.js", "release/WitchPace/script.js"),
    ("install.ps1", "installer/install.ps1"),
    ("uninstall.ps1", "installer/uninstall.ps1"),
    ("一键安装.cmd", "installer/一键安装.cmd"),
    ("一键卸载.cmd", "installer/一键卸载.cmd"),
    ("README.md", "README.md"),
)
ALL_FILES = tuple(sorted([member for member, _ in PAYLOAD_SOURCES] + [CHECKSUM_NAME]))
FORBIDDEN_PARTS = frozenset({
    "diagnostics", "diagnostic", "savedata", "backup", "backups",
    "ocr-deps", "ocr_deps", "knowledge",
})


class PackagingError(RuntimeError):
    """A release input or output failed a required packaging check."""


def check(condition, message):
    if not condition:
        raise PackagingError(message)


def sha256(raw):
    return hashlib.sha256(raw).hexdigest()


def _one_version(text, pattern, what):
    matches = re.findall(pattern, text, flags=re.MULTILINE)
    check(len(matches) == 1, f"{what}: expected exactly one version declaration, found {len(matches)}")
    return matches[0]


def _formal_header(raw):
    """Return the version from the required first line of a formal bundle."""
    check(raw.startswith(b"/*! WitchPace v"), "bundle must start with the formal WitchPace banner")
    first, newline, rest = raw.partition(b"\n")
    check(newline == b"\n" and rest, "bundle lacks content after its formal header line")
    if first.endswith(b"\r"):
        first = first[:-1]
    check(len(first) <= 1024, "bundle header line is implausibly long")
    found = re.fullmatch(rb"/\*! WitchPace v(" + SEMVER.encode("ascii") + rb") \| [\x20-\x7e]+\*/", first)
    check(found is not None, "bundle header is not the formal '/*! WitchPace vX.Y.Z | ... */' build banner")
    try:
        raw.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise PackagingError(f"bundle is not valid UTF-8: {exc}") from exc
    check(b"\x00" not in raw, "bundle contains NUL bytes")
    return found.group(1).decode("ascii")


def _load_inputs(root):
    source_bytes = {}
    for member, relative in PAYLOAD_SOURCES:
        source = root / relative
        check(source.is_file(), f"missing packaging source: {source}")
        raw = source.read_bytes()
        check(raw, f"empty packaging source: {source}")
        source_bytes[member] = raw

    bundle = source_bytes["mod/WitchPace/script.js"]
    version = _formal_header(bundle)

    install_bytes = source_bytes["install.ps1"]
    uninstall_bytes = source_bytes["uninstall.ps1"]
    for label, raw in (("install.ps1", install_bytes), ("uninstall.ps1", uninstall_bytes)):
        check(raw.startswith(PS_BOM), f"{label} must start with UTF-8 BOM EF BB BF")
        try:
            raw.decode("utf-8-sig")
        except UnicodeDecodeError as exc:
            raise PackagingError(f"{label} is not valid UTF-8 with BOM: {exc}") from exc
        check(b"\x00" not in raw, f"{label} contains NUL bytes")

    install_text = install_bytes.decode("utf-8-sig")
    expected = _one_version(install_text, r"^\$ExpectedVersion\s*=\s*'(" + SEMVER + r")'\s*$", "install.ps1")
    check(expected == version, f"install.ps1 expects v{expected}, but formal bundle is v{version}")
    check("'cesghi-Game'" in install_text, "install.ps1 lacks the game package identity check")
    uninstall_text = uninstall_bytes.decode("utf-8-sig")
    check("'cesghi-Game'" in uninstall_text, "uninstall.ps1 lacks the game package identity check")
    check("-PurgeData" in uninstall_text and "witchpace" in uninstall_text, "uninstall.ps1 lacks state-retention/purge contract")

    for label in ("一键安装.cmd", "一键卸载.cmd"):
        try:
            text = source_bytes[label].decode("ascii")
        except UnicodeDecodeError as exc:
            raise PackagingError(f"{label} must stay ASCII so cmd.exe code pages cannot corrupt its commands") from exc
        check("powershell.exe" in text and "WITCHPACE_RC" in text and "WITCHPACE_NO_PAUSE" in text, f"{label} is not the expected one-click wrapper")

    try:
        readme = source_bytes["README.md"].decode("utf-8")
    except UnicodeDecodeError as exc:
        raise PackagingError(f"README.md is not valid UTF-8: {exc}") from exc
    check(b"\x00" not in source_bytes["README.md"], "README.md contains NUL bytes")
    check(f"WitchPace v{version}" in readme, f"README.md does not identify WitchPace v{version}")
    return version, source_bytes


def _write_stage(stage, payload):
    for member in sorted(payload):
        parts = [part.casefold() for part in Path(member).parts]
        check(not any(part in FORBIDDEN_PARTS for part in parts), f"forbidden payload path: {member}")
        check(".." not in parts and not Path(member).is_absolute(), f"unsafe payload path: {member}")
        target = stage.joinpath(*Path(member).parts)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(payload[member])
    lines = [f"{sha256(payload[member])}  {member}" for member in sorted(payload)]
    (stage / CHECKSUM_NAME).write_bytes(("\n".join(lines) + "\n").encode("utf-8"))


def _verify_stage(stage, version, payload):
    check(stage.is_dir() and not stage.is_symlink(), f"stage is not a plain directory: {stage}")
    actual = sorted(path.relative_to(stage).as_posix() for path in stage.rglob("*") if path.is_file())
    check(actual == list(ALL_FILES), f"unexpected staged members: {actual!r}")
    directories = sorted(path.relative_to(stage).as_posix() for path in stage.rglob("*") if path.is_dir())
    check(directories == ["mod", "mod/WitchPace"], f"unexpected staged directories: {directories!r}")
    for relative in actual:
        folded = [part.casefold() for part in Path(relative).parts]
        check(not any(part in FORBIDDEN_PARTS for part in folded), f"forbidden staged path: {relative}")
        if relative == CHECKSUM_NAME:
            continue
        check(relative in payload, f"unexpected staged payload file: {relative}")
        check((stage / relative).read_bytes() == payload[relative], f"staged bytes differ from canonical input: {relative}")
    check(_formal_header(payload["mod/WitchPace/script.js"]) == version, "staged script header changed")
    for label in ("install.ps1", "uninstall.ps1"):
        check(payload[label].startswith(PS_BOM), f"staged {label} lost its UTF-8 BOM")
        check((stage / label).read_bytes().startswith(PS_BOM), f"staged {label} lost its UTF-8 BOM on disk")

    checksum_text = (stage / CHECKSUM_NAME).read_bytes()
    check(not checksum_text.startswith(PS_BOM), "SHA256SUMS.txt must not carry a BOM")
    check(checksum_text.endswith(b"\n") and b"\r" not in checksum_text, "SHA256SUMS.txt must use LF line endings")
    rows = checksum_text.decode("utf-8").splitlines()
    expected_names = sorted(payload)
    check(len(rows) == len(expected_names), "SHA256SUMS.txt has the wrong number of rows")
    names = []
    for row in rows:
        check(re.fullmatch(r"[0-9a-f]{64}  [^\r\n]+", row) is not None, f"malformed checksum row: {row!r}")
        digest, relative = row.split("  ", 1)
        names.append(relative)
        check(relative in payload, f"checksum names an unexpected file: {relative}")
        check(sha256((stage / relative).read_bytes()) == digest, f"checksum mismatch: {relative}")
    check(names == expected_names, "checksum rows are not sorted and complete")


def _write_and_verify_archive(archive_tmp, stage, payload):
    with zipfile.ZipFile(archive_tmp, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for relative in ALL_FILES:
            archive.write(stage / relative, arcname=relative)
    check_archive(archive_tmp, stage, payload)


def check_archive(archive_path, stage, payload):
    with zipfile.ZipFile(archive_path, "r") as archive:
        check(archive.testzip() is None, "archive CRC self-test failed")
        infos = archive.infolist()
        names = [info.filename for info in infos]
        check(names == list(ALL_FILES), f"archive members differ from the allowlist: {names!r}")
        check(not archive.comment, "archive has an unexpected trailing comment")
        for info in infos:
            relative = info.filename
            check(not info.is_dir(), f"archive contains a directory entry: {relative}")
            check(info.flag_bits & 0x1 == 0, f"archive member is encrypted: {relative}")
            raw = archive.read(info)  # zipfile checks CRC while reading; verify explicitly as well
            check(info.CRC == (zlib.crc32(raw) & 0xFFFFFFFF), f"CRC differs from zip metadata: {relative}")
            check(info.file_size == len(raw), f"uncompressed size differs from zip metadata: {relative}")
            expected = (stage / relative).read_bytes()
            if relative in payload:
                check(expected == payload[relative], f"staged bytes differ from payload: {relative}")
            check(raw == expected, f"archive differs from staged file: {relative}")
            folded = [part.casefold() for part in Path(relative).parts]
            check(not any(part in FORBIDDEN_PARTS for part in folded), f"forbidden archive member: {relative}")


def package_release(root=ROOT):
    root = Path(root).resolve()
    release = root / "release"
    version, payload = _load_inputs(root)
    stage = release / f"WitchPace-{version}"
    archive = release / f"WitchPace-{version}.zip"
    release.mkdir(parents=True, exist_ok=True)
    stage_tmp = Path(tempfile.mkdtemp(prefix=f".WitchPace-{version}-stage-", dir=release))
    fd, archive_tmp_name = tempfile.mkstemp(prefix=f".WitchPace-{version}-archive-", suffix=".zip", dir=release)
    os.close(fd)
    archive_tmp = Path(archive_tmp_name)
    try:
        _write_stage(stage_tmp, payload)
        _verify_stage(stage_tmp, version, payload)
        archive_tmp.unlink()
        _write_and_verify_archive(archive_tmp, stage_tmp, payload)

        if stage.exists():
            check(stage.is_dir() and not stage.is_symlink(), f"refusing to replace non-directory stage: {stage}")
            shutil.rmtree(stage)
        if archive.exists():
            check(archive.is_file() and not archive.is_symlink(), f"refusing to replace non-file archive: {archive}")
            archive.unlink()
        os.replace(stage_tmp, stage)
        os.replace(archive_tmp, archive)
    finally:
        if stage_tmp.exists():
            shutil.rmtree(stage_tmp, ignore_errors=True)
        if archive_tmp.exists():
            archive_tmp.unlink()

    _verify_stage(stage, version, payload)
    check_archive(archive, stage, payload)
    archive_bytes = archive.read_bytes()
    summary = {
        "version": version, "stage": stage, "archive": archive,
        "archive_bytes": len(archive_bytes), "archive_sha256": sha256(archive_bytes),
        "members": len(ALL_FILES), "checksums": len(payload),
    }
    print(f"version={version}")
    for relative in ALL_FILES:
        raw = (stage / relative).read_bytes()
        print(f"{sha256(raw)}  {relative}  ({len(raw)} bytes)")
    print(f"stage={stage}")
    print(f"archive={archive} bytes={summary['archive_bytes']} sha256={summary['archive_sha256']}")
    print(f"verified {summary['members']} archive members and {summary['checksums']} checksums; CRC and byte equality OK")
    return summary


if __name__ == "__main__":
    try:
        package_release()
    except PackagingError as exc:
        raise SystemExit(f"packaging failed: {exc}") from exc
