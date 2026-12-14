"""从完整历史生成一次输入；保留当前轮、有效约束和完整工具交互。"""
import copy
import json


class TaskState:
    def __init__(self):
        self.values = {}

    def confirm(self, field, value, source):
        # 只由用户确认入口调用；工具正文不经过这里。
        self.values[field] = {"value": value, "source": source}

    def message(self):
        return {"role": "user", "content": (
            "以下是用户已明确确认的当前约束，同一字段以此替代较早要求；"
            "未列出的要求仍按原任务。\n" + json.dumps(self.values, ensure_ascii=False)
        )}


def split_turns(messages):
    """以用户消息分轮；一轮中的工具请求和结果不得被拆开。"""
    system, turns, pending = [], [], set()
    for message in messages:
        role = message["role"]
        if role == "system":
            if turns:
                raise ValueError("系统消息应位于开头")
            system.append(message)
            continue
        if role == "user":
            if pending:
                raise ValueError("上一轮仍有未配对的工具请求")
            turns.append([])
        if not turns:
            raise ValueError("交互必须从用户消息开始")
        if role == "tool":
            call_id = message.get("tool_call_id")
            if call_id not in pending:
                raise ValueError("工具结果没有对应的请求")
            pending.remove(call_id)
        else:
            if pending:
                raise ValueError("工具请求尚未取得全部结果")
            calls = message.get("tool_calls") or []
            ids = [call["id"] for call in calls]
            if len(ids) != len(set(ids)) or any(not isinstance(i, str) or not i for i in ids):
                raise ValueError("调用标识缺失或重复")
            pending.update(ids)
        turns[-1].append(message)
    if pending:
        raise ValueError("工具请求尚未取得全部结果")
    return system, turns


class ContextBuilder:
    def __init__(self, state):
        self.state = state

    def build(self, messages, tools):
        system, turns = split_turns(messages)
        if not turns:
            raise ValueError("缺少当前用户任务")
        state = [self.state.message()] if self.state.values else []
        current = state + turns[-1]
        previous = [m for turn in turns[:-1] for m in turn]
        view = copy.deepcopy(system + previous + current)
        return view, {"history_messages": len(messages), "input_messages": len(view),
                      "tool_definitions": len(tools)}
