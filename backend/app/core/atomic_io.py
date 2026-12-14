from tempfile import NamedTemporaryFile
from pathlib import Path
import shutil
import stat
from fastapi import HTTPException

MAX_ZIP_ENTRIES = 5000
MAX_ZIP_BYTES = 2 * 1024**3


def save_pixels(image, dest, fmt):
    dest.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=dest.parent, delete=False) as out:
        tmp = Path(out.name)
    try:
        image.save(tmp, format=fmt, quality=95)
        tmp.replace(dest)
    finally:
        tmp.unlink(missing_ok=True)


def extract(archive, root):
    members = archive.infolist()
    if len(members) > MAX_ZIP_ENTRIES:
        raise ValueError("ZIP entry limit exceeded")
    if sum(info.file_size for info in members) > MAX_ZIP_BYTES:
        raise ValueError("ZIP uncompressed size limit exceeded")
    for info in members:
        name = info.filename.replace(chr(92), "/")
        parts = name.rstrip("/").split("/")
        dest = root.joinpath(*parts)
        if (name.startswith("/") or ":" in name or stat.S_ISLNK(info.external_attr >> 16)
                or any(not p or p.endswith((" ", ".")) or Path(p).is_reserved() for p in parts)
                or not dest.resolve().is_relative_to(root.resolve())):
            raise HTTPException(400, "Unsafe ZIP member")
        if name.endswith("/"):
            dest.mkdir(parents=True, exist_ok=True)
        else:
            dest.parent.mkdir(parents=True, exist_ok=True)
            with archive.open(info) as src, dest.open("xb") as out:
                shutil.copyfileobj(src, out)
