#!/usr/bin/env python3
"""Pixel-compare two screenshot dirs: compare-shots.py <dirA> <dirB> [diffDir] [--mask file.json]
Prints one line per image: changed pixel count (max channel delta > 2/255 — e2e/compare.py's "imperceptible" bound; a
repeat capture of the SAME build differs by <= 2 at glass edges, see README), bbox. Exit 1 if any image differs
outside the masked regions. --mask: {"<image>.png": [[x0,y0,x1,y1], ...]} regions excluded (justified in the README)."""
import sys, os, json
from PIL import Image, ImageChops

args = [a for a in sys.argv[1:] if not a.startswith("--")]
mask = {}
if "--mask" in sys.argv:
    mask = json.load(open(sys.argv[sys.argv.index("--mask") + 1]))
    args = [a for a in args if a != sys.argv[sys.argv.index("--mask") + 1]]
a, b = args[0], args[1]
diffdir = args[2] if len(args) > 2 else None
if diffdir: os.makedirs(diffdir, exist_ok=True)
names = sorted(set(f for f in os.listdir(a) if f.endswith(".png")) & set(f for f in os.listdir(b) if f.endswith(".png")))
missing = sorted(set(os.listdir(a)) ^ set(os.listdir(b)))
bad = 0; masked_only = 0
for f in names:
    ia, ib = Image.open(os.path.join(a, f)).convert("RGB"), Image.open(os.path.join(b, f)).convert("RGB")
    if ia.size != ib.size:
        print(f"SIZE {f} {ia.size} vs {ib.size}"); bad += 1; continue
    d = ImageChops.difference(ia, ib).point(lambda v: 255 if v > 2 else 0).convert("L").point(lambda v: 255 if v > 0 else 0)
    total = sum(1 for v in d.getdata() if v)
    for (x0, y0, x1, y1) in mask.get(f, []):
        d.paste(0, (x0, y0, x1, y1))
    n = sum(1 for v in d.getdata() if v)
    if n:
        bad += 1
        print(f"DIFF {f} {n} px outside masks (total {total}) bbox {d.getbbox()}")
        if diffdir: d.save(os.path.join(diffdir, f))
    elif total:
        masked_only += 1
        print(f"MASKED {f} {total} px, all inside the justified masks")
    else:
        print(f"SAME {f}")
print(f"\n{len(names)} images: {len(names) - bad - masked_only} identical, {masked_only} differ only inside masks, {bad} differ; missing pairs: {missing}")
sys.exit(1 if bad or missing else 0)
