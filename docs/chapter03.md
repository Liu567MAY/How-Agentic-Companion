# 第 3 章 · 理解上下文

[3.1](#context)

<a id="context"></a>
## 3.1 上下文与系统状态

[打开本节演示](../visualizations/chapter03/demo/index.html#context) · [查看本节代码](../travel_assistant/)

> 旅行助手读完了 A.md。此时，模型已经知道旅客每天最多愿意走 8 公里了吗？

打开[分步演示](../visualizations/chapter03/demo/index.html#context)，在「读到正文」这一步停一下。左边的程序已经拿到了数字，右边上次发出的请求里却找不到它。沿着这条差异读代码，就能看清[原教程 3.1](https://github.com/datawhalechina/how-agentic/blob/2e7ad3f71eead145fff0537ed812f6ae79a02d39/docs/zh/part01/chapter03.md)里的三个对象。

### 3.1.1 一次调用的输入

第二章的 [Harness](https://github.com/Liu567MAY/How-Agentic-Companion/blob/chapter-02/travel_assistant/harness.py#L64-L68) 直接调用 `call_model(current, config, tools)`。第三章在同一位置插入了一个组装步骤。下面摘自 [harness.py](../travel_assistant/harness.py#L66-L74)，略去写入记录的几行。

```python
def model(current):
    tools = registry.definitions()
    view, diagnostics = builder.build(current, tools)
    request = {"messages": view, "tools": tools}
    # …
    reply, usage = call_model(view, config, tools)
```

这里的 `current` 就是循环传进来的 `messages`。3.1 演示的第一次请求只带着系统要求、用户任务和可用工具的定义。模型看得见 `read_document` 的参数说明，可以请求读取文件。每天的步行上限写在 [A.md](../travel_assistant/documents/A.md) 里，工具定义没有这条信息。

![图 3-1 消息和工具定义如何组成一次请求](assets/chapter03/03-01.svg)

原教程图 3-1 合并展示了两份资料。下面只追踪 A.md，看看工具返回之后，还要经过哪几行代码。

### 3.1.2 从系统状态到当前输入

在 [loop.py](../travel_assistant/loop.py#L10-L14) 里，先执行工具，再把结果和调用编号一起追加到历史。

```python
for call in calls:
    result = run_tool(call)
    messages.append({
        "role": "tool", "tool_call_id": call["id"], "content": result,
    })
```

假设第一次回复只请求读取 A.md。把断点依次放在下面几个位置，观察「8 公里」出现在哪里。

| 暂停位置 | 程序拿到了什么 | 完整历史 | 最近一次发给模型的消息 |
| --- | --- | --- | --- |
| 第一次调用 | 用户任务和文件名 | 2 条 | 2 条，未见正文 |
| 工具返回，尚未追加 | `result` 含步行上限 | 3 条，末条是读取请求 | 仍为 2 条 |
| 追加工具结果 | `messages[-1]` 含步行上限 | 4 条 | 仍为 2 条 |
| 第二次调用 | 新的 `view` 带上读取请求和结果 | 4 条 | 4 条，能看到步行上限 |

同一份文件在第一次调用前就存在。模型在第二次调用时才有依据把「8 公里」写进行程。

### 3.1.3 从消息列表到输入组装

打开 [ContextBuilder.build](../travel_assistant/context.py#L40-L52)，先看分轮，再看复制。下面是 3.1 的中间版本，后面的 3.3 会把最后一行改为按预算选择。

```python
system, turns = split_turns(messages)
if not turns:
    raise ValueError("缺少当前用户任务")

view = copy.deepcopy(system + [message for turn in turns for message in turn])
```

一次用户提问可以触发多次模型调用。上面的两次调用仍属于同一轮用户任务。[`split_turns`](../travel_assistant/context.py#L5-L37) 遇到工具请求就登记调用编号，遇到工具结果就用 `tool_call_id` 销掉对应编号。组装结束时若还有编号挂起，程序会在发送前报错。

切到演示里的「漏掉回填」。程序仍然读到了 A.md，但这次历史只有 3 条。检查 `pending`，能看到缺少结果的 `read-a`。这个分支模拟漏写一条消息，正常循环会执行上面的 `append`。

**为什么历史和视图的条数相等，还要复制？** 3.1 的教学版本先保留所有轮次。深拷贝让本次输入与后续历史独立，下一次追加工具结果时，先前的视图保持原样。可以并排核对 `messages.json` 中的最终历史、`requests.jsonl` 中每次请求的消息与工具，以及 `diagnostics.jsonl` 中组装时的条数。诊断数据留在程序里，不发送给模型。
