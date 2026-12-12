# 第 2 章：工具与执行

> **旅行助手已经会读文件了。如果再给它一个保存行程的工具，为什么可以原封不动地沿用原来的循环？**

先跟着第一章的老任务走一遍。模型想知道旅客每天愿意去几个地方，于是请求读取 [A.md](../travel_assistant/documents/A.md)。沿着这条请求，看看程序在哪里选中函数、检查参数，又怎样把旅行偏好送回模型。

本篇对应[原教程第 2 章](https://github.com/datawhalechina/how-agentic/blob/2e7ad3f71eead145fff0537ed812f6ae79a02d39/docs/zh/part01/chapter02.md)的 **2.1～2.2 节**。配套代码按教学顺序重建了这个中间版本，目前只接入读取资料和搜索网页两个工具。

## 2.1.1　循环如何接上工具

在[第一章的 run_tool](https://github.com/Liu567MAY/How-Agentic-Companion/blob/chapter-01/travel_assistant/main.py#L129-L153) 里，程序靠分支决定调用哪个函数。下面是读取资料的分支。

```python
if name == "read_document" and isinstance(args, dict) and set(args) == {"name"}:
    result = read_document(args["name"])
```

第一章已经把执行工具的细节放在循环外面了。麻烦在于，每增加一个工具，既要在 `TOOLS` 里写给模型看的说明，又要在 `run_tool` 里加一个对应的分支。如果两处对参数名的约定不同，模型照着说明发出的请求也会失败。

第二章把这两处约定放到一起。先看 [harness.py 中的 run_agent](../travel_assistant/harness.py#L26-L32) 怎样连接模型、工具和循环。

```python
def run_agent(messages, config, search_client):
    registry = create_registry(search_client)

    def model(current):
        return call_model(current, config, registry.definitions())

    return agent_loop(messages, model, registry.execute)
```

这里的 **Harness** 负责把循环需要的组件接好。顺着同一个 `registry` 看两次，就能读懂这段代码。

- **请求模型时**，`registry.definitions()` 取出工具说明，随当前消息一起交给 [call_model](../travel_assistant/model_client.py)。
- **模型提出调用时**，循环才会用 `registry.execute(call)` 执行请求。最后一行传入的是函数，走到这一行时还没有读取文件。

![工具登记表分别向模型提供说明、向执行器提供函数入口](https://raw.githubusercontent.com/datawhalechina/how-agentic/2e7ad3f71eead145fff0537ed812f6ae79a02d39/docs/assets/chapter02/zh/02-01_Harness%E4%B8%8E%E5%B7%A5%E5%85%B7%E7%99%BB%E8%AE%B0-76f582fa.svg)

## 2.1.2～2.1.3　同一条登记记录，谁能看到什么？

回到 [create_registry](../travel_assistant/harness.py#L8-L23)，找到读取工具的登记位置。

```python
registry.add("read_document", "读取资料目录内的 UTF-8 文本文件，返回文件名和正文。",
             object_schema(name=TEXT), read_document)
```

首尾两个 `read_document` 很容易看混。带引号的是模型可以填写的工具名，末尾的是本地 Python 函数。中间的说明和参数规则告诉模型什么时候用、该传什么。

[ToolRegistry.add](../travel_assistant/registry.py#L14-L26) 用工具名作为键，保存另外三项。

```python
self.tools[name] = (description, parameters, handler)
```

`definitions()` 取出名称、说明和参数规则，留下函数供本地调用。此时模型知道可以请求读取资料，仍然看不到 `A.md` 的正文。要让正文进入下一轮输入，还要走完下面这次调用。

## 2.2.1～2.2.3　从一条请求走到 Python 函数

假设模型返回的 `tool_calls` 里有这样一项。注意 `arguments` 的值是一段 JSON 字符串。

```json
{
  "id": "call_read_1",
  "type": "function",
  "function": {
    "name": "read_document",
    "arguments": "{\"name\":\"A.md\"}"
  }
}
```

把它当作 `call` 传入 [ToolRegistry.execute](../travel_assistant/registry.py#L28-L48)，逐行看数据怎么变。

```python
request = call["function"]
name = request["name"]
arguments = json.loads(request["arguments"])
_, schema, handler = self.tools[name]
Draft202012Validator(schema).validate(arguments)
result = handler(**arguments)
```

| 执行到这里 | 这次调用发生了什么 |
| --- | --- |
| `json.loads(...)` | 得到 Python 字典 `{"name": "A.md"}` |
| `self.tools[name]` | 用 `"read_document"` 查到参数规则和读取函数 |
| `validate(arguments)` | 检查必填的 `name` 是否为非空字符串、有无多余字段 |
| `handler(**arguments)` | 相当于调用 `read_document(name="A.md")` |

**参数通过校验，文件就一定能读到吗？** 试着只改上面请求里的参数，看看两次失败分别发生在哪里。

| 解析后的参数 | 停在哪一步 | 原因 |
| --- | --- | --- |
| `{"name":"A.md","page":1}` | `validate` | [object_schema](../travel_assistant/registry.py#L51-L56) 禁止额外字段，读取函数还没被调用 |
| `{"name":"missing.md"}` | `read_document` | 参数符合规则，进入函数后才发现目标文件不存在 |

[travel_tools.py 中的 read_document](../travel_assistant/travel_tools.py#L6-L20) 负责检查真实路径和文件。回到成功的那次请求，函数最终返回这个字典。

```python
return {
    "ok": True,
    "name": path.relative_to(base).as_posix(),
    "text": path.read_text(encoding="utf-8"),
}
```

现在 `result["text"]` 里已经有了“每天安排 2 到 3 个主要地点”这条偏好。此时拿到它的是 Python 程序。模型什么时候能读到它？

## 2.2.4～2.2.5　让结果跟着请求回到模型

先看 [execute 的末尾](../travel_assistant/registry.py#L46-L48)。程序把结果记入 `events`，再把字典转成字符串返回给循环。

```python
self.events.append({"tool": name, "result": result})
print(f"  {name}: {'失败' if result.get('ok') is False else '完成'}")
return json.dumps(result, ensure_ascii=False)
```

接着看 [loop.py 中的 agent_loop](../travel_assistant/loop.py#L3-L15)。这里的 `run_tool` 就是开头传进来的 `registry.execute`。

```python
reply = model(messages)
messages.append(reply)
calls = reply.get("tool_calls") or []
if not calls:
    return reply.get("content") or ""
for call in calls:
    result = run_tool(call)
    messages.append({
        "role": "tool", "tool_call_id": call["id"], "content": result,
    })
```

循环先保留模型发出的请求，再把工具结果追加到 `messages`。下一轮执行 `model(messages)` 时，模型终于能读到旅行偏好。

![读取 A.md 的请求经校验后执行，成功或失败的反馈都通过 call_read_1 与原请求关联](https://raw.githubusercontent.com/datawhalechina/how-agentic/2e7ad3f71eead145fff0537ed812f6ae79a02d39/docs/assets/chapter02/zh/03_%E8%AF%BB%E5%8F%96%E8%AF%B7%E6%B1%82%E4%B8%8E%E5%8F%8D%E9%A6%88-a36d9619.svg)

假设同一轮模型还要读取 `B.md`，两次请求的工具名都叫 `read_document`。靠什么区分两份结果？看消息里的 `tool_call_id`。

| 模型请求的 `id` | 工具消息的 `tool_call_id` | `content` 中的内容（节选） |
| --- | --- | --- |
| `call_read_1` | `call_read_1` | `A.md` 的旅行偏好 |
| `call_read_2` | `call_read_2` | `B.md` 的正文 |

前面两次失败也会沿这条路径返回。当前执行器把它们统一处理成 `ok: false` 和一条修正提示。模型能知道这次读取失败了，但仅凭这条提示，很难分清是多传了字段还是文件不存在。读代码时，可以回到 `validate` 和 `handler` 两行定位差别。

## 回到开头的问题

如果以后要保存行程，先写处理保存的函数，定义它接受的参数和返回的结果，再把它登记到 `create_registry`。这样模型就能看到新工具，执行器也能按名称找到它。循环仍然只做原来的事——请求模型、执行调用、把结果放回消息。

读完后，试着沿代码回答两个问题。

1. 如果只保留 `events.append(...)`，删掉循环里追加工具消息的代码，下一轮模型还能看到 `A.md` 的正文吗？
2. 如果登记工具时把参数名从 `name` 改成 `path`，读取函数仍然接收 `name`，一条符合新规则的请求会在哪一行失败？

---

正文与插图参考 Datawhale [《从零开始设计智能体》第 2 章](https://github.com/datawhalechina/how-agentic/blob/2e7ad3f71eead145fff0537ed812f6ae79a02d39/docs/zh/part01/chapter02.md)，配套实现参考[上游旅行助手](https://github.com/datawhalechina/how-agentic/tree/2e7ad3f71eead145fff0537ed812f6ae79a02d39/code/chapter02/travel_assistant)。两幅图均引用上游提交 `2e7ad3f` 的原图。原项目采用 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hans)。
