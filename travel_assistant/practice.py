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

        import json
        from context import Archive, ContextBuilder
        from harness import build_input
        config = {"memory_path": path, "scope": scope, "knowledge_dir": GUIDES}
        builder = ContextBuilder(state, Archive(Path(tmp) / "archive"))
        old = {**excerpt, "version": "old"}
        history = [{"role": "system", "content": "根据指南与偏好回答。"},
                   {"role": "user", "content": "按我的兴趣推荐地点。"},
                   {"role": "assistant", "content": "", "tool_calls": [
                       {"id": "r1", "type": "function", "function": {"name": "read_source", "arguments": "{}"}}]},
                   {"role": "tool", "tool_call_id": "r1", "content": json.dumps(old, ensure_ascii=False)}]
        view, _ = build_input(builder, history, [], config)
        assert json.loads(view[-1]["content"])["error"] == "source_changed"
        assert json.loads(history[-1]["content"]) == old
        print(view[1]["content"], view[-1]["content"])

        # 只替换模型决策。登记、执行、消息回填和每轮输入组装都走本地实现。
        from loop import agent_loop
        from registry import ToolRegistry
        from knowledge import register_knowledge
        from memory import register_memory
        registry = ToolRegistry()
        register_knowledge(registry, GUIDES)
        register_memory(registry, path, **scope)

        def model(messages):
            visible, _ = build_input(builder, messages, registry.definitions(), config)
            result = json.loads(visible[-1]["content"])
            if result.get("error") == "source_changed":
                assert "历史建筑" in visible[1]["content"]
                name, args = "search_knowledge", {"query": "富义仓"}
            elif "hits" in result:
                best = result["hits"][0]
                name = "read_source"
                args = {k: best[k] for k in ("name", "version", "start", "end")}
            else:
                assert result["ok"] and "公共仓储建筑群" in result["text"]
                return {"role": "assistant", "content": (
                    f"富义仓保留了历史仓储建筑。依据 {result['name']} "
                    f"{result['version'][:12]} [{result['start']}, {result['end']})。"
                    "指南未提供这次步行距离，仍需核对 3 公里上限。")}
            print(name, args)
            return {"role": "assistant", "content": "", "tool_calls": [
                {"id": name, "type": "function", "function": {
                    "name": name, "arguments": json.dumps(args, ensure_ascii=False)}}]}

        print(agent_loop(history, model, registry.execute))


if __name__ == "__main__":
    main()
