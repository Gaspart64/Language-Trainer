from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'dist'
if OUT.exists():
    shutil.rmtree(OUT)
OUT.mkdir()
for name in ['index.html', 'manifest.webmanifest', 'service-worker.js', 'manus-routes.json']:
    shutil.copy2(ROOT / name, OUT / name)
for name in ['app', 'data', 'icons']:
    shutil.copytree(ROOT / name, OUT / name)
print(f'Built static app to {OUT}')
