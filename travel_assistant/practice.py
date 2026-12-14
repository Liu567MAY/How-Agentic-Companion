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

    from fusion import fuse
    # 仅演示两个榜单如何合并，第二路名次为假设值。
    example = [hits[1], hits[2], hits[0]]
    for item in fuse([hits, example]):
        print(item["name"], item["start"], round(item["fusion_score"], 6))

    from memory import current, confirm
    from memory_review import MemoryReview
    with TemporaryDirectory() as tmp:
        path = Path(tmp) / "preferences.sqlite"
        scope = {"user_id": "u1", "task_id": "hangzhou"}
        review = MemoryReview(path, scope, "请记住我喜欢茶文化")
        review.propose("travel_interests", ["茶文化"], "喜欢茶文化")
        assert not current(path, **scope)
        review.accept("travel_interests")  # 模拟用户选择保存
        print(current(path, **scope))
        confirm(path, **scope, field="travel_interests", value=["历史建筑"],
                source="这次兴趣改为历史建筑", expected_revision=1)
        print(current(path, **scope))


if __name__ == "__main__":
    main()
