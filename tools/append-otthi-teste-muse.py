#!/usr/bin/env python3
"""Mount the fix/otthi-multiplayer-teste-muse candidate as /teste-muse/.

Usage: append-otthi-teste-muse.py <candidate-checkout> <stable-pages-dir>
The candidate build must be 705.28.53-teste-muse.1 (test room + storage
namespace isolated in code). Stable package and game sources on main are
untouched; only the candidate checkout's packaging parameters change.
"""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

root = Path(sys.argv[1]).resolve()
stable = Path(sys.argv[2]).resolve()
assert os.environ.get('GITHUB_REPOSITORY') == 'tsvalencio-IA/ConsoleGames-Preview'
head = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=root, text=True).strip()
expected = os.environ.get('OT_TESTE_MUSE_SHA', head)
assert head == expected, f'candidate HEAD {head} != expected {expected}'
assert json.loads((stable / 'preview-release.json').read_text())['build'] == '705.28.53-camera-multiplayer'
mount = '/ConsoleGames-Preview/teste-muse/'
prefix = 'consolegames-teste-muse:'
for name in ('tools/build-github-pages-preview.py', 'tools/pages-preview-isolation.js'):
    file = root / name
    text = file.read_text()
    assert '/ConsoleGames-Preview/' in text and 'consolegames-preview:' in text
    file.write_text(text.replace('/ConsoleGames-Preview/', mount).replace('consolegames-preview:', prefix))
env = dict(os.environ, OT_PAGES_FIREBASE='enabled')
subprocess.run([sys.executable, str(root / 'tools/build-github-pages-preview.py')], cwd=root, env=env, check=True)
prepared = root / '_pages_preview'
metadata = json.loads((prepared / 'preview-release.json').read_text())
assert metadata['build'] == '705.28.53-teste-muse.1', metadata
assert metadata['storagePrefix'] == prefix and metadata['firebase'] == 'enabled'
world = prepared / 'games/otthi'
release = json.loads((world / 'release-manifest.json').read_text())
for name, digest in release['files'].items():
    assert hashlib.sha256((world / name).read_bytes()).hexdigest() == digest, name
target = stable / 'teste-muse'
assert not target.exists()
shutil.copytree(prepared, target)
print('Isolated teste-muse playtest:', mount, 'commit:', head, 'hashes:', len(release['files']))
