#!/usr/bin/env python3
"""Rebuild the pinned, same-origin Vosk assets used by Shadow Storm.

Only public upstream software/model files are downloaded. Audio never enters
this script. Use --cache /private/tmp to reuse the initial verified downloads.
"""
import argparse
import base64
import gzip
import hashlib
import io
import json
from pathlib import Path
import re
import tarfile
import tempfile
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parent.parent
PACKAGE_URL = 'https://registry.npmjs.org/vosk-browser/-/vosk-browser-0.0.8.tgz'
PACKAGE_SHA = 'fd16fc7e64c935d7a79cf07c8f67d84232b6485376a59144af8a234979a9a4b4'
MODEL_URL = 'https://alphacephei.com/vosk/models/vosk-model-small-en-us-0.15.zip'
MODEL_SHA = '30f26242c4eb449f948e42cb302dd7a686cb29a3423a8367f99ff41780942498'
LICENSE_URL = 'https://www.apache.org/licenses/LICENSE-2.0.txt'
LICENSE_SHA = 'cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30'
NOTICE_URL = 'https://raw.githubusercontent.com/ccoreilly/vosk-browser/adf09505c686e1be31dd3bcf1e1ab7604c27b4b9/NOTICE'
NOTICE_SHA = '31dac6be41950e1c649686f51a1fe1b47c9cdcd993def80bd104f85df2badd5c'
PART_BYTES = 20 * 1024 * 1024


def sha(data):
    return hashlib.sha256(data).hexdigest()


def get(cache, filename, url, expected):
    path = cache / filename
    if not path.exists():
        print('Downloading', url)
        urllib.request.urlretrieve(url, path)
    data = path.read_bytes()
    if sha(data) != expected:
        raise ValueError('Checksum mismatch: ' + str(path))
    return data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', type=Path, default=Path(tempfile.gettempdir()) / 'shadow-storm-voice-downloads')
    parser.add_argument('--output', type=Path, default=ROOT / 'public/shadow-storm/vendor/voice')
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    args.output.mkdir(parents=True, exist_ok=True)
    package = get(args.cache, 'shadow-vosk-browser-0.0.8.tgz', PACKAGE_URL, PACKAGE_SHA)
    model = get(args.cache, 'shadow-vosk-model-en-us.zip', MODEL_URL, MODEL_SHA)
    license_text = get(args.cache, 'shadow-vosk-model-LICENSE', LICENSE_URL, LICENSE_SHA)
    upstream_notice = get(args.cache, 'shadow-vosk-upstream-NOTICE', NOTICE_URL, NOTICE_SHA)

    with tarfile.open(fileobj=io.BytesIO(package), mode='r:gz') as archive:
        library = archive.extractfile('package/dist/vosk.js').read().decode('utf-8')
    # Vosk upstream caches extracted models under the URL. Blob URLs are random,
    # so pin its cache directory to this exact checked model, avoiding an extra
    # 70 MB IndexedDB extraction on every page load. No inference is changed.
    encoded_worker = max(re.findall(r'[A-Za-z0-9+/=]{200,}', library), key=len)
    worker = base64.b64decode(encoded_worker).decode('utf-8')
    before = 'const modelPath = storagePath + "/" + modelUrl.replace(/[\\W]/g, "_");'
    after = 'const modelPath = storagePath + "/" + (modelUrl.startsWith("blob:") ? "shadow-storm-en-us-015-v2-30f26242" : modelUrl.replace(/[\\W]/g, "_"));'
    if worker.count(before) != 1:
        raise ValueError('Pinned Vosk worker structure changed')
    worker = worker.replace(before, after)
    # Native extractor and IndexedDB failures may reject with strings.
    # Preserve that message instead of forwarding undefined to the UI.
    worker = worker.replace('error: error.message', 'error: error?.message || String(error)')
    # Embedded browsers can expose IndexedDB but reject its use from a worker.
    # IDBFS still provides an in-memory filesystem: optional persistence must not
    # prevent recognition. Keep ordinary model URL failure behavior unchanged.
    for direction in ('true', 'false'):
        old_sync = 'return this.Vosk.syncFilesystem(' + direction + ');'
        new_sync = ('return this.Vosk.syncFilesystem(' + direction + ').catch((error) => {'
                    ' if (!modelUrl.startsWith("blob:")) throw error;'
                    ' this.logger.warn("Voice cache unavailable; using memory only."); });')
        if worker.count(old_sync) != 1:
            raise ValueError('Pinned Vosk filesystem structure changed')
        worker = worker.replace(old_sync, new_sync)
    library = library.replace(encoded_worker, base64.b64encode(worker.encode()).decode())
    library = '// Shadow Storm modifications: stable cache path, optional memory-only persistence, and string-error forwarding; upstream inference is unchanged.\n' + library
    (args.output / 'vosk.js').write_text(library)
    (args.output / 'worker-cache.patch').write_text(
        '--- vosk-browser@0.0.8/lib/src/worker.ts\n'
        '+++ Shadow Storm (worker encoded inside vosk.js)\n'
        '@@ model storage path @@\n-' + before + '\n+' + after + '\n'
        '@@ native error forwarding (five occurrences) @@\n'
        '-error: error.message\n+error: error?.message || String(error)\n'
        '@@ optional blob model cache, true and false directions @@\n'
        '-return this.Vosk.syncFilesystem(DIRECTION);\n'
        '+return this.Vosk.syncFilesystem(DIRECTION).catch((error) => { if (!modelUrl.startsWith("blob:")) throw error; this.logger.warn("Voice cache unavailable; using memory only."); });\n')

    tar_bytes = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(model)) as source:
        with tarfile.open(fileobj=tar_bytes, mode='w', format=tarfile.USTAR_FORMAT) as target:
            # libarchive in the pinned WASM build creates implicit parent
            # directories with mode 000. Explicit searchable directories MUST
            # precede the files, otherwise native Vosk stat() cannot reach them.
            directories = {'model'}
            for name in source.namelist():
                relative = name.split('/', 1)[1]
                if not relative:
                    continue
                path = Path('model') / relative
                if name.endswith('/'):
                    directories.add(path.as_posix())
                for parent in path.parents:
                    if parent.as_posix() != '.':
                        directories.add(parent.as_posix())
            for directory in sorted(directories, key=lambda item: (item.count('/'), item)):
                info = tarfile.TarInfo(directory + '/')
                info.type, info.mode, info.mtime = tarfile.DIRTYPE, 0o755, 0
                info.uid, info.gid, info.uname, info.gname = 0, 0, '', ''
                target.addfile(info)
            for name in sorted(source.namelist()):
                if name.endswith('/'):
                    continue
                relative = name.split('/', 1)[1]
                if not relative or '..' in Path(relative).parts:
                    raise ValueError('Unexpected model entry')
                contents = source.read(name)
                info = tarfile.TarInfo('model/' + relative)
                info.size, info.mtime, info.mode = len(contents), 0, 0o644
                info.uid, info.gid, info.uname, info.gname = 0, 0, '', ''
                target.addfile(info, io.BytesIO(contents))
    compressed = gzip.compress(tar_bytes.getvalue(), compresslevel=9, mtime=0)
    parts = []
    for index, offset in enumerate(range(0, len(compressed), PART_BYTES)):
        data = compressed[offset:offset + PART_BYTES]
        filename = f'model-{index:02d}.bin'
        (args.output / filename).write_bytes(data)
        parts.append({'file': filename, 'bytes': len(data), 'sha256': sha(data)})
    manifest = {
        'model': 'vosk-model-small-en-us-0.15',
        'source': MODEL_URL,
        'sourceZipSha256': MODEL_SHA,
        'license': 'Apache-2.0',
        'library': {'name': 'vosk-browser', 'version': '0.0.8', 'source': PACKAGE_URL, 'sourceSha256': PACKAGE_SHA, 'file': 'vosk.js', 'sha256': sha(library.encode())},
        'archiveFormat': 'tar.gz', 'archiveRoot': 'model',
        'totalBytes': len(compressed), 'sha256': sha(compressed), 'parts': parts,
    }
    (args.output / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    (args.output / 'APACHE-2.0.txt').write_bytes(license_text)
    (args.output / 'UPSTREAM-NOTICE.txt').write_bytes(upstream_notice)
    (args.output / 'NOTICE.txt').write_text(
        'Vosk Browser 0.0.8, Ciaran O\'Reilly / Vosk Browser contributors.\n'
        'https://github.com/ccoreilly/vosk-browser\n'
        'Distributed under Apache License 2.0 (package metadata).\n\n'
        'Vosk small English US model 0.15, Copyright 2020 Alpha Cephei Inc.\n'
        'https://alphacephei.com/vosk/models\n'
        'Distributed under Apache License 2.0 (official model registry).\n\n'
        'Shadow Storm modifies only the browser worker model-cache directory\n'
        'to use a stable key for this exact model, optional memory-only cache,\n'
        'and string-error forwarding;\n'
        'inference code and model\n'
        'parameters are unchanged. The original zip is deterministically\n'
        'repacked as a gzip tar archive, then split into <=20 MiB files.\n'
        'All embedded third-party license notices remain in vosk.js.\n')
    (args.output / 'README.md').write_text(
        '# Local voice assets\n\n'
        'Pinned Vosk Browser 0.0.8 and Alpha Cephei small English US 0.15.\n'
        'Load `vosk.js` as a classic script to expose `window.Vosk`. Fetch\n'
        '`manifest.json`, concatenate its `parts` in order, verify SHA-256,\n'
        'and pass a Blob URL for the resulting gzip archive to `Vosk.Model`.\n'
        'The tar extractor strips the first `model/` path component.\n\n'
        'Model loading does not require a speech-service connection. Audio\n'
        'recognition runs in a local Web Worker; nothing uploads recordings.\n'
        'The app still needs normal microphone permission. The first load\n'
        'downloads approximately 45 MB of library and model assets.\n\n'
        'Use `new Vosk.Model(blobUrl, -1)`, listen to `load` and `error`, then\n'
        '`new model.KaldiRecognizer(audioContext.sampleRate, grammarJSON)`.\n'
        'The upstream `createModel()` helper misses error rejection; use an\n'
        'explicit error handler and timeout. Keep the model between commands.\n'
        'Call `recognizer.remove()` and stop media tracks on microphone-off.\n\n'
        'Rebuild with `python3 scripts/prepare-shadow-storm-voice.py` from the\n'
        'repository root. Sources are checksum-verified before packaging.\n')
    print(json.dumps({'output': str(args.output), 'totalBytes': len(compressed), 'parts': parts}, indent=2))


if __name__ == '__main__':
    main()
