"""Build a single-file WebP edition from the offline Vite build."""
from base64 import b64encode
from io import BytesIO
from pathlib import Path

from PIL import Image

root = Path(__file__).resolve().parents[1]
page = (root / "Raipur Rumble.html").read_bytes()
for image in (root / "public" / "art").glob("*.png"):
    original = b"data:image/png;base64," + b64encode(image.read_bytes())
    if original not in page:
        continue
    out = BytesIO()
    with Image.open(image) as texture:
        texture.save(out, format="WEBP", quality=91, method=6)
    page = page.replace(original, b"data:image/webp;base64," + b64encode(out.getvalue()))
target = root / "Play-Raipur.html"
target.write_bytes(page)
print(f"{target.name} ({len(page) / 1048576:.1f} MiB)")
