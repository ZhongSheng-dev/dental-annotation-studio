from hashlib import file_digest
from PIL import Image


def hashes(path, pixels):
    with path.open("rb") as stream:
        digest = file_digest(stream, "sha256").hexdigest()
    small = pixels.convert("L").resize((9, 8), Image.Resampling.LANCZOS)
    bits = "".join("1" if small.getpixel((x, y)) > small.getpixel((x+1, y)) else "0"
                   for y in range(8) for x in range(8))
    return digest, f"{int(bits, 2):016x}"
