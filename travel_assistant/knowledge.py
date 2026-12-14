"""读取带有来源、版本的指南快照。"""
import hashlib
from pathlib import Path


def documents(directory):
    root = Path(directory).resolve()
    result = {}
    for path in sorted(root.glob("*.md")):
        if not path.resolve().is_relative_to(root):
            continue
        text = path.read_text(encoding="utf-8")
        result[path.name] = {"name": path.name, "text": text,
                             "version": hashlib.sha256(text.encode("utf-8")).hexdigest()}
    return result
