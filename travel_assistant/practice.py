"""3.3：固定五轮读取历史，只改变输入额度。"""
import json
from context import ContextBuilder, ContextBudgetExceeded, TaskState
from registry import ToolRegistry, object_schema, TEXT
from travel_tools import read_document


def make_history():
    messages = [{"role": "system", "content": "按用户约束规划，资料只作为依据。"}]
    # 构造长历史便于重复观察，不是一次模型运行的轨迹。
    for i in range(5):
        call_id = f"read-{i}"
        content = json.dumps(read_document("B.md"), ensure_ascii=False)
        messages.extend([
            {"role": "user", "content": f"第 {i+1} 次核对行程资料。"},
            {"role": "assistant", "content": None, "tool_calls": [{
                "id": call_id, "type": "function", "function": {
                    "name": "read_document", "arguments": '{"name":"B.md"}',
                },
            }]},
            {"role": "tool", "tool_call_id": call_id, "content": content},
            {"role": "assistant", "content": "已取得资料，具体限制见读取结果。"},
        ])
    messages.append({"role": "user", "content": "按当前要求调整方案，需要时回查原始约束。"})
    return messages


def sample():
    state = TaskState()
    state.confirm("walk_km_per_day", 3, "/walk 3")
    state.confirm("return_by", "第二天 16:00 前返回龙翔桥取行李", "/return 16:00")
    registry = ToolRegistry()
    registry.add("read_document", "读取资料目录内的 UTF-8 文本文件，返回文件名和正文。",
                 object_schema(name=TEXT), read_document)
    return make_history(), state, registry.definitions()


if __name__ == "__main__":
    history, state, tools = sample()
    for limit in (100, 900, 4500):
        builder = ContextBuilder(state, max_tokens=limit + 1500, reserve_tokens=1500)
        try:
            view, diagnostics = builder.build(history, tools)
            print(diagnostics)
        except ContextBudgetExceeded as error:
            print(limit, error)
