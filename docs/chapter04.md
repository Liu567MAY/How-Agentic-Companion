# 第 4 章 · 知识与记忆

[4.1](#sources)

<a id="sources"></a>
## 4.1 外部知识与交互记忆

[交互演示](../visualizations/chapter04/demo/index.html#sources) · [分节练习](../travel_assistant/practice.py)

**“龙井村有茶树”和“我每天最多走 3 公里”，能放在同一本指南里吗？**

前一句换个读者仍可查到，后一句得先问是谁、哪次行程、有没有确认。第三章已经能组装一次请求，这一节先看请求里的两类信息是从哪里来的。

![资料与记忆接入已有上下文组装](assets/chapter04/01_信息路径-4a509e81.svg)

### 4.1.1　用什么证明这句话

打开[杭州指南](../travel_assistant/cases/long_guide/knowledge/hangzhou.md)，搜索“十八棵御茶树”。你能指出原文，却没法从这句话推出用户愿意走多远。

[knowledge.py · L9–15](../travel_assistant/knowledge.py#L9-L15)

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

[practice.py · L12–17](../travel_assistant/practice.py#L12-L17)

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
