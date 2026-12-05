"""Rebuild the public homepage gallery with the project's Real-ESRGAN model.

The preserved 1600 px WebP files in public_gallery_sources/ are the source images. The model estimates fine detail while enlarging 4×;
the 900 / 1600 / 2400 / 3200 px variants are then downsampled from that result and saved at high
WebP quality. This is a visual enhancement only; do not use the estimated pixels for measurements.

Run with the local photo environment after installing scripts/photos/requirements.txt:
    .cache/venv-sr/bin/python scripts/photos/enhance_public_gallery.py
"""
from __future__ import annotations

import argparse
import tempfile
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
IMAGES = ROOT / 'src' / 'assets' / 'images'
SOURCES = Path(__file__).resolve().parent / 'public_gallery_sources'
MODEL = ROOT / 'public' / 'models' / 'realesr-general-x4v3-dn50.onnx'
GALLERY = (
    'bullock-cart', 'rice-harvest', 'dhamrai-bridge', 'guava-boat', 'rajshahi-mango',
    'seedlings-sunrise', 'teesta-barrage', 'wetland-boardwalk', 'land-parcels-aerial',
    'satellite-patchwork',
)
WIDTHS = (900, 1600, 2400, 3200)
QUALITY = 90
HEIGHTS = {
    'bullock-cart': {900: 643, 1600: 1143, 2400: 1714, 3200: 2286},
    'rice-harvest': {900: 490, 1600: 872, 2400: 1308, 3200: 1744},
    'dhamrai-bridge': {900: 508, 1600: 903, 2400: 1354, 3200: 1806},
    'guava-boat': {900: 600, 1600: 1067, 2400: 1601, 3200: 2135},
    'rajshahi-mango': {900: 599, 1600: 1065, 2400: 1598, 3200: 2130},
    'seedlings-sunrise': {900: 506, 1600: 900, 2400: 1350, 3200: 1800},
    'teesta-barrage': {900: 600, 1600: 1067, 2400: 1600, 3200: 2133},
    'wetland-boardwalk': {900: 600, 1600: 1067, 2400: 1600, 3200: 2133},
    'land-parcels-aerial': {900: 506, 1600: 900, 2400: 1350, 3200: 1800},
    'satellite-patchwork': {900: 506, 1600: 900, 2400: 1350, 3200: 1800},
}


def upscale4(session: ort.InferenceSession, source: Image.Image, tile: int = 128, pad: int = 10) -> Image.Image:
    """Run the same tiled 4× model used by src/ai/superres.js."""
    rgb = np.asarray(source.convert('RGB'), dtype=np.float32) / 255.0
    height, width = rgb.shape[:2]
    result = np.empty((height * 4, width * 4, 3), dtype=np.uint8)
    input_name = session.get_inputs()[0].name
    output_name = session.get_outputs()[0].name

    for y in range(0, height, tile):
        for x in range(0, width, tile):
            y0, x0 = max(0, y - pad), max(0, x - pad)
            y1, x1 = min(height, y + tile + pad), min(width, x + tile + pad)
            patch = rgb[y0:y1, x0:x1]
            tensor = np.transpose(patch, (2, 0, 1))[None, ...].copy()
            output = session.run([output_name], {input_name: tensor})[0][0]
            output = np.transpose(output, (1, 2, 0))
            output = np.clip(output * 255.0, 0, 255).astype(np.uint8)

            crop_x, crop_y = (x - x0) * 4, (y - y0) * 4
            crop_w, crop_h = min(tile, width - x) * 4, min(tile, height - y) * 4
            result[y * 4:(y + crop_h // 4) * 4, x * 4:(x + crop_w // 4) * 4] = output[
                crop_y:crop_y + crop_h, crop_x:crop_x + crop_w
            ]

    return Image.fromarray(result, mode='RGB')


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--model', type=Path, default=MODEL, help='Real-ESRGAN ONNX model path')
    parser.add_argument('--images', nargs='*', default=GALLERY, help='gallery basenames to rebuild')
    args = parser.parse_args()
    if not args.model.is_file():
        parser.error(f'model not found: {args.model}')

    session = ort.InferenceSession(str(args.model), providers=['CPUExecutionProvider'])
    with tempfile.TemporaryDirectory(prefix='agros-gallery-enhance-') as temp:
        staging = Path(temp)
        staged_files: list[tuple[Path, Path]] = []
        for name in args.images:
            source_path = SOURCES / f'{name}-1600.webp'
            if not source_path.is_file():
                parser.error(f'source not found: {source_path}')
            source = Image.open(source_path).convert('RGB')
            enhanced = upscale4(session, source)
            for width in WIDTHS:
                height = HEIGHTS[name][width]
                variant = enhanced.resize((width, height), Image.Resampling.LANCZOS)
                staged_path = staging / f'{name}-{width}.webp'
                variant.save(staged_path, 'WEBP', quality=QUALITY, method=6)
                staged_files.append((staged_path, IMAGES / staged_path.name))
            print(f'{name}: {source.width}x{source.height} -> 900 / 1600 / 2400 / 3200 px')

        # Replace the gallery only after every photo completed, so an interrupted run leaves the site intact.
        for staged_path, destination in staged_files:
            staged_path.replace(destination)


if __name__ == '__main__':
    main()
