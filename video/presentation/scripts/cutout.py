# Remove the plain white background of the Canva characters: flood-fill only the white region connected to the
# image edges (white clothes inside the figure stay), then feather the edge. Writes public/cast/<role>.png.
import sys, os
from PIL import Image, ImageFilter, ImageDraw
SRC, DST = sys.argv[1], sys.argv[2]
THRESH = {'buyer': 8}  # his white cap touches the white background
os.makedirs(DST, exist_ok=True)
for fn in sorted(os.listdir(SRC)):
    if not fn.endswith('.png'): continue
    role = fn.replace('agros-cast-', '').replace('.png', '')
    im = Image.open(os.path.join(SRC, fn)).convert('RGB')
    w, h = im.size
    mark = im.copy()
    for seed in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1), (w // 2, 0), (0, h // 2), (w - 1, h // 2)]:
        if sum(mark.getpixel(seed)) > 690:
            ImageDraw.floodfill(mark, seed, (255, 0, 255), thresh=THRESH.get(role, 60))
    px, mk = im.load(), mark.load()
    alpha = Image.new('L', (w, h), 255)
    ap = alpha.load()
    for y in range(h):
        for x in range(w):
            if mk[x, y] == (255, 0, 255): ap[x, y] = 0
    alpha = alpha.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.2))
    out = im.convert('RGBA'); out.putalpha(alpha)
    out = out.crop(out.getbbox())
    out.thumbnail((1100, 1100), Image.LANCZOS)
    # square canvas, figure standing on the bottom edge
    sq = max(out.size); canvas = Image.new('RGBA', (sq, sq), (0, 0, 0, 0))
    canvas.paste(out, ((sq - out.width) // 2, sq - out.height), out)
    canvas.save(os.path.join(DST, role + '.png'))
    print(role, canvas.size)
