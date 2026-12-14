"""第 3.1 节教学重建：沿用上游的分轮检查，暂时保留所有轮次。"""
import copy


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
    def build(self, messages, tools):
        system, turns = split_turns(messages)
        if not turns:
            raise ValueError("缺少当前用户任务")

        # 只给模型一份独立的输入视图，循环继续向原始历史追加消息。
        view = copy.deepcopy(system + [message for turn in turns for message in turn])
        return view, {
            "history_messages": len(messages),
            "input_messages": len(view),
            "tool_definitions": len(tools),
        }
