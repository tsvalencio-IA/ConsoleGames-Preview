#!/usr/bin/env python3
"""Add only /teste-solo to the existing ConsoleGames-Preview Pages artifact."""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile

owner = 'tsvalencio-IA/ConsoleGames-Preview'
base_version = '705.28.53-camera-multiplayer'
solo_version = '705.28.53-solo-controles-qa1'
mount = '/ConsoleGames-Preview/teste-solo/'
namespace = 'otthi-controle-solo:'
source = Path(__file__).resolve().parents[1]
stable = Path(sys.argv[1]).resolve()
if os.environ.get('GITHUB_REPOSITORY') != owner:
    raise SystemExit('Solo packaging is restricted to the Preview repository.')
if json.loads((stable/'preview-release.json').read_text())['build'] != base_version:
    raise SystemExit('Stable baseline changed; inspect before appending the solo artifact.')
target = stable / 'teste-solo'
if target.exists():
    raise SystemExit('Safety stop: the solo path already exists.')
commit = subprocess.check_output(['git','rev-parse','HEAD'],cwd=source,text=True).strip()
release = json.loads((source/'games/otthi/VERSION.json').read_text())
if release['build'] != base_version:
    raise SystemExit('Source version does not match the tested baseline.')
files = ['games/otthi/src/modules/26-input-player-physics.js','games/otthi/src/modules/29-game-loop-controls-gamepad.js']
expected = ['49a0445e0056706878c4eb472b08976ed2abc0b7b5ebdd266e8b8b58749c8f9f','693604620738c246baba7c2f9903be28c56b183187999ecff1b95dfe22e5f512']
for name, sha in zip(files,expected):
    if hashlib.sha256(subprocess.check_output(['git','show',f'{commit}:{name}'],cwd=source)).hexdigest() != sha:
        raise SystemExit('Source drift in ' + name)

landing = """<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>OTThi World · Teste solo</title>
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<style>body{font:18px system-ui;color:#e7f4ef;background:#16221d;max-width:35rem;padding:2rem;margin:auto}a{display:inline-block;color:#00130a;background:#9feab9;padding:.8rem 1rem;border-radius:.6rem;font-weight:700}a:focus-visible{outline:3px solid white;outline-offset:4px}</style></head>
<body><h1>OTThi World: teste solo</h1>
<p>Teste dos toques rápidos. Sem conta online, Firebase ou acesso ao progresso do jogo principal.</p>
<a href="./games/otthi/">Abrir o teste solo</a>
<p>No Central, anote o FPS em Ajustes por 60 segundos. Faça 10 movimentos curtos e 10 pulos e anote quantos responderam. O teste não inclui multiplayer.</p></body></html>
"""
with tempfile.TemporaryDirectory(prefix='otthi-solo-pages-') as directory:
    checkout = Path(directory) / 'source'
    checkout.mkdir()
    selection = [
        'account-access.js','app.js','arcade','console.html','covers','escola','firebase-config.js',
        'games','icons','index.html','manifest.webmanifest','styles.css','sw.js','tools',
    ]
    proc = subprocess.Popen(['git','archive',commit,'--',*selection],cwd=source,stdout=subprocess.PIPE)
    assert proc.stdout is not None
    with tarfile.open(fileobj=proc.stdout,mode='r|') as archive:
        for entry in archive:
            if entry.name.endswith('.apk') or '/android-app/' in entry.name:
                continue
            if not (entry.isfile() or entry.isdir()):
                raise SystemExit('Unexpected archive entry: ' + entry.name)
            archive.extract(entry,checkout,filter='data')
    if proc.wait():
        raise SystemExit('Could not stage the pinned source tree.')
    subprocess.run(['git','apply','--check',str(source/'tools/otthi-qa-solo-input.patch')],cwd=checkout,check=True)
    subprocess.run(['git','apply',str(source/'tools/otthi-qa-solo-input.patch')],cwd=checkout,check=True)
    for name in ['tools/build-github-pages-preview.py','tools/pages-preview-isolation.js']:
        path = checkout/name
        text = path.read_text().replace('/ConsoleGames-Preview/',mount).replace('consolegames-preview:',namespace)
        if name.endswith('.py'):
            text, count = re.subn(r"    git_sha = subprocess\.check_output\(.*?\.strip\(\)",f"    git_sha = {commit!r}",text,count=1)
            assert count == 1
        path.write_text(text)
    for name in ['VERSION.json','index.html','sw.js','assets/js/core/runtime-config.js','src/modules/00-runtime-foundation.js']:
        path = checkout/'games/otthi'/name
        text = path.read_text().replace(base_version,solo_version)
        if name == 'index.html':
            text = text.replace('<title>OTTHI World V705</title>','<title>OTThi V705 · teste solo de controles</title>')
        path.write_text(text)
    subprocess.run(['node','--test',str(source/'games/otthi/tools/test_v705_short_foot_input.cjs')],env={**os.environ,'OTTHI_TEST_BASE':str(checkout/'games/otthi/src/modules')},check=True)
    (checkout/'index.html').write_text(landing)
    subprocess.run([sys.executable,str(checkout/'tools/build-github-pages-preview.py')],cwd=checkout,env={**os.environ,'OT_PAGES_FIREBASE':'disabled'},check=True)
    output = checkout/'_pages_preview'
    metadata = json.loads((output/'preview-release.json').read_text())
    assert metadata['build'] == solo_version and metadata['firebase'] == 'disabled'
    assert metadata['commit'] == commit and metadata['storagePrefix'] == namespace
    for path in output.rglob('firebase-config.js'):
        assert path.read_text().strip() == 'window.OTTHOS_FIREBASE_CONFIG = Object.freeze({enabled: false});'
    for page in [output/'index.html',output/'games/otthi/index.html',output/'arcade/index.html']:
        html = page.read_text()
        policy = re.search(r'http-equiv="Content-Security-Policy" content="([^"]+)"',html)[1]
        assert not any(part in policy for part in ('firebase','identitytoolkit','securetoken'))
        assert mount in html and namespace in html
    assert not list(output.rglob('*.apk'))
    subprocess.run(['node','--check',str(output/'games/otthi/app.js')],check=True)
    shutil.copytree(output,target)
    print('Solo route assembled:',mount,metadata['revision'],'Firebase disabled; stable unchanged.')
