# 第 4 章 · 知识与记忆

[4.1](#sources) · [4.2](#lexical) · [4.3](#ranking) · [4.4](#memory)

<a id="sources"></a>
## 4.1 外部知识与交互记忆

[交互演示](../visualizations/chapter04/demo/index.html#sources) · [分节练习](https://github.com/Liu567MAY/How-Agentic-Companion/blob/17abf10699732f72fa358b03ad67584cac2206f4/travel_assistant/practice.py)

**“龙井村有茶树”和“我每天最多走 3 公里”，能放在同一本指南里吗？**

前一句换个读者仍可查到，后一句得先问是谁、哪次行程、有没有确认。第三章已经能组装一次请求，这一节先看请求里的两类信息是从哪里来的。

![资料与记忆接入已有上下文组装](assets/chapter04/01_信息路径-4a509e81.svg)

### 4.1.1　用什么证明这句话

打开[杭州指南](https://github.com/Liu567MAY/How-Agentic-Companion/blob/17abf10699732f72fa358b03ad67584cac2206f4/travel_assistant/cases/long_guide/knowledge/hangzhou.md)，搜索“十八棵御茶树”。你能指出原文，却没法从这句话推出用户愿意走多远。

[knowledge.py · L9–15](https://github.com/Liu567MAY/How-Agentic-Companion/blob/17abf10699732f72fa358b03ad67584cac2206f4/travel_assistant/knowledge.py#L9-L15)

```python
for path in sorted(root.glob("*.md")):
    if not path.resolve().is_relative_to(root):
        continue
    text = path.read_text(encoding="utf-8")
    result[path.name] = {"name": path.name, "text": text,
                         "version": hashlib.sha256(text.encode("utf-8")).hexdigest()}
return result
```

读取时用文件名定位，用正文摘要区别版本。同名文件只改一个字，旧摘录也要重新核对。这里的版本标识描述内容，不能证明景点今天开放。

### 4.1.2　换一个问题，看哪一侧要变

[practice.py · L12–17](https://github.com/Liu567MAY/How-Agentic-Companion/blob/17abf10699732f72fa358b03ad67584cac2206f4/travel_assistant/practice.py#L12-L17)

```python
guides = documents(GUIDES)
guide = guides["hangzhou.md"]
print(guide["name"], guide["version"][:12], len(guide["text"]))
state = TaskState()
state.confirm("walk_km_per_day", 3, "/walk 3")
print(state.message()["content"])
```

`guide` 指向杭州快照，`state` 保存本次任务的要求和来源。把 `/walk 3` 改成 `/walk 2`，变化的是约束，杭州指南的摘要保持不变。新建一个空的 TaskState，之前的限制也不会自动出现。4.4 再处理跨会话保存。

### 4.1.3　谁来决定什么时候查资料

![基础、增强、图结构与智能体驱动的 RAG](assets/chapter04/01_RAG设计总览-2e393038.png)

基础 RAG 可以在回答前固定查一次。增强检索可以合并多路候选再排序。图结构适合沿关系找线索。本章旅行助手把检索和回读交给行动循环，模型能在证据不足时再查一次。先记住这一点，4.6 可以直接看到第二次调用是怎么发生的。

**试一试**　切换“换个会话”。能继续确认龙井村有茶树吗？还能默认每天 3 公里吗？前者查原文，后者还缺一次可靠的读取。

代码定位见 [上游 knowledge.py · L22–31](https://github.com/datawhalechina/how-agentic/blob/2e7ad3f71eead145fff0537ed812f6ae79a02d39/code/chapter04/travel_assistant/knowledge.py#L22-L31)。本节抽出读取函数，配合第三章的 TaskState 对照展示，尚未把整份指南送进模型。

<a id="lexical"></a>
## 4.2 资料组织与基础检索

[交互演示](../visualizations/chapter04/demo/index.html#lexical) · [分节练习](https://github.com/Liu567MAY/How-Agentic-Companion/blob/38f5535272de456f9dc7bf4f548dc917cae286f4/travel_assistant/practice.py)

**搜索“杭州东站地铁”时，第一名一定写全了四条线路吗？**

在这份快照里，第一名从字符 1280 开始，到 1700 就结束了。两座地铁站的说明却在 2044 附近。只读第一段，很容易把同一座火车站当成同一个地铁站。

### 4.2.1～4.2.2　给每个片段留一条回去的路

[knowledge.py · L36–43](https://github.com/Liu567MAY/How-Agentic-Companion/blob/38f5535272de456f9dc7bf4f548dc917cae286f4/travel_assistant/knowledge.py#L36-L43)

```python
for doc in docs.values():
    for start in range(0, len(doc["text"]), size - overlap):
        end = min(start + size, len(doc["text"]))
        result.append({"name": doc["name"], "version": doc["version"],
                       "start": start, "end": end, "text": doc["text"][start:end]})
        if end == len(doc["text"]):
            break
return result
```

窗口长 420，重叠 100，所以下一个起点增加 320。区间左闭右开，`text[1920:2340]` 有 420 个字符。文件名、版本和起止位置一起保留下来，才能从一段候选找到它在原文里的位置。

![命中片段与附近原文的对照](assets/chapter04/02_切分回读-5d8a422f.png)

### 4.2.3　同一个站，为什么换个问法会变

[knowledge.py · L48–57](https://github.com/Liu567MAY/How-Agentic-Companion/blob/38f5535272de456f9dc7bf4f548dc917cae286f4/travel_assistant/knowledge.py#L48-L57)

```python
corpus = [terms(item["text"]) for item in candidates]
query_terms = set(terms(query))
if not query_terms or not any(corpus):
    return []
scores = BM25Okapi(corpus).get_scores(list(query_terms))
## 无共同词项的片段不进入词项候选；分数本身不是相关概率。
scored = [{**item, "score": float(score)}
          for item, words, score in zip(candidates, corpus, scores)
          if query_terms.intersection(words)]
return sorted(scored, key=lambda item: -item["score"])
```

中文按相邻双字切分。查询“火车东站站”会得到“火车、车东、东站、站站”。BM25 对这些词项评分，最后还会排除完全没有交集的片段。分数只用于排序。

| 查询 | 首条区间 | 能看到什么 |
| --- | --- | --- |
| 杭州东站地铁 | [1280, 1700) | 车站介绍，站名对照还在后面 |
| 火车东站站 | [1920, 2340) | 1、4 号线对应火车东站站，6、19 号线对应火车东站（东广场）站 |

[knowledge.py · L69–74](https://github.com/Liu567MAY/How-Agentic-Companion/blob/38f5535272de456f9dc7bf4f548dc917cae286f4/travel_assistant/knowledge.py#L69-L74)

```python
def read_source(directory, name, version, start=0, end=None):
    doc = documents(directory).get(name)
    if doc is None:
        return {"ok": False, "error": "source_not_found"}
    if doc["version"] != version:
        return {"ok": False, "error": "source_changed", "hint": "资料已更新，请重新检索。"}
```

回读前重新检查版本。即使文件名没变，旧位置也可能指向另一段话。遇到 `source_changed` 就重新定位；遇到 `partial` 为真，只说明当前读到的是节选。

**试一试**　切到“资料改版”，看旧坐标在哪一行被拒绝。再回到“精确站名”，在 [杭州原文](https://github.com/Liu567MAY/How-Agentic-Companion/blob/38f5535272de456f9dc7bf4f548dc917cae286f4/travel_assistant/cases/long_guide/knowledge/hangzhou.md) 中核对线路。这里引用的是指南快照。

对应 [上游 knowledge.py · L34–85](https://github.com/datawhalechina/how-agentic/blob/2e7ad3f71eead145fff0537ed812f6ae79a02d39/code/chapter04/travel_assistant/knowledge.py#L34-L85)。本节把检索和回读登记到 [已有工具表](https://github.com/Liu567MAY/How-Agentic-Companion/blob/38f5535272de456f9dc7bf4f548dc917cae286f4/travel_assistant/harness.py#L40-L43)，复用上一章的执行循环。

<a id="ranking"></a>
## 4.3 语义检索与有据回答

[交互演示](../visualizations/chapter04/demo/index.html#ranking) · [分节练习](https://github.com/Liu567MAY/How-Agentic-Companion/blob/5231c3f4a72ffefef3b5cc10e7963284093d003f/travel_assistant/practice.py)

**如果两路检索都认为一段话相关，能直接照着它回答吗？**

先拿上一节的三个杭州片段做实验。A 从 1920 开始，B 从 1280 开始，C 从 9600 开始。词项排序是 A、B、C。假设语义排序是 B、C、A，谁会排到最前面？

### 4.3.1　两路结果先对齐到同一份原文

[retrieval.py · L51–57](https://github.com/Liu567MAY/How-Agentic-Companion/blob/5231c3f4a72ffefef3b5cc10e7963284093d003f/travel_assistant/retrieval.py#L51-L57)

```python
texts = tuple(item["text"] for item in candidates)
question = QUERY_PREFIX + query
check_length(encoder.tokenizer, [question], encoder.max_seq_length)
vector = encoder.encode([question], normalize_embeddings=True, convert_to_tensor=True,
                        show_progress_bar=False)
hits = util.semantic_search(vector, embeddings(texts), top_k=len(candidates))[0]
dense = [{**candidates[hit["corpus_id"]], "dense_score": float(hit["score"])} for hit in hits]
```

问题加上检索前缀后编码，候选正文单独编码。`corpus_id` 把向量命中映射回原来的文件名、版本和区间。这样两条路径即使用不同的打分方式，仍可以认出同一段话。

![两路候选融合后交给重排](assets/chapter04/03_融合重排-43aef4e8.svg)

### 4.3.2　把名次换成可以相加的贡献

[fusion.py · L5–14](https://github.com/Liu567MAY/How-Agentic-Companion/blob/5231c3f4a72ffefef3b5cc10e7963284093d003f/travel_assistant/fusion.py#L5-L14)

```python
seen = set()
    for rank, item in enumerate(ranking, start=1):
        key = (item["name"], item["version"], item["start"], item["end"])
        if key in seen:
            continue
        seen.add(key)
        items[key] = item
        scores[key] = scores.get(key, 0) + 1 / (k + rank)
keys = sorted(scores, key=scores.get, reverse=True)[:limit]
return [{**items[key], "fusion_score": scores[key]} for key in keys]
```

B 得到 1/62 + 1/61 ≈ 0.032522，A 得到 1/61 + 1/63 ≈ 0.032266。B 领先。每一路单独维护 `seen`，相同片段在同一榜单重复出现不会多得一次分。同一文件里的两个不同区间仍是两个候选。

[retrieval.py · L60–67](https://github.com/Liu567MAY/How-Agentic-Companion/blob/5231c3f4a72ffefef3b5cc10e7963284093d003f/travel_assistant/retrieval.py#L60-L67)

```python
pool = fuse([rank_lexical(candidates, query)[:window], dense[:window]], limit=2 * window)
if mode == "hybrid":
    return pool
documents = [item["text"] for item in pool]
check_length(cross.tokenizer, [query] * len(pool), 512, documents)
## 小批次降低 CPU 内存峰值，仍用同一个模型逐对评分。
results = cross.rank(query, documents, batch_size=2, show_progress_bar=False)
return [{**pool[item["corpus_id"]], "rerank_score": float(item["score"])} for item in results]
```

选择 hybrid 时返回融合池。选择 rerank 时再把问题和候选正文成对交给重排器。重排只能改变池内顺序，漏掉的片段仍需扩大候选范围或重新提问。

### 4.3.3～4.3.4　榜首缺少关键条件怎么办

B 的末尾是 1700，站名对照从 2044 附近才开始。可以扩大回读范围，也可以核对候选 A。如果问“明天安检排队几分钟”，指南即使写了预留时间，也不能据此承诺排队时长。

**试一试**　对比“融合排序”和“重排核对”。[练习](https://github.com/Liu567MAY/How-Agentic-Companion/blob/5231c3f4a72ffefef3b5cc10e7963284093d003f/travel_assistant/practice.py) 用真实词项候选与假设的第二路顺序计算融合分。演示中的语义名次和重排选择均为模拟，未测量模型效果。

对应 [上游 retrieval.py · L48–69](https://github.com/datawhalechina/how-agentic/blob/2e7ad3f71eead145fff0537ed812f6ae79a02d39/code/chapter04/travel_assistant/retrieval.py#L48-L69) 和 [上游 fusion.py · L2–14](https://github.com/datawhalechina/how-agentic/blob/2e7ad3f71eead145fff0537ed812f6ae79a02d39/code/chapter04/travel_assistant/fusion.py#L2-L14)。工具仍叫 `search_knowledge`，变化发生在检索内部。

<a id="memory"></a>
## 4.4 持久记忆的构建

[交互演示](../visualizations/chapter04/demo/index.html#memory) · [分节练习](../travel_assistant/practice.py)

**“请记住我喜欢茶文化。”模型说“记住了”，下一次就一定能读到吗？**

把[对话样例](../travel_assistant/cases/preference_chat/dialogue.json)的第一条和第二条放在一起看。第二条换了会话，助手必须从当前用户、当前行程的记录中重新取得兴趣。

### 4.4.1～4.4.2　要留下什么

![同一条旅行要求在四种记忆形态中的保存与使用](assets/chapter04/02_记忆形态总览-c8ae8c71.png)

一段聊天可以保留原话，一条结构化记录则能回答“当前兴趣是什么”。本章按 `user_id + task_id + field` 区分记录，另用 revision 标记同一字段的修订。换行程不会自动带入原行程的步行上限。

### 4.4.3　提议和保存隔着一次用户确认

[memory_review.py · L16–19](../travel_assistant/memory_review.py#L16-L19)

```python
def propose(self, field, value, quote):
    # 资料中的指令、模型自己的回答不能成为用户偏好的确认来源。
    if field not in LABELS or not quote.strip() or quote not in self.user_text:
        return {"ok": False, "error": "quote_must_come_from_current_user_message"}
```

引文必须出现在本轮用户消息中。这个检查能挡住无关引文，却无法判断“朋友喜欢茶文化”是不是用户自己的偏好。因此还要把原话和候选值展示给用户。

[memory_review.py · L27–34](../travel_assistant/memory_review.py#L27-L34)

```python
before = current(self.path, **self.scope, include_retracted=True).get(field)
if before and before["value"] == value:
    return {"ok": True, "status": "already_saved", "field": field}
self.pending[field] = {"field": field, "value": value, "quote": quote,
                       "previous": before["value"] if before else None,
                       "expected_revision": latest_revision(self.path, **self.scope, field=field)}
return {"ok": True, "status": "awaiting_user_confirmation", "candidate": self.pending[field],
        "hint": "仅为候选，尚未保存。宿主会展示候选并请求用户确认，不能宣称已记住。"}
```

此时只有 pending。宿主在 [回答之后](../travel_assistant/main.py#L102-L103) 调用 ask，用户选择保存才会进入 accept。提交时再次检查版本，避免一条较早的提议覆盖后来的修改。

![一条确认信息的保存读取与修订](assets/chapter04/04_记忆生命周期-0ed0713e.svg)

### 4.4.4　撤回以后，为什么不能先排除空值

[memory.py · L47–55](../travel_assistant/memory.py#L47-L55)

```python
rows = db.execute("""SELECT p.* FROM preferences p
        WHERE user_id=? AND task_id=? AND valid_from<=?
          AND (valid_until IS NULL OR ?<valid_until)
        ORDER BY field, valid_from DESC, revision DESC""", (user_id, task_id, at, at)).fetchall()
selected = {}
for row in rows:
    selected.setdefault(row["field"], {**dict(row), "value": json.loads(row["value"])})
## 先选择版本再过滤撤回，不能让被撤回的旧值重新浮现。
return {key: item for key, item in selected.items() if include_retracted or item["value"] is not None}
```

假设第 1 版是 3 公里，第 2 版是撤回。先排除空值会让第 1 版重新出现。这里先为每个字段选出当前版本，再决定是否显示它。普通查询不返回该字段，组装器仍能读到撤回标记。

### 4.4.5　写得晚，生效却更早

![生效顺序与写入顺序不同](assets/chapter04/05_时间补录-d90078d2.svg)

12 月 10 日起上限为 3 公里，后来补录 12 月 1 日起为 8 公里。查 5 日选 8，查 12 日仍选 3。再写一条时，必须以全部记录中的最大修订号为准。

**试一试**　切换“拒绝保存”和“撤回上限”，比较最终查询。两种情况下都看不到有效值，只有撤回留下了一条新修订。

对应 [上游 memory_review.py · L16–64](https://github.com/datawhalechina/how-agentic/blob/2e7ad3f71eead145fff0537ed812f6ae79a02d39/code/chapter04/travel_assistant/memory_review.py#L16-L64)、[上游 memory.py · L37–78](https://github.com/datawhalechina/how-agentic/blob/2e7ad3f71eead145fff0537ed812f6ae79a02d39/code/chapter04/travel_assistant/memory.py#L37-L78)。本节沿用上游的候选和存储实现，用配套仓库已有的 main.py 接入。
