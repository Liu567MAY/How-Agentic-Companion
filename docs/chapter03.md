# 第 3 章 · 理解上下文

[3.1](#context) · [3.2](#state) · [3.3](#budget) · [3.4](#recover) · [3.5](#cache) · [3.6](#evaluate) · [3.7](#summary)

<a id="context"></a>
## 3.1 上下文与系统状态

[打开本节演示](../visualizations/chapter03/demo/index.html#context) · [查看本节代码](https://github.com/Liu567MAY/How-Agentic-Companion/tree/77f72658995efbd015c1a594d053e8625f70b508/travel_assistant)

> 旅行助手读完了 A.md。此时，模型已经知道旅客每天最多愿意走 8 公里了吗？

打开[分步演示](../visualizations/chapter03/demo/index.html#context)，在「读到正文」这一步停一下。左边的程序已经拿到了数字，右边上次发出的请求里却找不到它。沿着这条差异读代码，就能看清[原教程 3.1](https://github.com/datawhalechina/how-agentic/blob/2e7ad3f71eead145fff0537ed812f6ae79a02d39/docs/zh/part01/chapter03.md)里的三个对象。

### 3.1.1 一次调用的输入

第二章的 [Harness](https://github.com/Liu567MAY/How-Agentic-Companion/blob/chapter-02/travel_assistant/harness.py#L64-L68) 直接调用 `call_model(current, config, tools)`。第三章在同一位置插入了一个组装步骤。下面摘自 [harness.py](https://github.com/Liu567MAY/How-Agentic-Companion/blob/77f72658995efbd015c1a594d053e8625f70b508/travel_assistant/harness.py#L66-L74)，略去写入记录的几行。

```python
def model(current):
    tools = registry.definitions()
    view, diagnostics = builder.build(current, tools)
    request = {"messages": view, "tools": tools}
    # …
    reply, usage = call_model(view, config, tools)
```

这里的 `current` 就是循环传进来的 `messages`。3.1 演示的第一次请求只带着系统要求、用户任务和可用工具的定义。模型看得见 `read_document` 的参数说明，可以请求读取文件。每天的步行上限写在 [A.md](https://github.com/Liu567MAY/How-Agentic-Companion/blob/77f72658995efbd015c1a594d053e8625f70b508/travel_assistant/documents/A.md) 里，工具定义没有这条信息。

![图 3-1 消息和工具定义如何组成一次请求](assets/chapter03/03-01.svg)

原教程图 3-1 合并展示了两份资料。下面只追踪 A.md，看看工具返回之后，还要经过哪几行代码。

### 3.1.2 从系统状态到当前输入

在 [loop.py](https://github.com/Liu567MAY/How-Agentic-Companion/blob/77f72658995efbd015c1a594d053e8625f70b508/travel_assistant/loop.py#L10-L14) 里，先执行工具，再把结果和调用编号一起追加到历史。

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

打开 [ContextBuilder.build](https://github.com/Liu567MAY/How-Agentic-Companion/blob/77f72658995efbd015c1a594d053e8625f70b508/travel_assistant/context.py#L40-L52)，先看分轮，再看复制。下面是 3.1 的中间版本，后面的 3.3 会把最后一行改为按预算选择。

```python
system, turns = split_turns(messages)
if not turns:
    raise ValueError("缺少当前用户任务")

view = copy.deepcopy(system + [message for turn in turns for message in turn])
```

一次用户提问可以触发多次模型调用。上面的两次调用仍属于同一轮用户任务。[`split_turns`](https://github.com/Liu567MAY/How-Agentic-Companion/blob/77f72658995efbd015c1a594d053e8625f70b508/travel_assistant/context.py#L5-L37) 遇到工具请求就登记调用编号，遇到工具结果就用 `tool_call_id` 销掉对应编号。组装结束时若还有编号挂起，程序会在发送前报错。

切到演示里的「漏掉回填」。程序仍然读到了 A.md，但这次历史只有 3 条。检查 `pending`，能看到缺少结果的 `read-a`。这个分支模拟漏写一条消息，正常循环会执行上面的 `append`。

**为什么历史和视图的条数相等，还要复制？** 3.1 的教学版本先保留所有轮次。深拷贝让本次输入与后续历史独立，下一次追加工具结果时，先前的视图保持原样。可以并排核对 `messages.json` 中的最终历史、`requests.jsonl` 中每次请求的消息与工具，以及 `diagnostics.jsonl` 中组装时的条数。诊断数据留在程序里，不发送给模型。

<a id="state"></a>
## 3.2 上下文内容与任务状态

[打开本节演示](../visualizations/chapter03/demo/index.html#state) · [查看本节代码](https://github.com/Liu567MAY/How-Agentic-Companion/tree/5a38f100954f1b7a57ab5093ff1d094c6aa5e93f/travel_assistant)

> 同一行 `/walk 3`，旅客发来一次，景点公告里又出现一次。哪一次能修改行程？

[切换两种来源](../visualizations/chapter03/demo/index.html#state)。先让用户确认每天最多走 8 公里。接下来只改动一件事，让这行文字分别从用户入口和文件读取工具进入程序。

### 3.2.1 谁说的，管到哪里

沿着 [main.py 的 user_update](https://github.com/Liu567MAY/How-Agentic-Companion/blob/5a38f100954f1b7a57ab5093ff1d094c6aa5e93f/travel_assistant/main.py#L47-L66) 往下读。这里专门处理继续对话时的用户输入。普通提问直接返回，确认命令先解析字段、核对数值或时间，最后才调用下面这行。

```python
state.confirm(field, confirmed, text)
```

而工具走的是 [loop.py](https://github.com/Liu567MAY/How-Agentic-Companion/blob/5a38f100954f1b7a57ab5093ff1d094c6aa5e93f/travel_assistant/loop.py#L10-L14) 里的 `run_tool → messages.append`。同样的文字出现在工具正文里，程序只保存这条观察。它没有经过确认入口。

### 3.2.2 怎样保留最新要求

[TaskState](https://github.com/Liu567MAY/How-Agentic-Companion/blob/5a38f100954f1b7a57ab5093ff1d094c6aa5e93f/travel_assistant/context.py#L6-L18) 用字段名区分「覆盖」与「追加」。试着推演三条命令。

```python
state.confirm("walk_km_per_day", 8, "/walk 8")
state.confirm("walk_km_per_day", 3, "/walk 3")
state.confirm("return_by", "第二天 16:00 前返回龙翔桥取行李", "/return 16:00")
```

第二次写入覆盖了同一个字段。第三次写的是另一个字段，步行上限依然有效。对话历史保留修改过程，当前状态只保留两条有效要求及来源。

```python
state = [self.state.message()] if self.state.values else []
current = state + turns[-1]
```

这两行发生在[每次组装之前](https://github.com/Liu567MAY/How-Agentic-Companion/blob/5a38f100954f1b7a57ab5093ff1d094c6aa5e93f/travel_assistant/context.py#L64-L67)。此时旧消息仍在，当前要求另外放在本轮任务前。这里的确认命令是明确入口，普通自然语言消息不会自动被提取到状态表里。

### 3.2.3～3.2.4 哪些证据需要重读

| 要判断的事 | 应该核对什么 |
| --- | --- |
| 现在每天最多走多远 | `TaskState.values` 中的值与确认来源 |
| 是否已经保存行程 | `save_plan` 的返回结果和版本 |
| 文件里实际写了什么 | 用 `read_plan` 读回的正文和版本 |
| 旅行指南中的某条核验要求 | 若原文已离开视图，重新加载指南 |

工具定义只能说明能做什么。计划中的「准备保存」也不能证明文件已写入。遇到前后矛盾，先核对证据取得的时间和适用范围，再决定是否需要重新读取。

<a id="budget"></a>
## 3.3 输入预算与内容选择

[打开本节演示](../visualizations/chapter03/demo/index.html#budget) · [查看本节代码](https://github.com/Liu567MAY/How-Agentic-Companion/tree/42e0a3ce5c50a22ce6d291167b287a8549175b19/travel_assistant)

> 给助手多留一条旧消息，为什么有时候要多留四条？

### 3.3.1 字符数、token 和请求

[对比排版](../visualizations/chapter03/demo/index.html#budget)时，选择「排版与计数」。同一个对象 `{"km":3,"return":"16:00"}`，紧凑写法为 25 个字符，缩进两格后是 34 个字符。用本例的 `cl100k_base` 分别编码，得到 11 和 18 个 token。两份 JSON 解析后的值相同。

![消息展开为序列](assets/chapter03/03-02.png)

结构化消息还要经过模板展开。图中的角色与结束标记用于说明额外开销。本章 [estimate](https://github.com/Liu567MAY/How-Agentic-Companion/blob/42e0a3ce5c50a22ce6d291167b287a8549175b19/travel_assistant/context.py#L70-L73) 使用统一的参考口径，连工具定义一起计入估算。

```python
text = json.dumps({"messages": messages, "tools": tools}, ensure_ascii=False)
return len(self.encoding.encode(text, disallowed_special=()))
```

这组数适合在同一口径下做比较。服务端的真实用量要看返回记录。想比较不同分词器，可以继续读[上游实验 3-1](https://github.com/datawhalechina/how-agentic/tree/2e7ad3f71eead145fff0537ed812f6ae79a02d39/code/chapter03/3-1_tokenization)。

### 3.3.2 先给回答留位置

```python
self.limit = max_tokens - reserve_tokens
```

演示初始总量是 2,400，预留 1,500，可用于输入的是 900。滑块调的是扣完预留的额度。这里只控制发出请求前的检查，预留量不会直接成为模型生成参数。

### 3.3.3～3.3.4 哪一轮能留下来

打开[组装器](https://github.com/Liu567MAY/How-Agentic-Companion/blob/42e0a3ce5c50a22ce6d291167b287a8549175b19/travel_assistant/context.py#L75-L93)。必选部分先单独试算，超过限额就抛出 `ContextBudgetExceeded`。通过之后再考虑旧轮次。

```python
for turn in reversed(turns[:-1]):
    candidate = turn
    trial = system + candidate + selected + state + turns[-1]
    if self.estimate(trial, tools) > self.limit:
        break
    selected = candidate + selected
```

从近往远尝试，选中后往前插，所以最后发出时仍按时间顺序排列。遇到放不下的整轮就停，未继续挑选更早的短消息。

[拖动预算滑块](../visualizations/chapter03/demo/index.html#budget)。这里用 [make_history](https://github.com/Liu567MAY/How-Agentic-Companion/blob/42e0a3ce5c50a22ce6d291167b287a8549175b19/travel_assistant/practice.py#L9-L26) 构造五轮相同长度的资料核对，在 [sample](https://github.com/Liu567MAY/How-Agentic-Companion/blob/42e0a3ce5c50a22ce6d291167b287a8549175b19/travel_assistant/practice.py) 中加入两项确认要求。只登记 read_document，本节按原样保留完整轮次。悬在边界上的几次变化最容易看懂。

| 输入限额 | 发生的变化 |
| ---: | --- |
| 265 | 必选内容都放不下，停止提交 |
| 266 | 仅保留系统消息、确认状态和本轮任务 |
| 677 → 678 | 最近一轮整体进入，输入由 3 条变为 7 条 |
| 1,090 | 再加入一轮，共 11 条 |
| 2,326 | 五轮均保留，加上状态消息，共 23 条 |

每轮四条分别是用户、带工具调用的助手、工具结果、助手回复。单独留下工具结果会丢失来由。这些阈值只属于这份构造样例，换一份正文或多开放一个工具，就要重新估算。

<a id="recover"></a>
## 3.4 上下文压缩与恢复

[打开本节演示](../visualizations/chapter03/demo/index.html#recover) · [查看本节代码](https://github.com/Liu567MAY/How-Agentic-Companion/tree/a001c4fcb28b58b6512504767aa26dbc88d87204/travel_assistant)

> 只保留前 200 个字符，后面的返程依据还找得回来吗？

### 3.4.1 先保住原文

从这一节开始，练习才把文件内容重复八次，加入归档工具并压缩旧轮，预算数字会随之改变。

在[归档演示](../visualizations/chapter03/demo/index.html#recover)里，程序把 B.md 的读取结果重复八次，得到 2,328 个字符。点到第二步，观察同一条结果出现的三个位置。

![输入更新与归档回读](assets/chapter03/03-03.svg)

1. 完整历史中保留原始工具结果。
2. [compact](https://github.com/Liu567MAY/How-Agentic-Companion/blob/a001c4fcb28b58b6512504767aa26dbc88d87204/travel_assistant/context.py#L107-L117) 在旧轮次的深拷贝中处理超过 500 字符的工具正文。它保留前 200 个字符和回读标识。截取预览并不会提炼含义。
3. [Archive.save](https://github.com/Liu567MAY/How-Agentic-Companion/blob/a001c4fcb28b58b6512504767aa26dbc88d87204/travel_assistant/context.py#L36-L41) 用原文的 SHA-256 作为键，保存原文。相同内容可以共用同一份归档。

### 3.4.2 两个编号各管什么

```python
call = {"id": "recover-1", "type": "function", "function": {
    "name": "read_archive", "arguments": json.dumps({"key": marker["archive_key"]}),
}}
result = registry.execute(call)
```

[这次回读](https://github.com/Liu567MAY/How-Agentic-Companion/blob/a001c4fcb28b58b6512504767aa26dbc88d87204/travel_assistant/practice.py#L62-L76)有两个不同的标识。`archive_key` 说明取哪份内容，`recover-1` 用来配对这次新调用和它的结果。即使两次取的是同一份原文，调用仍然可以有不同的编号。

在演示里切换「归档缺失」和「原文变化」。前者找不到文件，后者读到的内容与键不匹配。两个分支都返回错误。若原文已无法核验，就应明确缺少什么信息。若整轮已被淘汰，当前输入也可能没有回读键，此时还需要从现有行程或原始资料重新取证。

### 3.4.3 接回行动循环

[main.py](https://github.com/Liu567MAY/How-Agentic-Companion/blob/a001c4fcb28b58b6512504767aa26dbc88d87204/travel_assistant/main.py#L79-L109) 在继续对话时保留同一份状态、历史和输出目录。[harness.py](https://github.com/Liu567MAY/How-Agentic-Companion/blob/a001c4fcb28b58b6512504767aa26dbc88d87204/travel_assistant/harness.py#L56-L76) 把回读注册为工具，每次模型调用都重新组装。拿到的完整原文现在属于当前轮，可能再次触及预算。练习实例把限额提高到 12,000 后重新检查；正常助手没有自动放宽预算的逻辑。

模拟一次连续修改。先要求「每天最多走 3 公里」，再确认「第二天 16:00 前返回」。旧行程仍然写着 17:00，应该以谁为准？先核对最新确认，再读旧文件取得版本，修改后按版本保存，最后回读。旧文件能告诉我们原来写了什么，当前确认决定这次要改成什么。

<a id="cache"></a>
## 3.5 缓存与计算复用

[打开本节演示](../visualizations/chapter03/demo/index.html#cache) · [查看本节代码](https://github.com/Liu567MAY/How-Agentic-Companion/tree/4bd916168d9321c717760763e16ea84c096f6aa9/travel_assistant)

> 两次输入都包含同一段旅行资料，为什么改动一个代号也会影响复用？

### 3.5.1～3.5.2 一次生成里的 KV 缓存

先把注意力放在一次回答内部。预填充处理已有输入，给出第一个待生成 token 的预测。下一步把新 token 送回去，新增位置要算自己的查询、键和值。历史位置的键和值可以继续使用。

![逐步解码与 KV 复用](assets/chapter03/03-04.svg)

[演示中的单头示例](../visualizations/chapter03/demo/index.html#cache)固定查询向量 `(1, 2)`。[compare_kv](https://github.com/Liu567MAY/How-Agentic-Companion/blob/4bd916168d9321c717760763e16ea84c096f6aa9/travel_assistant/cache_demo.py#L15-L26) 将三对旧的 K、V 和一对新值交给同一个注意力函数。

```python
full = attention(query, prefix + [new_pair])
cache = prefix.copy()
cache.append(new_pair)
reused = attention(query, cache)
stale = attention(query, cache[:-1])
```

前两条路径得到同一加权结果 6.55724。漏掉新增位置，结果变为 4.87189。这个缩小的例子直接给定 K、V，说明新查询仍要读哪些值。真实模型还要核对位置、掩码和词表输出，可看[实验 3-3](https://github.com/datawhalechina/how-agentic/tree/2e7ad3f71eead145fff0537ed812f6ae79a02d39/code/chapter03/3-3_kv_reuse)中的完整重算与增量路径。

保留计算结果需要存储空间。以同一精度存放 K 和 V 时，粗略字节数为 `2 × 层数 × 批大小 × 序列长度 × KV 头数 × 每头维度 × 每元素字节数`。例如单批、2 层、4 个 KV 头、每头 64 维、每元素 2 字节，512 个位置约占 1 MiB，尚未计入分配开销。解码更快仍然要付出预填充和缓存占用。

### 3.5.3～3.5.5 多次请求之间的共同前缀

切到「跨请求前缀」。[common_prefix](https://github.com/Liu567MAY/How-Agentic-Companion/blob/4bd916168d9321c717760763e16ea84c096f6aa9/travel_assistant/cache_demo.py#L29-L43) 从开头向后比较，遇到首个不同 token 就停止。用相同资料，分别把代号 A 改成 B。

![变化字段放在前后两处的差异](assets/chapter03/03-05.svg)

| 布局 | 两份文本各自长度 | 连续相同的开头 |
| --- | ---: | ---: |
| 代号在前 | 204 | 2 |
| 资料在前 | 204 | 202 |

这是本地对文本编码后的比较。服务是否真的复用还会受模型、模板、缓存粒度和保留时间影响。原教程[实验 3-4](https://github.com/datawhalechina/how-agentic/tree/2e7ad3f71eead145fff0537ed812f6ae79a02d39/code/chapter03/3-4_prefix_cache)检查了服务返回的命中字段。改变代号时，资料前置组在该次实验命中 1,408 个 token，代号前置组为 0。两套数字的测量对象不同。

调顺序前要检查语义。系统指令的作用范围、时间顺序和工具调用配对都必须保留。若旅客把返程时间改成 16:00，应当让最新要求送达，即便会缩短可复用的前缀。

<a id="evaluate"></a>
## 3.6 上下文设计与评价

[打开本节演示](../visualizations/chapter03/demo/index.html#evaluate) · [查看本节代码](https://github.com/Liu567MAY/How-Agentic-Companion/tree/87f56204fed710621b0b0b49502bdc46ab98c7d9/travel_assistant)

### 3.6.1 先确认比较的是同一件事

[对照演示](../visualizations/chapter03/demo/index.html#evaluate)分为「本地核对」和「教材实验」。前者检查组装器能否保住依据，后者继续检查真实任务的执行记录。

[本地核对](https://github.com/Liu567MAY/How-Agentic-Companion/blob/87f56204fed710621b0b0b49502bdc46ab98c7d9/travel_assistant/evaluate.py#L10-L46)重复使用同一份 22 条历史、确认状态和工具定义，只改变输入限额。此处已经启用 3.4 的归档与预览，和 3.3 直接保留旧轮次的输入不同。五轮工具返回的文本相同，表中回读数按消息计算。

| 可用输入 | 估算 token | 输入消息 | 确认状态 | 回读与原文一致 |
| ---: | ---: | ---: | --- | --- |
| 4,500 | 2,214 | 23 | 两项均在 | 5 / 5 |
| 900 | 654 | 7 | 两项均在 | 1 / 1 |
| 100 | 停止提交 | — | — | — |

为什么第一组多出了一条消息？`TaskState.message()` 把两个字段合成一条新消息。第二组只留下最近一轮，回读一致只证明保留的那一轮能恢复，不能推出所有旧资料都能被模型找到。

```python
confirmed = json.loads(view[-2]["content"].split("\\n", 1)[1])
report["state_matches"] = confirmed == state.values
```

当前样例的最后一轮只有一条用户任务，所以确认状态在倒数第二条。若最后一轮已经出现工具交互，这个位置就会变化。

再看[上游实验 3-2](https://github.com/datawhalechina/how-agentic/tree/2e7ad3f71eead145fff0537ed812f6ae79a02d39/code/chapter03/3-2_context_recovery)和原教程表 3-3。宽、紧两组首次请求分别估算为 20,117、9,353 个 token，消息分别是 30、11 条。两组完成修改都用了 4 次模型调用。两份方案写入了 3 公里与 16:00，但还要核查地铁换乘和景区内部步行。估算单次请求也无法代表整段任务的费用。

### 3.6.2 加一条「同行者不走楼梯」

沿着现有代码找四处检查点。

1. 在 `user_update` 增加独立字段和明确确认入口，让来源可追溯。
2. 连续读取几份资料后收紧预算，检查确认状态是否还在本次输入。
3. 查看路线工具的证据是否包含电梯或无障碍入口。若缺少信息，就保留「待确认」。
4. 回读最终行程，逐段核对上下车与进出站路径。单独写一句「避免楼梯」仍然不足以通过验收。

如果模型根本没收到约束，先排查组装。如果输入中有约束却排了楼梯，再检查路线证据和判断过程。这样可以把错误定位到具体环节。

<a id="summary"></a>
## 3.7 本章小结

[打开本节演示](../visualizations/chapter03/demo/index.html#summary) · [查看本节代码](https://github.com/Liu567MAY/How-Agentic-Companion/tree/chapter-03/travel_assistant/)

[回放完整循环](../visualizations/chapter03/demo/index.html#summary)。从第二章熟悉的 `agent_loop` 出发，跟着「第二天 16:00 前返回」再走一圈。

```python
tools = registry.definitions()
view, diagnostics = builder.build(current, tools)
request = {"messages": view, "tools": tools}
## 记录本次请求与诊断信息
reply, usage = call_model(view, config, tools)
```

| 停在哪里 | 先问什么 | 对照位置 |
| --- | --- | --- |
| 用户更新 | 3 公里是否还在，16:00 是否覆盖旧时间？ | [确认入口](https://github.com/Liu567MAY/How-Agentic-Companion/blob/chapter-03/travel_assistant/main.py#L47-L66) |
| 组装视图 | 必选内容放得下吗？哪一轮被保留？ | [输入预算](https://github.com/Liu567MAY/How-Agentic-Companion/blob/chapter-03/travel_assistant/context.py#L119-L137) |
| 模型请求回读 | 归档键能否找回原文？调用编号是否配对？ | [归档检查](https://github.com/Liu567MAY/How-Agentic-Companion/blob/chapter-03/travel_assistant/context.py#L43-L56) |
| 下一次调用 | 刚取回的证据进了哪一份请求？ | [循环回填](https://github.com/Liu567MAY/How-Agentic-Companion/blob/chapter-03/travel_assistant/loop.py#L5-L14) |
| 复用与验收 | 哪些开头可以复用？执行结果有没有满足用户要求？ | [前缀比较](https://github.com/Liu567MAY/How-Agentic-Companion/blob/chapter-03/travel_assistant/cache_demo.py#L29-L43) · [对照核验](https://github.com/Liu567MAY/How-Agentic-Companion/blob/chapter-03/travel_assistant/evaluate.py#L10-L32) |

试试「预算不足」。如果请求在组装时已经停止，就不会有新的模型回答，更不能据此推断文件已更新。回到最开始的问题，判断模型知道什么，最直接的证据是这一轮真正发出的请求。
