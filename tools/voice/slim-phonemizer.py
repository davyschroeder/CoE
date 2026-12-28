#!/usr/bin/env python3
"""Build the vendored Piper phonemizer from @diffusionstudio/piper-wasm@1.0.0 (MIT).

Keeps only the English part of the espeak-ng data (about 1 MB instead of 18 MB) and turns the
Emscripten loader into an ES module. Usage:
  npm pack @diffusionstudio/piper-wasm@1.0.0 && tar xzf diffusionstudio-piper-wasm-1.0.0.tgz
  python3 tools/voice/slim-phonemizer.py package/build src/audio/voice/vendor
"""
import json, re, shutil, sys
from pathlib import Path

src, out = Path(sys.argv[1]), Path(sys.argv[2])
js = (src / 'piper_phonemize.js').read_text()
data = (src / 'piper_phonemize.data').read_bytes()
m = re.search(r'loadPackage\((\{"files":.*?"remote_package_size":\s*\d+\})\)', js, re.S)
manifest = json.loads(m.group(1))
keep = [f for f in manifest['files'] if not f['filename'].endswith('_dict') or f['filename'].endswith('/en_dict')]
keep = [f for f in keep if '/mbrola_ph/' not in f['filename']]
blob, files = bytearray(), []
for f in keep:
    part = data[f['start']:f['end']]
    files.append({**f, 'start': len(blob), 'end': len(blob) + len(part)})
    blob += part
manifest = {**manifest, 'files': files, 'remote_package_size': len(blob)}
js = js[:m.start(1)] + json.dumps(manifest, separators=(',', ':')) + js[m.end(1):]
js = re.sub(r"if \(typeof exports === 'object'.*\Z", '', js, flags=re.S)
js = '// @ts-nocheck\n/* Piper phonemizer (espeak-ng) from @diffusionstudio/piper-wasm 1.0.0, MIT licence; English data only. */\n' + js + '\nexport { createPiperPhonemize };\n'
out.mkdir(parents=True, exist_ok=True)
(out / 'piper_phonemize.js').write_text(js)
(out / 'piper_phonemize.data').write_bytes(bytes(blob))
shutil.copy(src / 'piper_phonemize.wasm', out / 'piper_phonemize.wasm')
print(len(files), 'files,', len(blob), 'bytes of espeak-ng data')
