# 第 1 章：认识智能体

> **本章要弄明白的一件事：模型如何借助工具，分几步完成一项任务？**

一个旅行助手接到“安排杭州两日游”后，需要先知道旅客的偏好，再查找景点和交通信息，最后整理行程。模型能提出要做什么，但读取文件和搜索网页需要程序来执行。连接二者的，就是这一章的 **Agent Loop（智能体循环）**。

这份导读对应原教程[第 1 章](https://github.com/datawhalechina/how-agentic/blob/5ecd5d554b347f343a343622dc8763c0e5e8854e/docs/zh/part01/chapter01.md)，重点带读 [main.py](https://github.com/Liu567MAY/How-Agentic-Companion/blob/chapter-01/travel_assistant/main.py) 中的旅行助手。读者无需运行代码，也可以沿着任务、工具和消息的流转理解整个过程。

## 先看全貌

    用户任务与规则
         ↓
    程序把消息和工具说明交给模型
         ↓
    模型返回回答或工具请求
         ↓
    ├─ 有工具请求 → 程序执行工具 → 将结果写回消息 → 再次调用模型
    └─ 没有工具请求 → 返回回答，结束循环

原教程用下面这张图概括一般的智能体循环：

![原教程图 1-1：智能体通过模型决策、工具执行和结果反馈形成循环](https://raw.githubusercontent.com/datawhalechina/how-agentic/5ecd5d554b347f343a343622dc8763c0e5e8854e/docs/assets/chapter01/zh/01_%E6%99%BA%E8%83%BD%E4%BD%93%E5%BE%AA%E7%8E%AF_%E7%9F%A2%E9%87%8F_v1-435af8e0.svg)

*图片来自原教程图 1-1。图中无工具请求后还有一般性的“继续检查”；本章具体代码没有额外检查，而是直接返回回答。*

| 想了解什么 | 原教程 | 本项目代码 |
| --- | --- | --- |
| 智能体、环境和循环 | 1.1 | 下文“模型、程序和工具如何分工” |
| 上下文与信息获取 | 1.2 | 消息列表、读取工具及结果回写 |
| 旅行助手的任务和材料 | 1.3.1 | 任务常量、[A.md](../travel_assistant/documents/A.md)、[B.md](../travel_assistant/documents/B.md) |
| 模型与工具如何连接 | 1.3.2 | 工具定义、模型调用、工具执行 |
| 循环与一条运行轨迹 | 1.3.3～1.3.4 | agent_loop、main |
| 工作流与智能体 | 1.4 | 模型决策与程序约束的分工 |
| 循环与运行系统 | 1.5 | 循环与外围函数的关系 |

## 问题：怎样让模型知道旅行偏好？

任务写在 main.py 的 TASK 中：

    TASK = (
        "读取 A.md 中的旅行偏好和 B.md 中的行程约束，搜索相关资料，为我安排杭州两日游。"
        "给出路线、交通建议、预算估算和需确认的事项，并附实际搜索所得的来源链接。"
    )

A.md 记录喜欢的景点类型、交通方式和步行偏好；B.md 记录目的地、时间和预算等约束。这两份资料都在 documents 目录。

**文件存在于磁盘上，并不等于文件正文已经进入模型的输入。** 程序一开始只把系统规则和用户任务放进消息；模型需要提出读取请求，程序执行读取，再将正文作为工具结果交回，模型才能在后续调用中使用。

main 函数中的初始消息是：

    messages = [{"role": "system", "content": SYSTEM}, {"role": "user", "content": TASK}]

其中 SYSTEM 说明助手的任务规则，TASK 是具体需求。文件正文要通过后面的工具调用获得。

## 解决方案：模型、程序和工具如何分工？

| 谁 | 做什么 | 本章对应位置 |
| --- | --- | --- |
| 模型 | 根据收到的消息提出工具请求，或生成回答 | call_model 接收并返回模型消息 |
| 程序 | 组织消息、判断返回结果、安排工具执行 | main、agent_loop、run_tool |
| 工具 | 读取资料或搜索网页，返回具体结果 | read_document、search_web |

可以把一次循环理解为：**模型提出请求 → 程序执行 → 结果进入消息 → 模型继续判断**。模型不会因为看到了工具说明，就直接读到磁盘文件。

## 代码阅读 1：给模型一张工具清单

**对应原教程 1.3.2。** main.py 中的 TOOLS 描述了两个可用工具：read_document 和 search_web。下面是读取工具的完整声明：

    {
        "type": "function",
        "function": {
            "name": "read_document",
            "description": "读取资料目录内的 UTF-8 文本文件，返回文件名和正文。",
            "parameters": {
                "type": "object",
                "properties": {"name": {"type": "string", "minLength": 1}},
                "required": ["name"],
                "additionalProperties": False,
            },
        },
    },

这段声明告诉模型：工具叫什么、能做什么，以及调用时需要提供名为 name 的字符串参数。search_web 也有对应声明，它接收查询文本 query。

注意区分两部分：**工具声明告诉模型可以提出什么请求，Python 函数负责真正执行请求。** 声明本身不会读取文件。

call_model 把工具清单和当前消息一起放入请求：

    payload = {
        "model": config["BOOK_MODEL"], "messages": messages,
        "tools": TOOLS, "tool_choice": "auto", "stream": False,
    }

模型返回的消息可能包含工具请求，也可能直接包含回答。每次调用使用的 messages，都会反映此前已经追加的消息。

## 代码阅读 2：请求如何变成实际操作？

**对应原教程 1.3.2。** 模型发出工具请求后，run_tool 解析名称和参数，再选择对应函数。下面是其中的分支，省略了计数和异常处理：

    function = call["function"]
    name = function["name"]
    args = json.loads(function["arguments"])
    print("执行工具：", name)
    if name == "read_document" and isinstance(args, dict) and set(args) == {"name"}:
        result = read_document(args["name"])
    elif name == "search_web" and isinstance(args, dict) and set(args) == {"query"}:
        if counts["searches"] >= 4:
            result = {"ok": False, "error": "搜索次数已用尽，请根据已有资料回答并说明缺项。"}
        else:
            counts["searches"] += 1
            result = search_web(search_client, args["query"])
    else:
        raise ValueError("工具名称或参数字段无效")

read_document 会检查文件路径并读取正文；search_web 返回搜索结果中的标题、链接和摘要。run_tool 再将结果转换为 JSON 字符串，交给循环。工具参数无效、文件读取失败或搜索请求失败时，程序也会返回相应错误信息。

这就是模型与外部信息之间的桥梁：模型给出“调用哪个工具、传什么参数”，程序负责检查和执行。

## 代码阅读 3：循环在哪里？

**对应原教程 1.3.3。** 这段 agent_loop 是第一章最值得反复阅读的代码：

    def agent_loop(messages, model, run_tool, max_calls=6):
        for _ in range(max_calls):
            reply = model(messages)
            messages.append(reply)
            calls = reply.get("tool_calls") or []
            if not calls:
                return reply.get("content") or ""
            for call in calls:
                result = run_tool(call)
                # 工具结果通过调用 ID 对应到模型提出的请求。
                messages.append({
                    "role": "tool", "tool_call_id": call["id"], "content": result,
                })
        raise RuntimeError("已达到模型调用上限")

顺着代码看一轮：

1. **调用模型**：把当前 messages 交给 model。
2. **记录回复**：无论模型要求调用工具还是直接回答，先追加 reply。
3. **检查工具请求**：没有 tool_calls 就返回回复内容，循环结束。
4. **执行请求**：如果有多个工具请求，逐个交给 run_tool。
5. **写回结果**：每个结果作为一条 role 为 tool 的消息追加，通过 tool_call_id 对应原请求的 id。
6. **继续下一轮**：再次调用模型时，messages 已经包含之前的回复和工具结果。

循环最多调用模型 6 次；达到上限仍未返回，就抛出错误。run_tool 对工具调用次数也有上限，搜索最多 4 次。这些限制由程序实施，并不是模型自行决定的。

## 代码阅读 4：从入口到结果

**对应原教程 1.3.3。** main 函数准备初始消息和计数器，再把模型调用与工具执行交给循环。下面节选的是关键连接处：

    messages = [{"role": "system", "content": SYSTEM}, {"role": "user", "content": TASK}]
    counts = {"tools": 0, "searches": 0}

    def model(current_messages):
        return call_model(current_messages, config)

    def tools(call):
        return run_tool(call, search_client, counts)

    output = ROOT / "runs" / datetime.now().strftime("%Y%m%d-%H%M%S-%f")
    output.mkdir(parents=True)
    print("本次输出目录：", output)
    try:
        answer = agent_loop(messages, model, tools)
        (output / "answer.md").write_text(answer, encoding="utf-8")
        print(answer)
    finally:
        # 正常结束或发生错误时，都保留已经发生的请求与反馈。
        (output / "messages.json").write_text(
            json.dumps(messages, ensure_ascii=False, indent=2), encoding="utf-8",
        )

model 和 tools 是 main 内的两个小函数，分别把调用转给 call_model 和 run_tool。正常得到回答后，程序写入 answer.md；无论循环正常结束还是中途抛出异常，finally 都会尝试保存当时已有的 messages.json。

## 串起来：一条旅行助手轨迹

**对应原教程 1.3.4。** 上游教程给出过一条真实运行轨迹，并将结果摘要为下图。这是上游的一个案例，不代表每次运行都会采取相同的工具顺序或得到相同的结果。

![原教程图 1-3：旅行助手的一条执行轨迹](https://raw.githubusercontent.com/datawhalechina/how-agentic/5ecd5d554b347f343a343622dc8763c0e5e8854e/docs/assets/chapter01/zh/03_%E6%97%85%E8%A1%8C%E5%8A%A9%E6%89%8B%E6%89%A7%E8%A1%8C%E8%BD%A8%E8%BF%B9_%E7%9F%A2%E9%87%8F_v1-3ee9d4e5.svg)

*图片来自原教程图 1-3；各列概括上游案例中的一次模型调用，不等于程序固定安排的步骤。*

沿图看消息怎样增长：

| 调用 | 模型收到什么 | 模型提出什么 | 程序做什么 |
| --- | --- | --- | --- |
| 第 1 次 | 规则、任务和工具说明 | 请求读取 A.md、B.md | 读取两份文件，将两条结果写回 |
| 第 2 次 | 原有消息及两份文件正文 | 请求搜索候选地点 | 执行搜索并写回结果 |
| 第 3 次 | 已有消息及前次搜索结果 | 请求补充交通、参观资料 | 继续搜索并写回结果 |
| 第 4 次 | 前面累积的消息 | 返回行程建议，无工具请求 | 返回回答，结束循环 |

第一轮之后，消息列表包含最初的 system、user，模型提出两次工具请求的回复，以及两条工具结果；下一轮模型才因此能看到两份正文。

**结束不等于验证通过。** 原教程指出，程序并未实际计算路线步行长度；建议中的开放和预约信息也需要结合具体出行日期核查。

## 工作流、智能体和运行系统

**对应原教程 1.4～1.5。** 如果程序预先规定“读文件 → 搜一次 → 输出”，推进顺序主要由程序决定。本章的程序提供工具和调用限制，模型则根据当前消息决定请求哪个工具、使用什么参数，或返回回答。这是模型决策参与任务推进的地方。

这种选择仍在程序边界内：工具只有读取和搜索，工具调用最多 8 次、搜索最多 4 次，模型不能仅凭提出请求就获得其他执行能力。

agent_loop 是反复推进的核心；外围的模型调用、工具执行和输入组织共同支撑它运行。原教程将这样的外围组织称为 **Harness**。本章实现的是一个入门案例，原教程 1.5 中提到的检索、记忆等是后续扩展方向，不作本章已实现的功能。

## 回头检查一下

不看代码，试着回答：

1. 为什么 A.md 和 B.md 已经存在，模型仍需要请求读取？
2. 模型提出工具请求后，哪个函数负责选择并执行对应操作？
3. 工具结果通过什么方式进入下一次模型调用？tool_call_id 起什么作用？
4. agent_loop 什么时候返回？到达模型调用上限时发生什么？
5. 程序提供工具并限制次数，和模型自行选择下一步，各体现在哪里？

**阅读主线：** TASK 和初始 messages → TOOLS 和 call_model → run_tool、read_document、search_web → agent_loop → main 中的结果保存。

---

来源：[How-Agentic 第 1 章正文](https://github.com/datawhalechina/how-agentic/blob/5ecd5d554b347f343a343622dc8763c0e5e8854e/docs/zh/part01/chapter01.md)及其[旅行助手代码](https://github.com/datawhalechina/how-agentic/blob/5ecd5d554b347f343a343622dc8763c0e5e8854e/code/chapter01/travel_assistant/main.py)，固定于上游提交 5ecd5d5；图 1-1、图 1-3 引用同版本原图。原项目声明采用 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hans)。本仓库代码为适配目录调整过一处配置文件位置，详见仓库 README。
