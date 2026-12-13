# 第 2 章：工具与执行

> **旅行助手已经会读文件了。如果再给它一个保存行程的工具，为什么可以原封不动地沿用原来的循环？**

先跟着第一章的老任务走一遍。模型想知道旅客每天愿意去几个地方，于是请求读取 [A.md](../travel_assistant/documents/A.md)。沿着这条请求，看看程序在哪里选中函数、检查参数，又怎样把旅行偏好送回模型。

本篇对应[原教程第 2 章](https://github.com/datawhalechina/how-agentic/blob/2e7ad3f71eead145fff0537ed812f6ae79a02d39/docs/zh/part01/chapter02.md)的 **2.1～2.7 节**。先读 [2.1～2.2 节源码](https://github.com/Liu567MAY/How-Agentic-Companion/tree/df7365d65ca31d6798f3f3b5fefae1828f645a1f/travel_assistant) 中的两个工具，再看 [2.3 保存与回读](#recovery)、[2.4 MCP 接入](#mcp)、[2.5 Agent Skills 与能力组织](#skill)、[2.6 工具选择与组合](#discovery) 和 [2.7 完整执行流程](#overview)。

## 2.1.1　循环如何接上工具

在[第一章的 run_tool](https://github.com/Liu567MAY/How-Agentic-Companion/blob/chapter-01/travel_assistant/main.py#L129-L153) 里，程序靠分支决定调用哪个函数。下面是读取资料的分支。

```python
if name == "read_document" and isinstance(args, dict) and set(args) == {"name"}:
    result = read_document(args["name"])
```

第一章已经把执行工具的细节放在循环外面了。麻烦在于，每增加一个工具，既要在 `TOOLS` 里写给模型看的说明，又要在 `run_tool` 里加一个对应的分支。如果两处对参数名的约定不同，模型照着说明发出的请求也会失败。

第二章把这两处约定放到一起。先看 [harness.py 中的 run_agent](https://github.com/Liu567MAY/How-Agentic-Companion/blob/df7365d65ca31d6798f3f3b5fefae1828f645a1f/travel_assistant/harness.py#L26-L32) 怎样连接模型、工具和循环。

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

回到 [create_registry](https://github.com/Liu567MAY/How-Agentic-Companion/blob/df7365d65ca31d6798f3f3b5fefae1828f645a1f/travel_assistant/harness.py#L8-L23)，找到读取工具的登记位置。

```python
registry.add("read_document", "读取资料目录内的 UTF-8 文本文件，返回文件名和正文。",
             object_schema(name=TEXT), read_document)
```

首尾两个 `read_document` 很容易看混。带引号的是模型可以填写的工具名，末尾的是本地 Python 函数。中间的说明和参数规则告诉模型什么时候用、该传什么。

[ToolRegistry.add](https://github.com/Liu567MAY/How-Agentic-Companion/blob/c79358ebe517bdf3850b5cb814160384be63332a/travel_assistant/registry.py#L14-L26) 用工具名作为键，保存另外三项。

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

把它当作 `call` 传入 [ToolRegistry.execute](https://github.com/Liu567MAY/How-Agentic-Companion/blob/c79358ebe517bdf3850b5cb814160384be63332a/travel_assistant/registry.py#L28-L48)，逐行看数据怎么变。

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
| `{"name":"A.md","page":1}` | `validate` | [object_schema](https://github.com/Liu567MAY/How-Agentic-Companion/blob/c79358ebe517bdf3850b5cb814160384be63332a/travel_assistant/registry.py#L51-L56) 禁止额外字段，读取函数还没被调用 |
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

先看 [execute 的末尾](https://github.com/Liu567MAY/How-Agentic-Companion/blob/c79358ebe517bdf3850b5cb814160384be63332a/travel_assistant/registry.py#L46-L48)。程序把结果记入 `events`，再把字典转成字符串返回给循环。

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

<a id="recovery"></a>

## 2.3 工具执行与恢复

> **助手说保存失败了，磁盘上的行程到底变了没有？**

在[交互演示](../visualizations/chapter02/demo/index.html#recovery)里选「反馈丢失」，等程序停下，分别试一次「原样重试」和「先回读」。留意两个值，调用方手里的 `expected_version` 和磁盘上文件的版本。

### 2.3.1 第一次保存要带什么版本？

先从 [plan_tools.py 的 snapshot](../travel_assistant/plan_tools.py#L24-L34) 看起。`read_plan` 在锁内读取文件快照。

```python
def snapshot(path):
    if not path.exists():
        return {"ok": True, "exists": False, "version": "missing", "text": ""}
    content = path.read_bytes()
    return {"ok": True, "exists": True,
            "version": hashlib.sha256(content).hexdigest(),
            "text": content.decode("utf-8")}
```

首次读取成功，`exists` 却为假。这两个字段分别说明读取操作完成了、文件还没创建。于是第一次保存传入 `expected_version="missing"`，意思是“仅当文件还不存在时才写入”。

再看 [save_plan](../travel_assistant/plan_tools.py#L36-L53) 的入口。

```python
with lock:
    current = snapshot(path)
    if current["version"] != expected_version:
        return {"ok": False, "error": "version_conflict",
                "message": "行程已变化，请重新读取后修改。"}
```

版本相同才会继续。程序先把正文完整写到同目录的临时文件，再执行 `os.replace(temporary, path)`。共用这把锁的读写调用会依次执行，外部编辑器仍可能修改文件。版本取决于文件字节，相同正文可以得到相同版本。

### 2.3.2 四个工具，一个循环

[main.py](https://github.com/Liu567MAY/How-Agentic-Companion/blob/460aa33ab9d73df60f767accc18717d4f2136fe8/travel_assistant/main.py) 将本次运行目录交给 [harness.py](https://github.com/Liu567MAY/How-Agentic-Companion/blob/460aa33ab9d73df60f767accc18717d4f2136fe8/travel_assistant/harness.py#L20-L34)。在原有读资料、搜网页的工具旁边，新增一行登记。

```python
register_plan_tools(registry, output)
```

它把 `read_plan` 和 `save_plan` 限定到本次目录的 `itinerary.md`。[循环](../travel_assistant/loop.py) 仍按模型返回的请求逐个执行。读版本、保存、回读的顺序由任务提示引导，程序没有强制要求模型完成这三步。

检查一次交付时，可以在 `messages.json` 里按 `tool_call_id` 对上请求和结果，再打开 `itinerary.md` 核对正文。`answer.md` 保存的是助手最后说的话。即使版本匹配，也要检查返程时间、预算和来源。

### 2.3.3 用户刚补充的返程要求去哪了？

[实验 2-1](https://github.com/datawhalechina/how-agentic/blob/2e7ad3f71eead145fff0537ed812f6ae79a02d39/code/chapter02/2-1_validation_update/run_experiment.py) 先写入“上午参观，下午散步。”。下面用真实内容哈希的前八位标记版本，调用工具时应传完整值。

| 操作 | 拦截或放行的位置 | 磁盘版本 |
| --- | --- | --- |
| 提交 `text=42` | `registry.execute` 校验失败，未进入保存函数 | `423b1a07` |
| 用户补上“16:00 前返程” | 版本匹配，完成替换 | `9902fee4` |
| 助手拿旧版本改成室内活动 | 字段合法，`save_plan` 返回 `version_conflict` | `9902fee4` |
| 回读、合并两项要求再保存 | 使用最新版本，通过检查 | `64adb3eb` |

只把请求里的版本改成最新值，会发生什么？写入会通过，但如果正文仍然只有“下午改为室内活动。”，返程要求就丢了。回读后还要合并正文。

### 2.3.4 同一条失败反馈，两种文件状态

[实验 2-2](https://github.com/datawhalechina/how-agentic/blob/2e7ad3f71eead145fff0537ed812f6ae79a02d39/code/chapter02/2-2_result_recovery/run_experiment.py) 给保存函数包了一层。注意异常发生在第几行。

```python
def lose_first_reply(**arguments):
    # 保存真实发生；异常只模拟反馈在返回途中丢失，不模拟网络服务。
    result = save(**arguments)
    registry.tools["save_plan"] = (description, schema, save)
    raise TimeoutError("实验注入：保存结果没有返回")
```

工具已经写入“第二天 16:00 前返程。”，执行器却只能返回失败提示。此时原样重试仍带着 `missing`，会收到版本冲突。先回读就能看到正文已经符合目标，无需再写。

把故障移到保存之前，调用方看到的提示一样，回读却得到 `missing`。这个本地实验里可以据此重新创建文件。远程服务可能有查询延迟，还要遵循服务自身的确认与去重规则。

![上游图 2-4：请求未到达和响应丢失时，调用方都观察到超时，实际计数不同](https://raw.githubusercontent.com/datawhalechina/how-agentic/2e7ad3f71eead145fff0537ed812f6ae79a02d39/docs/assets/chapter02/zh/02-04_%E6%9C%AA%E7%9F%A5%E7%BB%93%E6%9E%9C%E4%B8%8E%E6%81%A2%E5%A4%8D-9f4e7b52.svg)

### 2.3.5 哪一个标识能阻止重复执行？

- `tool_call_id` 把一条工具消息和对应请求配对。
- `expected_version` 检查这次修改依据的文件内容是否仍然有效。
- 幂等键让服务端识别多次尝试是否属于同一个操作。服务端需要记录并核对它，同时保证去重记录和业务修改一致。本节的行程工具只做版本检查。

图里的“增加 5”如果执行两次，计数会从 0 变成 10。想一想，如果第二次调用沿用第一次的 `tool_call_id`，服务端从未检查过这个字段，它能避免第二次累加吗？

<a id="mcp"></a>

## 2.4 MCP 与能力接入

> **还是同一条 `read_document(name="A.md")` 请求。把读取函数放到另一个进程后，谁把请求送过去，又是谁把结果带回来？**

打开[交互演示](../visualizations/chapter02/demo/index.html#mcp)，先看「本地直读」，再切到「MCP 读取」。两次都从登记表取出 `handler`，留意下一行代码在哪个进程里执行。

### 2.4.1 模型提出请求，宿主选择执行入口

在 [registry.py](https://github.com/Liu567MAY/How-Agentic-Companion/blob/c79358ebe517bdf3850b5cb814160384be63332a/travel_assistant/registry.py#L35-L40) 里，执行器依然走这三行。

```python
_, schema, handler = self.tools[name]
Draft202012Validator(schema).validate(arguments)
result = handler(**arguments)
```

模型通过 Function Calling 给出工具名和参数。旅行助手作为**宿主**，先检查参数，再调用登记的函数。默认情况下，`handler` 直接指向本地 `read_document`。加上 `--mcp`，它指向客户端的 `read_remote`，由客户端通过 MCP 请求资料服务执行读取。

本节把“读取文件”发布为工具（Tools）。MCP 也支持资源（Resources）和提示模板（Prompts），本例只用到了工具接口。

### 2.4.2 哪个进程真正打开了 A.md？

![图 2-5 先获取定义，再通过同一会话调用资料工具](https://raw.githubusercontent.com/datawhalechina/how-agentic/2e7ad3f71eead145fff0537ed812f6ae79a02d39/docs/assets/chapter02/zh/02-05_MCP%E8%B5%84%E6%96%99%E6%9C%8D%E5%8A%A1%E6%8E%A5%E5%85%A5-75fbb12d.svg)

沿图的下半部分看 [documents_server.py](../travel_assistant/plugins/documents_server.py#L9-L20)。客户端启动本机子进程，通过标准输入输出（stdio）与它交换协议消息。

```python
@server.tool()
def read_document(name: str) -> dict[str, Any]:
    """按相对路径读取旅行资料目录中的 UTF-8 文件。"""
    return read_local_document(name)
```

`read_local_document` 是 [travel_tools.py 中读取函数](../travel_assistant/travel_tools.py#L6-L20) 的别名。打开文件、检查路径、读取正文都发生在子进程。它收到工具名和参数，无需知道用户的完整对话。

### 2.4.3 为什么工具已经登记，还要保持连接？

回到图的上半部分。[mcp_bridge.py](../travel_assistant/plugins/mcp_bridge.py#L18-L45) 中，客户端先初始化会话，再取工具清单。

```python
await session.initialize()
tools = await session.list_tools()
definition = next(t for t in tools.tools if t.name == "read_document")
```

此时 `tools/list` 只取回定义，文件还没打开。资料服务只发布一个工具，客户端将它的参数规则和本地转发函数配成一条记录。

```python
registry.add(definition.name, definition.description or "读取旅行资料",
             definition.inputSchema, read_remote)
yield
```

执行到 `yield`，会话仍然开着。[harness.py](https://github.com/Liu567MAY/How-Agentic-Companion/blob/f4cda9ed2d40c55427c39f31342ff0225152c40b/travel_assistant/harness.py#L32-L55) 在这个范围内运行原来的同步循环。

```python
return await asyncio.to_thread(
    agent_loop, messages, model, registry.execute, 20 if maps else 10,
)
```

等模型请求读取时，工作线程里的 `read_remote` 才发起 `tools/call`。下面的 `loop` 指负责通信的异步事件循环，`agent_loop` 则负责推进旅行任务。

```python
future = asyncio.run_coroutine_threadsafe(
    session.call_tool("read_document", arguments), loop,
)
```

工作线程等待结果时，事件循环仍能处理通信。客户端先查 `isError`，成功后优先取 `structuredContent`，没有结构化结果时再提取文本。[行动循环](../travel_assistant/loop.py#L11-L14) 仍用原请求的 `tool_call_id` 回填结果。等整个循环退出，宿主才关闭会话。

试着切换到「文件不存在」。发现工具、发起调用都能成功，读取却失败了。把这种失败当成空正文，模型就会误以为旅客没写偏好。

### 2.4.4 从本机资料到远程地图

[实验 2-3](https://github.com/datawhalechina/how-agentic/blob/2e7ad3f71eead145fff0537ed812f6ae79a02d39/code/chapter02/2-3_mcp_connection/README.md) 要求从龙翔桥地铁站出发，依次走到断桥残雪、平湖秋月。配套仓库将这项任务放在 [main.py 的 ROUTE_TASK](https://github.com/Liu567MAY/How-Agentic-Companion/blob/c79358ebe517bdf3850b5cb814160384be63332a/travel_assistant/main.py#L30-L32)，通过 `--maps` 选择。两个服务可独立接入。

地图服务通过 HTTP 通信。[maps.py](../travel_assistant/plugins/maps.py#L46-L58) 会继续取下一页，直到服务端不再给出游标。

```python
while True:
    page = await session.list_tools(cursor=cursor)
    definitions.extend(page.tools)
    cursor = page.nextCursor
    if not cursor:
        break
register_remote(registry, session, definitions)
```

[register_remote](../travel_assistant/plugins/maps.py#L12-L34) 只登记地点搜索、地点详情、地理编码和步行规划四个工具。沿着一次查询，检查每一步能为下一步提供什么。

| 模型请求 | 拿到的依据 | 接下来检查什么 |
| --- | --- | --- |
| `maps_text_search` | 候选地点与 POI ID | 名称、城市是否匹配，候选是否指向停车场 |
| `maps_search_detail` | 具体地点和坐标 | 所选入口能否作为步行端点 |
| `maps_direction_walking` | 一段路线的距离和预计时间 | 业务状态、起终点、单位是否正确 |
| `save_plan` → `read_plan` | 真实写入的行程 | 两段距离之和、站点顺序和来源是否保留 |

如果第一段能查到，第二段只返回错误，助手可以确认多长的步行距离？回看 `maps.py` 里的 `ok` 和 `data`，为什么仅凭外层 `ok=True` 还不能给出全程总数？

<a id="skill"></a>

## 2.5 Agent Skills 与能力组织

> **消息里出现了 `load_skill`，就能说明助手按指南检查过行程吗？**

沿用上一节的三站路线。旅客补充了一个条件：全程步行不超过 3 公里，必须保留龙翔桥和断桥，超限时可以去掉平湖秋月。

在[交互演示](../visualizations/chapter02/demo/index.html#skill)中，先看「加载后采用」，再看「加载后漏查」。两次读取的是同一份指南。试着找出后续记录从哪里开始不同。

### 2.5.1 地图给出距离，指南告诉助手怎样核对

打开 [travel-plan/SKILL.md](../travel_assistant/plugins/skills/travel-plan/SKILL.md)，直接看第 4 条。

> 总距离超过上限时，提出减少地点或缩短路线的方案。重新查询改后路线，保留改前与改后的数据；若必须保留的地点使要求无法满足，说明冲突并请求选择。

假设地图给出的两段距离分别为 1,900 米和 1,400 米。总计 3,300 米，超过上限 300 米。删除最后一站之后，旧记录里已经有第一段的距离，为什么还要再查一次？

这条指导要求留下调整后的查询依据。把最后一站从文字里删掉，只能说明方案改了。要判断助手有没有复核，需要找到调整后的地图请求、返回数据和保存结果。这里的距离仅用于演示。

### 2.5.2 正文在哪一轮进入模型输入？

![图 2-6 旅行指南通过工具结果进入下一轮输入，后续动作由模型提出](https://raw.githubusercontent.com/datawhalechina/how-agentic/2e7ad3f71eead145fff0537ed812f6ae79a02d39/docs/assets/chapter02/zh/05_Skill%E5%8A%A0%E8%BD%BD%E4%B8%8E%E9%87%87%E7%94%A8-c3b7edf0.svg)

**第一步，告诉模型有这份指南。** 在 [harness.py](https://github.com/Liu567MAY/How-Agentic-Companion/blob/c79358ebe517bdf3850b5cb814160384be63332a/travel_assistant/harness.py#L32-L55) 中，`assemble` 将简短提示随登记表交回 `run_agent`。

```python
hint = ""
if skill:
    from plugins.skill import register_skill
    hint = register_skill(registry)
```

```python
if hint:
    messages[0]["content"] += "\n" + hint
```

第一条系统消息里现在有指南的名称、用途和读取方法。这里的提示由 [register_skill](../travel_assistant/plugins/skill.py#L7-L17) 直接返回。程序只认识随项目提供的 `travel-plan`，没有扫描目录或提前读取正文。

**第二步，模型请求指南。** 当模型发出 `load_skill(name="travel-plan")`，登记表先检查名称，再执行下面的函数。

```python
def load_skill(name):
    return {"ok": True, "name": name, "text": skill.read_text(encoding="utf-8")}
```

**第三步，正文进入消息。** [loop.py](../travel_assistant/loop.py#L10-L14) 和处理地图结果时一样，追加一条工具消息。

```python
result = run_tool(call)
messages.append({
    "role": "tool", "tool_call_id": call["id"], "content": result,
})
```

下一轮模型才能看到 `text` 里的六条指导。到这里为止，加载函数只读了一个文件。要查询地图、写行程、回读核对，模型还得分别请求对应工具。

### 2.5.3 固定任务，对照两份行程

`--skill` 提供指南，`--mcp` 切换资料读取入口，`--maps` 接入地图服务。三者可以组合。只开 `--skill` 时，即使指南提到了地图，也不会多出查询路线的工具。

[实验 2-4](https://github.com/datawhalechina/how-agentic/blob/2e7ad3f71eead145fff0537ed812f6ae79a02d39/code/chapter02/2-4_skill_adoption/README.md) 在两组中都开启地图。配套仓库将对照入口整合在 [main.py](https://github.com/Liu567MAY/How-Agentic-Companion/blob/c79358ebe517bdf3850b5cb814160384be63332a/travel_assistant/main.py#L76-L98)，从仓库根目录执行 `python travel_assistant/main.py --compare-skill` 对应下面三行。

```python
task = args.task or CHECK_TASK
baseline = run_once(args, config, output / "baseline", task, skill=False)
guided = run_once(args, config, output / "guided", task, skill=True)
```

先对照两个目录的 `itinerary.md`，再按下面的顺序检查各自的 `messages.json`。

| 想确认什么 | 到哪里找证据 |
| --- | --- |
| 指南是否读到 | 将 `load_skill` 请求和同一 `tool_call_id` 的成功结果配对，检查正文 |
| 原路线是否超限 | 核对地点、分段距离和单位，再算总和 |
| 超限后有没有复查 | 看调整后是否再次请求步行路线，业务结果是否有效 |
| 保存结果是否符合要求 | 回读行程，检查必留地点、改前改后数据和来源 |

如果两组都满足约束，能否把成功归因于 Skill？如果只有一组超限，两组查询的地点和入口是否相同？

<a id="discovery"></a>

## 2.6 工具选择与组合

> **模型已经从目录里看到了 `save_plan`，为什么还保存不了行程？**

打开[交互演示](../visualizations/chapter02/demo/index.html#discovery)，选择「漏加载保存工具」。观察 `save_plan` 从登记到被调用的过程，找出是哪一行阻止了写入。

### 2.6.1 保存和回读为什么分开？

上节的行程有 3 公里步行上限。路线调整好之后，模型可能连续发出 `save_plan` 和 `read_plan` 两个请求。回到 [loop.py](../travel_assistant/loop.py#L10-L14)，看看模型在什么时候能改变主意。

```python
for call in calls:
    result = run_tool(call)
    messages.append({
        "role": "tool", "tool_call_id": call["id"], "content": result,
    })
```

如果模型在同一轮给出了两条请求，循环会依次执行，中间没有再问模型。要让它根据保存结果选择下一步，就得先把结果交回模型。保存成功时可以回读核对，版本冲突时则需要读取新内容、合并修改。

如果业务规定每次成功保存后都要立刻回读，可以把这两步封装在同一个函数里。本节保留独立工具，便于从记录中查清模型到底请求了哪些操作。

### 2.6.2 工具已登记，模型能看到多少？

[实验 2-5](https://github.com/datawhalechina/how-agentic/blob/2e7ad3f71eead145fff0537ed812f6ae79a02d39/code/chapter02/2-5_tool_visibility/README.md) 沿用相同的路线任务，两组都接入地图和旅行指南。在 [main.py](../travel_assistant/main.py#L93-L98) 里，唯一改变的开关是 `discovery`。

```python
full = run_once(args, config, output / "full", task, skill=True)
demand = run_once(args, config, output / "on_demand", task, skill=True, discovery=True)
```

**先看首轮。** 全量组有 9 个工具，包括读资料、搜索、行程读写、加载指南和 4 个地图工具。按需组在此基础上登记了第 10 个工具 `discover_tools`，并将 `registry.visible` 设为 `{"discover_tools"}`。于是首轮只发送这一个定义。

**再查目录。** [discovery.py](../travel_assistant/plugins/discovery.py#L4-L15) 的第一个分支直接从登记表取出名称和用途。

```python
if not names:
    return {"ok": True, "catalog": [
        {"name": name, "description": definition[0]}
        for name, definition in registry.tools.items() if name != "discover_tools"
    ]}
```

目录列出了 9 个名字。注意这里直接 `return` 了，`visible` 没有变化。此时在消息中搜索 `save_plan` 能找到它，在下一轮发给模型的 `tools` 里却找不到它。

**选中后再加载。** 假设模型接着请求 `discover_tools(names=["read_plan", "save_plan"])`。

```python
if any(name not in registry.tools for name in names):
    return {"ok": False, "error": "unknown_tool", "hint": "先查询目录，再选择其中的工具。"}
registry.visible.update(names)
```

这次调用后，可见集合里有发现入口和两个行程工具。若列表里混入一个不存在的名字，整批请求会在更新之前返回。加载 `save_plan` 只拿到了它的参数规则，此时磁盘上还没有新行程。

**最后看两个关口。** [definitions](../travel_assistant/registry.py#L21-L28) 每轮按集合筛选定义。`visible is None` 对应全量模式。

```python
def definitions(self):
    return [
        {"type": "function", "function": {
            "name": name, "description": description, "parameters": schema,
        }}
        for name, (description, schema, _) in self.tools.items()
        if self.visible is None or name in self.visible
    ]
```

即使模型猜对了工具名和参数，[execute](../travel_assistant/registry.py#L37-L46) 在调用函数之前还会检查一次。

```python
if self.visible is not None and name not in self.visible:
    raise ValueError("工具尚未加载")
_, schema, handler = self.tools[name]
Draft202012Validator(schema).validate(arguments)
result = handler(**arguments)
```

这条异常会被执行器捕获，模型收到的是通用错误提示。查原因时，把该轮 `tools` 与实际请求放在一起看。补齐定义后重新请求，保存函数仍然要核对文件版本。

### 怎么比较两组结果？

在仓库根目录执行 `python travel_assistant/main.py --compare-discovery`。对照同一次运行中的 `full/` 和 `on_demand/`，先检查结果，再比较开销。

| 要回答的问题 | 查看哪份记录 |
| --- | --- |
| 路线是否选了相同地点、检查了步行上限并保存回读？ | 对照 `itinerary.md` 与 `messages.json` 中的地图和行程结果 |
| 每轮发给模型哪些完整定义？ | 在 `requests.jsonl` 中逐行查看 `tools` |
| 查目录、加载定义和实际业务各调用几次？ | 在 `messages.json` 中按请求参数区分，不重复统计反馈 |
| 首轮少给定义能否降低总用量？ | 对照 `usage.jsonl` 中各轮服务报告的用量。缺失时记为未知 |

如果按需组首轮只给了一个定义，却在后面查了三次目录，还漏掉了回读工具，你会怎样评价这次工具选择？

<a id="overview"></a>

## 2.7 本章小结 · 完整执行流程

> **旅行助手从查资料走到保存行程，第一章的循环改了多少？**

打开[完整执行流程](../visualizations/chapter02/demo/index.html#overview)，在「第一章基础循环」和「第二章完整循环」之间切换。沿着左侧虚线回到 `messages`，看第二章多出的两个蓝色节点。模型调用前，Harness 把消息和可见工具定义组装到一起。模型提出请求后，登记表先检查可见性与参数，再把请求交给对应函数。顶部的连接和登记只在启动时组装一次。

看第 2 轮加载工具后的变化。登记表里已经有 8 个可见工具，第 2 轮发送的仍然只有 1 个定义。到第 3 轮组装输入时，模型才收到这 8 个定义。

两个视图各自记住当前步骤，点「对比循环」可以对照查看两份代码的执行顺序。

[第一章的 agent_loop](https://github.com/Liu567MAY/How-Agentic-Companion/blob/chapter-01/travel_assistant/main.py#L156-L169) 到了第二章，仍然靠 [loop.py](../travel_assistant/loop.py#L5-L14) 中这段逻辑前进。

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

变化藏在 `model` 和 `run_tool` 两个参数里。[Harness](../travel_assistant/harness.py#L56-L75) 每轮重新取得可见定义，把 `registry.execute` 交给循环。于是同一行 `run_tool(call)` 可以先查目录，下一轮再加载指南，之后还能请求独立进程读取资料。

### 跟着一条反馈走完一圈

这次模拟把前几节的能力组合到一个自定义任务里。旅客希望安排杭州两日游，首日从龙翔桥经断桥到平湖秋月，步行上限 3 公里，超限时可以去掉末站。地图距离为教学示例。

| 模型轮次 | 观察哪个变化 | 对应小节 |
| --- | --- | --- |
| 1～2 | 查目录后仍只有 1 个完整定义，加载 7 个工具后变为 8 个 | 2.6 工具发现 |
| 3～6 | 指南、A.md、B.md 和行程初始版本先后回填 | 2.5、2.4、2.3 |
| 7～12 | 三个地点各查一次候选和详情，准备步行端点 | 2.4 地图服务 |
| 13～15 | 两段共 3.3 公里，去掉末站后复查得到 1.9 公里 | 2.4、2.5 |
| 16～17 | 带上读取的版本保存，再回读核对首日路线与次日返程 | 2.3 行程读写 |
| 18 | 模型返回最终回答，没有新的工具请求 | 2.1 行动循环 |

试着停在第 14 轮。第二段的 1,400 米已经由地图工具返回，模型在哪一步才能据此判断超限？再点「下一步」，看这条结果怎样带着 `call_14` 进入 `messages`。

本例每轮只请求一个工具，最终有 2 条初始消息、18 条模型回复和 17 条工具反馈。如果模型在同一轮请求读取两份资料，哪些消息能合并到一条回复里，哪些反馈仍要分别保留？
