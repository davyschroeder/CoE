# Lossless artwork packaging.

## Historical verification after the R7 art update.

R7 replaces the floor painting with `terrain-materials-v2.webp`; it is not pixel-identical to the former floor. This report remains the verified record of R4 at `5d8875e`. To reproduce the complete twenty-sheet R4 conversion after R7, use the existing `encode --output-root ../r4-art-staging --report ../r4-art-staging/report.json` command, which also verifies every decoded pixel, or `verify --output-root` pointing to an R4 checkout/staging directory. Bare `verify` against an R7 checkout cannot pass because the original floor is intentionally absent. The tool does not skip it or weaken the comparison. The new generated PNG-to-WebP equality and current payload are documented separately in [LANDSCAPE_UPDATE.md](LANDSCAPE_UPDATE.md).

## Source and outcome.

This R4 maintenance change starts from `038c650a37289a3947d12957ee59c42ff95b72e1` on `chatgpt/atmosphere-and-idle`. It replaces all 20 public PNG atlases with same-stem lossless WebP files. The artwork, dimensions, sheet layout, alpha, portraits, identity mappings and crop coordinates are preserved exactly. No new artwork was generated for this conversion.

The public atlas payload falls from **48,044,553 bytes to 32,376,636 bytes**, saving **15,667,917 bytes (32.61%)**. The resulting total is **32.38 MB / 30.88 MiB** before archive compression. This is a raw asset total, not a claim that the full update fits a 30 MB download. Every individual WebP is below 2.48 MB. The source PNGs remain recoverable from the base Git revision; shipping both formats would undo the packaging benefit, so the PNG working copies are removed.

The six dedicated companion WebP portraits and two larger WebP illustrations in `src/assets/visuals` are unchanged. The small bundled `grain.png` texture is also unchanged. No npm dependencies or game rules were changed for this conversion.

## Exact verification.

Encoding used Pillow 13.0.0 with libwebp 1.6.0 and `lossless=True, quality=100, method=6, exact=True`. In this lossless mode, quality controls encoding effort; it does not permit image degradation. The `exact` option preserves RGB values even beneath fully transparent pixels. No resizing, cropping, palette reduction, quantization or near-lossless mode was used. The input atlases have no ICC, EXIF or XMP metadata; the reproduction tool nevertheless forwards those fields when present.

For every file, verification compares dimensions and the complete decoded RGBA byte sequence against the original PNG blob from the stated Git revision. All **31,463,814 pixels / 125,855,256 RGBA bytes** match, with zero differing bytes. Each installed file was verified again after copying from staging, before its original PNG working copy was removed. The recovered conversion after the workspace reset reproduced the same encoded sizes and again passed the complete comparison.

Decoded canvas memory requirements do not shrink: the images retain their dimensions and pixel data. The improvement is smaller packaged and transferred artwork. Lazy loading, cache invalidation, failure fallbacks and animation behavior are preserved by the format change.

## Exact added and removed asset paths.

Each row is one removed PNG and one added WebP with the same decoded image.

| Removed PNG path | Added WebP path | Dimensions | PNG bytes | WebP bytes | Saving |
|---|---|---:|---:|---:|---:|
| `public/art/civilians.png` | `public/art/civilians.webp` | 1246 × 1263 | 1,818,367 | 1,230,636 | 32.32% |
| `public/art/directional/civilians-a.png` | `public/art/directional/civilians-a.webp` | 1774 × 887 | 1,923,343 | 1,300,654 | 32.38% |
| `public/art/directional/civilians-b.png` | `public/art/directional/civilians-b.webp` | 1774 × 887 | 1,886,068 | 1,270,384 | 32.64% |
| `public/art/directional/civilians-c.png` | `public/art/directional/civilians-c.webp` | 1774 × 887 | 1,359,026 | 922,072 | 32.15% |
| `public/art/directional/companions-a.png` | `public/art/directional/companions-a.webp` | 1774 × 887 | 2,331,115 | 1,405,054 | 39.73% |
| `public/art/directional/companions-b.png` | `public/art/directional/companions-b.webp` | 1774 × 887 | 1,825,760 | 1,212,818 | 33.57% |
| `public/art/directional/companions-c.png` | `public/art/directional/companions-c.webp` | 1774 × 887 | 2,066,710 | 1,323,992 | 35.94% |
| `public/art/directional/heroes-a.png` | `public/art/directional/heroes-a.webp` | 1774 × 887 | 1,868,394 | 1,270,982 | 31.97% |
| `public/art/directional/heroes-b.png` | `public/art/directional/heroes-b.webp` | 1774 × 887 | 2,731,980 | 1,663,308 | 39.12% |
| `public/art/directional/monsters-a.png` | `public/art/directional/monsters-a.webp` | 1774 × 887 | 1,960,935 | 1,320,056 | 32.68% |
| `public/art/directional/monsters-b.png` | `public/art/directional/monsters-b.webp` | 1774 × 887 | 2,517,890 | 1,651,680 | 34.40% |
| `public/art/environment.png` | `public/art/environment.webp` | 1254 × 1254 | 1,991,565 | 1,317,518 | 33.85% |
| `public/art/hero-portraits.png` | `public/art/hero-portraits.webp` | 1448 × 1086 | 3,407,338 | 2,472,954 | 27.42% |
| `public/art/materials.png` | `public/art/materials.webp` | 1254 × 1254 | 3,511,455 | 2,224,658 | 36.65% |
| `public/art/miniatures.png` | `public/art/miniatures.webp` | 1448 × 1086 | 2,777,522 | 1,891,568 | 31.90% |
| `public/art/npc-portraits-a.png` | `public/art/npc-portraits-a.webp` | 1448 × 1086 | 3,294,788 | 2,398,702 | 27.20% |
| `public/art/npc-portraits-b.png` | `public/art/npc-portraits-b.webp` | 1448 × 1086 | 3,018,540 | 2,179,096 | 27.81% |
| `public/art/props.png` | `public/art/props.webp` | 1774 × 887 | 1,714,968 | 1,217,930 | 28.98% |
| `public/art/story-portraits.png` | `public/art/story-portraits.webp` | 1774 × 887 | 2,697,649 | 1,831,270 | 32.12% |
| `public/art/terrain-materials.png` | `public/art/terrain-materials.webp` | 1254 × 1254 | 3,341,140 | 2,271,304 | 32.02% |

## Runtime integration.

The portrait catalog now selects the WebP portrait sheets. Material loaders request `materials.webp` and `terrain-materials.webp`; the directional loader requests `directional/<sheet>.webp`. The scenery loader requests `environment.webp`, and the isometric atlas helper requests the same-stem WebP for its prop sheets. Existing `import.meta.env.BASE_URL` handling remains intact, including deployment below a URL subdirectory. Existing bundled WebP imports are unchanged.

No appearance mapping, sheet row or column, sampling inset, baseline, token size, animation duration or engine behavior changes as part of this conversion. The three existing asset-loader test files only change their expected filename suffix. The new package tests verify the complete atlas inventory, public portrait URL resolution and the absence of removed PNG requests from dynamic loaders.

Owned text changes for R4 are:

- `src/ui/portraits.ts`: five public portrait sheet suffixes.
- `src/ui/render/materials.ts`: the two material sheet URL suffixes.
- `src/ui/render/directionalMiniatures.ts`: the directional sheet URL suffix.
- `tests/materials.test.ts`, `tests/terrainMaterials.test.ts` and `tests/directionalMiniatures.test.ts`: matching WebP URL expectations.
- `tests/artAssets.test.ts`: package inventory and runtime path regressions.
- `tools/optimize-art.py`: reproducible staging and complete RGBA verification.
- `docs/ART_OPTIMIZATION.md`: this conversion record.

The coordinated environment and isometric URL replacements are contained in `src/ui/render/environment.ts` and `src/ui/render/isometric.ts`, alongside those modules' separately owned atmosphere work.

## Reproduction.

The maintenance tool needs Python 3 and Pillow with WebP support. These are not game runtime or npm dependencies. It reads the original PNGs directly from Git, so the base revision must be available in the local repository even after the PNGs have been removed from the working tree.

Verify the installed WebPs against the original PNG blobs:

```bash
python3 tools/optimize-art.py verify --report ../art-verification.json
```

Regenerate into a separate staging directory:

```bash
python3 tools/optimize-art.py encode --output-root ../art-staging --report ../art-staging/report.json
```

Encoding requires a staging root and does not delete original files or encode over the project root. Review and verify staged output before replacing packaged assets. The JSON report records each source and target path, dimensions, encoded sizes, source/target SHA-256, decoded RGBA SHA-256 and the number of compared bytes. A different codec version may produce different encoded bytes; complete decoded RGBA equality is the required invariant.

## Verification status.

- Staged and installed conversion: all 20 atlases pass complete dimension and decoded RGBA comparison against the exact base Git blobs.
- Focused package and loader checks: all 26 tests pass across `artAssets`, `materials`, `terrainMaterials`, `directionalMiniatures` and `visuals` (5 files).
- TypeScript check: `npx tsc --noEmit` exits successfully after restoration.
- Full suite, production build, browser review and publication status are recorded separately by the task owner in the latest `HANDOFF.md`; this document does not claim remote CI or publication results.
