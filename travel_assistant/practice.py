"""第四章分节练习。只读取本地快照，示例写入临时目录。"""
from pathlib import Path
from tempfile import TemporaryDirectory

from context import TaskState
from knowledge import documents

GUIDES = Path(__file__).resolve().parent / "cases/long_guide/knowledge"


def main():
    guides = documents(GUIDES)
    guide = guides["hangzhou.md"]
    print(guide["name"], guide["version"][:12], len(guide["text"]))
    state = TaskState()
    state.confirm("walk_km_per_day", 3, "/walk 3")
    print(state.message()["content"])

    from knowledge import search, read_source
    hits = search(GUIDES, "火车东站站")
    hit = hits[0]
    excerpt = read_source(GUIDES, hit["name"], hit["version"], hit["start"], hit["end"])
    print(hit["start"], hit["end"], excerpt["text"])


if __name__ == "__main__":
    main()
