# Photo tools (Python, optional)

The app does not need Python. These scripts make the photos the site serves, and run in the local environment
`.cache/venv-sr` (Pillow, PyTorch and ONNX Runtime for the upscalers).

| Script | npm | What it does |
| --- | --- | --- |
| `upscale_photos.py` | — | Sharpens the site photos 4× with Real-ESRGAN and writes them at 900 / 1600 / 2400 / 3200 px (`src/assets/images/`) |
| `enhance_public_gallery.py` | — | Rebuilds the 10 public-home gallery photos with the shipped Real-ESRGAN ONNX model at high WebP quality; source images are preserved in `public_gallery_sources/` |
| `nasa_images.py` | `npm run photos:nasa` | Photographs of Bangladesh from the NASA Image and Video Library, with credits (`src/assets/images/nasa/`, `src/data/media/nasa_images.json`) |
| `readme_screens.mjs` | `npm run photos:readme` | Node, not Python: one picture of every panel of the live site for the README (`docs/screenshots/app/`) |

    python3 -m venv .cache/venv-sr && .cache/venv-sr/bin/pip install -r scripts/photos/requirements.txt
