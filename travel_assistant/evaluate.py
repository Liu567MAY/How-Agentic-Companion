"""3.6：对同一份教学历史只改变输入预算，检查确认状态和证据。"""
import json
from tempfile import TemporaryDirectory

from context import Archive, ContextBuilder, ContextBudgetExceeded, TaskState, split_turns
from practice import make_history
from registry import ToolRegistry


def evaluate(history, state, archive, tools, limit):
    builder = ContextBuilder(state, archive, max_tokens=limit, reserve_tokens=0)
    try:
        view, report = builder.build(history, tools)
    except ContextBudgetExceeded:
        return {"input_limit": limit, "stopped": True}

    # 当前任务只有一条用户消息，确认状态紧邻其前。
    confirmed = json.loads(view[-2]["content"].split("\n", 1)[1])
    report["state_matches"] = confirmed == state.values
    _, turns = split_turns(history)
    original = {m["tool_call_id"]: m["content"] for turn in turns for m in turn
                if m["role"] == "tool"}
    checks = []
    for m in view:
        if m["role"] != "tool":
            continue
        marker = json.loads(m["content"])
        result = archive.read(marker["archive_key"])
        checks.append(result.get("text") == original[m["tool_call_id"]])
    report["verified_archives"] = sum(checks)
    report["retained_results"] = len(checks)
    return report


def compare():
    history = make_history()
    state = TaskState()
    state.confirm("walk_km_per_day", 3, "/walk 3")
    state.confirm("return_by", "第二天 16:00 前返回龙翔桥取行李", "/return 16:00")
    with TemporaryDirectory() as directory:
        archive = Archive(directory)
        registry = ToolRegistry()
        archive.register(registry)
        tools = registry.definitions()
        for limit in (4500, 900, 100):
            yield evaluate(history, state, archive, tools, limit)


if __name__ == "__main__":
    for report in compare():
        print(json.dumps(report, ensure_ascii=False))
