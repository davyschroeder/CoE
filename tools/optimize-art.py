#!/usr/bin/env python3
"""Encode or verify the R4 atlas conversion against the original Git revision.

Requires Python 3 and Pillow with WebP support; these are maintenance tools, not
game/runtime dependencies. Encoding never deletes the original artwork.

Historical R4 tool: R7 intentionally replaces one floor sheet with new artwork.
For the original twenty-atlas comparison, use --output-root pointing to an R4
checkout or to a separate directory produced by encode. Do not compare the new
R7 painting to the old floor or silently exclude it from the R4 verification.
"""

from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
from io import BytesIO
import json
from pathlib import Path
import subprocess

import PIL
from PIL import Image, features


SOURCE_REF = "038c650a37289a3947d12957ee59c42ff95b72e1"
REPO = Path(__file__).resolve().parents[1]


def git(*args: str) -> bytes:
    return subprocess.run(
        ["git", "-C", str(REPO), *args], check=True, stdout=subprocess.PIPE
    ).stdout


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=("encode", "verify"))
    parser.add_argument("--source-ref", default=SOURCE_REF)
    parser.add_argument(
        "--output-root", type=Path,
        help="Root containing public/art; encode requires a separate staging directory.",
    )
    parser.add_argument("--report", type=Path, help="Optional detailed JSON verification report.")
    parser.add_argument("--workers", type=int, default=2)
    args = parser.parse_args()
    if not features.check("webp"):
        parser.error("Pillow must be built with WebP support")
    if args.mode == "encode" and args.output_root is None:
        parser.error("encode requires --output-root; do not encode over the working tree")
    output = (args.output_root or REPO).resolve()
    if args.mode == "encode" and output == REPO:
        parser.error("encode into a staging directory, verify it, then review the replacement")
    source_ref = git("rev-parse", "--verify", args.source_ref + "^{commit}").decode().strip()
    sources = sorted(
        name for name in git("ls-tree", "-r", "--name-only", source_ref, "--", "public/art").decode().splitlines()
        if name.endswith(".png")
    )
    if not sources:
        parser.error("the source revision has no public/art PNG atlases")

    def process(relative: str) -> dict:
        source = git("show", f"{source_ref}:{relative}")
        target_relative = str(Path(relative).with_suffix(".webp"))
        target = output / target_relative
        with Image.open(BytesIO(source)) as original:
            if args.mode == "encode":
                target.parent.mkdir(parents=True, exist_ok=True)
                # exact preserves RGB even beneath zero alpha. No resize, crop,
                # palette reduction, quantization or near-lossless mode is used.
                metadata = {k: original.info[k] for k in ("icc_profile", "exif", "xmp") if k in original.info}
                original.save(target, format="WEBP", lossless=True, quality=100,
                              method=6, exact=True, **metadata)
            before = original.convert("RGBA").tobytes()
            with Image.open(target) as converted:
                if converted.format != "WEBP" or converted.size != original.size:
                    raise ValueError(f"Format or dimensions differ: {relative}")
                after = converted.convert("RGBA").tobytes()
                if before != after:
                    raise ValueError(f"Decoded RGBA pixels differ: {relative}")
                width, height = original.size
        encoded = target.read_bytes()
        if len(encoded) >= len(source):
            raise ValueError(f"Conversion does not save bytes: {relative}")
        result = {
            "source": relative, "target": target_relative, "width": width, "height": height,
            "source_bytes": len(source), "target_bytes": len(encoded),
            "saved_bytes": len(source) - len(encoded),
            "source_sha256": sha256(source), "target_sha256": sha256(encoded),
            "rgba_sha256": sha256(before), "rgba_bytes_compared": len(before),
        }
        print(f"Verified {relative} -> {target_relative}: {len(source):,} -> {len(encoded):,} bytes", flush=True)
        return result

    with ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        files = list(pool.map(process, sources))
    source_bytes = sum(f["source_bytes"] for f in files)
    target_bytes = sum(f["target_bytes"] for f in files)
    report = {
        "source_ref": source_ref, "pillow": PIL.__version__, "libwebp": features.version("webp"),
        "encoding": {"lossless": True, "quality": 100, "method": 6, "exact": True},
        "file_count": len(files), "source_bytes": source_bytes, "target_bytes": target_bytes,
        "saved_bytes": source_bytes - target_bytes,
        "rgba_bytes_compared": sum(f["rgba_bytes_compared"] for f in files), "files": files,
    }
    if args.report:
        args.report.parent.mkdir(parents=True, exist_ok=True)
        args.report.write_text(json.dumps(report, indent=2) + "\n")
    print(f"All {len(files)} atlases match every decoded RGBA byte: {source_bytes:,} -> {target_bytes:,} bytes "
          f"({100 * (1 - target_bytes / source_bytes):.2f}% smaller).")


if __name__ == "__main__":
    main()
