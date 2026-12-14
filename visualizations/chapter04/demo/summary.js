lessons.summary = {
 title: "4.6 本章小结", N: 6,
 chapterSource: {
  "harness": [
    "\"\"\"第四章：沿用行动循环，在工具登记和输入组装处接入新来源。\"\"\"",
    "import asyncio",
    "import json",
    "from contextlib import AsyncExitStack, asynccontextmanager",
    "",
    "from loop import agent_loop",
    "from model_client import call_model",
    "from plan_tools import register_plan_tools",
    "from registry import TEXT, ToolRegistry, object_schema",
    "from travel_tools import read_document, search_web",
    "",
    "",
    "def create_registry(search_client, output, *, maps=False):",
    "    registry = ToolRegistry(max_tools=32 if maps else 16)",
    "    search_count = 0",
    "",
    "    def search(query):",
    "        nonlocal search_count",
    "        if search_count >= 4:",
    "            return {\"ok\": False, \"error\": \"搜索次数已用尽，请根据已有资料回答并说明缺项。\"}",
    "        if search_client is None:",
    "            return {\"ok\": False, \"error\": \"未配置搜索服务，不能声称取得了网页资料。\"}",
    "        search_count += 1",
    "        return search_web(search_client, query)",
    "",
    "    registry.add(\"search_web\", \"搜索网页，返回标题、链接和摘要。\",",
    "                 object_schema(query={**TEXT, \"maxLength\": 200}), search)",
    "    register_plan_tools(registry, output)",
    "    return registry",
    "",
    "",
    "@asynccontextmanager",
    "async def assemble(search_client, output, *, config=None, review=None, mcp=False, maps=False, skill=False, discovery=False):",
    "    registry = create_registry(search_client, output, maps=maps)",
    "    config = config or {}",
    "    hint = \"\"",
    "    if skill:",
    "        from plugins.skill import register_skill",
    "        hint = register_skill(registry)",
    "    if \"knowledge_dir\" in config:",
    "        from knowledge import register_knowledge",
    "        from retrieval import make_ranker",
    "        ranker = make_ranker(config.get(\"retrieval\", {}))",
    "        register_knowledge(registry, config[\"knowledge_dir\"], ranker=ranker)",
    "        hint += \"\\n先用 search_knowledge 定位，再用 read_source 核对条件。引用文件名、版本和字符区间。只根据实际回读内容回答，不能把指南快照当作实时信息。\"",
    "    if \"memory_path\" in config:",
    "        from memory import register_memory",
    "        register_memory(registry, config[\"memory_path\"], **config[\"scope\"])",
    "        if review is not None:",
    "            review.register(registry)",
    "        hint += \"\\n按本行程的确认记录回答，本轮明确要求优先。只为用户明确要求长期保存的偏好提出候选。用户确认前不得宣称已保存。\"",
    "    if \"knowledge_dir\" in config:",
    "        hint += \"\\n遇到 source_changed 请重新检索并回读，不能继续引用旧版本。\"",
    "",
    "    async with AsyncExitStack() as stack:",
    "        if mcp:",
    "            from plugins.mcp_bridge import document_service",
    "            await stack.enter_async_context(document_service(registry))",
    "        else:",
    "            registry.add(\"read_document\", \"读取资料目录内的 UTF-8 文本文件，返回文件名和正文。\",",
    "                         object_schema(name=TEXT), read_document)",
    "        if maps:",
    "            from plugins.maps import map_service",
    "            await stack.enter_async_context(map_service(registry))",
    "        if discovery:",
    "            from plugins.discovery import register_discovery",
    "            hint = (hint + \"\\n\" + register_discovery(registry)).strip()",
    "        yield registry, hint",
    "",
    "",
    "def build_input(builder, messages, tools, config):",
    "    if \"knowledge_dir\" in config:",
    "        from knowledge import refresh_evidence",
    "        messages = refresh_evidence(messages, config[\"knowledge_dir\"])",
    "    if \"memory_path\" in config:",
    "        from memory import build_with_memory",
    "        return build_with_memory(builder, messages, tools, config[\"memory_path\"], **config[\"scope\"])",
    "    return builder.build(messages, tools)",
    "",
    "",
    "async def run_agent(messages, config, search_client, output, builder, *, review=None, mcp=False, maps=False, skill=False, discovery=False):",
    "    async with assemble(",
    "        search_client, output, config=config, review=review, mcp=mcp, maps=maps, skill=skill, discovery=discovery,",
    "    ) as (registry, hint):",
    "        builder.archive.register(registry)",
    "        if hint and len(messages) == 2:",
    "            messages[0][\"content\"] += \"\\n\" + hint",
    "",
    "        def model(current):",
    "            tools = registry.definitions()",
    "            view, diagnostics = build_input(builder, current, tools, config)",
    "            request = {\"messages\": view, \"tools\": tools}",
    "            with (output / \"requests.jsonl\").open(\"a\", encoding=\"utf-8\") as stream:",
    "                stream.write(json.dumps(request, ensure_ascii=False) + \"\\n\")",
    "            with (output / \"diagnostics.jsonl\").open(\"a\", encoding=\"utf-8\") as stream:",
    "                stream.write(json.dumps(diagnostics, ensure_ascii=False) + \"\\n\")",
    "            reply, usage = call_model(view, config, tools)",
    "            with (output / \"usage.jsonl\").open(\"a\", encoding=\"utf-8\") as stream:",
    "                stream.write(json.dumps(usage, ensure_ascii=False) + \"\\n\")",
    "            return reply",
    "",
    "        # 同步循环在工作线程等待结果，让事件循环继续处理 MCP 请求。",
    "        return await asyncio.to_thread(",
    "            agent_loop, messages, model, registry.execute, 20 if maps else 10,",
    "        )"
  ],
  "knowledge": [
    "\"\"\"扫描本地 Markdown，按词项检索；返回可回查的原文位置和版本。\"\"\"",
    "import copy",
    "import hashlib",
    "import json",
    "from pathlib import Path",
    "import re",
    "from rank_bm25 import BM25Okapi",
    "",
    "from registry import object_schema, TEXT",
    "",
    "",
    "def terms(text):",
    "    # 中文采用相邻双字，英文按词切分；查询和材料使用相同规则。",
    "    result = re.findall(r\"[a-z0-9]+\", text.lower())",
    "    for part in re.findall(r\"[\\u4e00-\\u9fff]+\", text):",
    "        result.extend(part[i:i + 2] for i in range(len(part) - 1))",
    "        if len(part) == 1:",
    "            result.append(part)",
    "    return result",
    "",
    "",
    "def documents(directory):",
    "    root = Path(directory).resolve()",
    "    result = {}",
    "    for path in sorted(root.glob(\"*.md\")):",
    "        if not path.resolve().is_relative_to(root):",
    "            continue",
    "        text = path.read_text(encoding=\"utf-8\")",
    "        result[path.name] = {\"name\": path.name, \"text\": text,",
    "                             \"version\": hashlib.sha256(text.encode(\"utf-8\")).hexdigest()}",
    "    return result",
    "",
    "",
    "def chunks(docs, size=420, overlap=100):",
    "    if not 0 <= overlap < size:",
    "        raise ValueError(\"重叠量须小于片段长度\")",
    "    result = []",
    "    for doc in docs.values():",
    "        for start in range(0, len(doc[\"text\"]), size - overlap):",
    "            end = min(start + size, len(doc[\"text\"]))",
    "            result.append({\"name\": doc[\"name\"], \"version\": doc[\"version\"],",
    "                           \"start\": start, \"end\": end, \"text\": doc[\"text\"][start:end]})",
    "            if end == len(doc[\"text\"]):",
    "                break",
    "    return result",
    "",
    "",
    "def rank_lexical(candidates, query):",
    "    \"\"\"由现成 BM25 组件评分，将结果与原来的来源记录对应。\"\"\"",
    "    corpus = [terms(item[\"text\"]) for item in candidates]",
    "    query_terms = set(terms(query))",
    "    if not query_terms or not any(corpus):",
    "        return []",
    "    scores = BM25Okapi(corpus).get_scores(list(query_terms))",
    "    # 无共同词项的片段不进入词项候选；分数本身不是相关概率。",
    "    scored = [{**item, \"score\": float(score)}",
    "              for item, words, score in zip(candidates, corpus, scores)",
    "              if query_terms.intersection(words)]",
    "    return sorted(scored, key=lambda item: -item[\"score\"])",
    "",
    "",
    "def search(directory, query, limit=3, size=420, overlap=100, ranker=None):",
    "    if not query.strip() or not 1 <= limit <= 10:",
    "        raise ValueError(\"查询不能为空，候选数量为 1 到 10\")",
    "    candidates = chunks(documents(directory), size, overlap)",
    "    # 默认只用词项检索；加入其他排序器不改变工具协议。",
    "    ranking = (ranker or rank_lexical)(candidates, query)",
    "    return ranking[:limit]",
    "",
    "",
    "def read_source(directory, name, version, start=0, end=None):",
    "    doc = documents(directory).get(name)",
    "    if doc is None:",
    "        return {\"ok\": False, \"error\": \"source_not_found\"}",
    "    if doc[\"version\"] != version:",
    "        return {\"ok\": False, \"error\": \"source_changed\", \"hint\": \"资料已更新，请重新检索。\"}",
    "    length = len(doc[\"text\"])",
    "    if end is None:",
    "        end = min(start + 2000, length)",
    "    if (type(start) is not int or type(end) is not int",
    "            or not 0 <= start < end <= length or end - start > 2000):",
    "        return {\"ok\": False, \"error\": \"invalid_range\", \"length\": length,",
    "                \"hint\": \"按检索命中的字符位置回读，每次最多 2000 字符；end 不包含在范围内。\"}",
    "    return {\"ok\": True, **doc, \"text\": doc[\"text\"][start:end],",
    "            \"start\": start, \"end\": end, \"length\": length, \"partial\": start > 0 or end < length}",
    "",
    "",
    "def refresh_evidence(messages, directory):",
    "    \"\"\"在提交新输入前移除已失效的工具证据，完整历史保持原样。\"\"\"",
    "    view = copy.deepcopy(messages)",
    "    latest = documents(directory)",
    "    calls = {}",
    "    for message in view:",
    "        for call in message.get(\"tool_calls\") or []:",
    "            calls[call[\"id\"]] = call[\"function\"][\"name\"]",
    "        if message[\"role\"] != \"tool\":",
    "            continue",
    "        tool = calls.get(message.get(\"tool_call_id\"))",
    "        if tool not in {\"search_knowledge\", \"read_source\", \"read_archive\"}:",
    "            continue",
    "        try:",
    "            result = json.loads(message[\"content\"])",
    "            # read_archive 可能回读了此前的检索工具结果。",
    "            evidence = json.loads(result[\"text\"]) if tool == \"read_archive\" else result",
    "        except (KeyError, TypeError, ValueError):",
    "            continue",
    "        if not isinstance(evidence, dict):",
    "            continue",
    "        items = evidence.get(\"hits\", [evidence])",
    "        stale = [item[\"name\"] for item in items if isinstance(item, dict)",
    "                 and \"name\" in item and \"version\" in item",
    "                 and latest.get(item[\"name\"], {}).get(\"version\") != item[\"version\"]]",
    "        if stale:",
    "            message[\"content\"] = json.dumps({",
    "                \"ok\": False, \"error\": \"source_changed\", \"sources\": sorted(set(stale)),",
    "                \"hint\": \"这些资料已更新或删除，请重新检索并回读；旧结果不再作为当前依据。\",",
    "            }, ensure_ascii=False)",
    "    return view",
    "",
    "",
    "def register_knowledge(registry, directory, size=420, overlap=100, ranker=None):",
    "    def retrieve(query):",
    "        return {\"ok\": True, \"query\": query,",
    "                \"hits\": search(directory, query, size=size, overlap=overlap, ranker=ranker)}",
    "",
    "    registry.add(\"search_knowledge\", \"检索本地资料，返回候选片段、文件名、版本和位置。\",",
    "                 object_schema(query={**TEXT, \"maxLength\": 200}), retrieve)",
    "    schema = object_schema(name=TEXT, version=TEXT)",
    "    schema[\"properties\"].update(start={\"type\": \"integer\", \"minimum\": 0},",
    "                                end={\"type\": \"integer\", \"minimum\": 1})",
    "    registry.add(\"read_source\", \"按文件名、版本和字符位置回读原文。短文可省略位置；长文应围绕命中 start/end 扩展上下文，每次最多 2000 字符。partial 表示尚未读完整篇；版本变化须重新检索。\",",
    "                 schema, lambda name, version, start=0, end=None:",
    "                 read_source(directory, name, version, start, end))"
  ],
  "loop": [
    "\"\"\"沿用第一章的行动循环；插件不改变这里的调用顺序。\"\"\"",
    "",
    "def agent_loop(messages, model, run_tool, max_calls=6):",
    "    for _ in range(max_calls):",
    "        reply = model(messages)",
    "        messages.append(reply)",
    "        calls = reply.get(\"tool_calls\") or []",
    "        if not calls:",
    "            return reply.get(\"content\") or \"\"",
    "        for call in calls:",
    "            result = run_tool(call)",
    "            messages.append({",
    "                \"role\": \"tool\", \"tool_call_id\": call[\"id\"], \"content\": result,",
    "            })",
    "    raise RuntimeError(\"已达到模型调用上限\")"
  ],
  "practice": [
    "\"\"\"第四章分节练习。只读取本地快照，示例写入临时目录。\"\"\"",
    "from pathlib import Path",
    "from tempfile import TemporaryDirectory",
    "",
    "from context import TaskState",
    "from knowledge import documents",
    "",
    "GUIDES = Path(__file__).resolve().parent / \"cases/long_guide/knowledge\"",
    "",
    "",
    "def main():",
    "    guides = documents(GUIDES)",
    "    guide = guides[\"hangzhou.md\"]",
    "    print(guide[\"name\"], guide[\"version\"][:12], len(guide[\"text\"]))",
    "    state = TaskState()",
    "    state.confirm(\"walk_km_per_day\", 3, \"/walk 3\")",
    "    print(state.message()[\"content\"])",
    "",
    "    from knowledge import search, read_source",
    "    hits = search(GUIDES, \"火车东站站\")",
    "    hit = hits[0]",
    "    excerpt = read_source(GUIDES, hit[\"name\"], hit[\"version\"], hit[\"start\"], hit[\"end\"])",
    "    print(hit[\"start\"], hit[\"end\"], excerpt[\"text\"])",
    "",
    "    from fusion import fuse",
    "    # 仅演示两个榜单如何合并，第二路名次为假设值。",
    "    example = [hits[1], hits[2], hits[0]]",
    "    for item in fuse([hits, example]):",
    "        print(item[\"name\"], item[\"start\"], round(item[\"fusion_score\"], 6))",
    "",
    "    from memory import current, confirm",
    "    from memory_review import MemoryReview",
    "    with TemporaryDirectory() as tmp:",
    "        path = Path(tmp) / \"preferences.sqlite\"",
    "        scope = {\"user_id\": \"u1\", \"task_id\": \"hangzhou\"}",
    "        review = MemoryReview(path, scope, \"请记住我喜欢茶文化\")",
    "        review.propose(\"travel_interests\", [\"茶文化\"], \"喜欢茶文化\")",
    "        assert not current(path, **scope)",
    "        review.accept(\"travel_interests\")  # 模拟用户选择保存",
    "        print(current(path, **scope))",
    "        confirm(path, **scope, field=\"travel_interests\", value=[\"历史建筑\"],",
    "                source=\"这次兴趣改为历史建筑\", expected_revision=1)",
    "        print(current(path, **scope))",
    "",
    "        import json",
    "        from context import Archive, ContextBuilder",
    "        from harness import build_input",
    "        config = {\"memory_path\": path, \"scope\": scope, \"knowledge_dir\": GUIDES}",
    "        builder = ContextBuilder(state, Archive(Path(tmp) / \"archive\"))",
    "        old = {**excerpt, \"version\": \"old\"}",
    "        history = [{\"role\": \"system\", \"content\": \"根据指南与偏好回答。\"},",
    "                   {\"role\": \"user\", \"content\": \"按我的兴趣推荐地点。\"},",
    "                   {\"role\": \"assistant\", \"content\": \"\", \"tool_calls\": [",
    "                       {\"id\": \"r1\", \"type\": \"function\", \"function\": {\"name\": \"read_source\", \"arguments\": \"{}\"}}]},",
    "                   {\"role\": \"tool\", \"tool_call_id\": \"r1\", \"content\": json.dumps(old, ensure_ascii=False)}]",
    "        view, _ = build_input(builder, history, [], config)",
    "        assert json.loads(view[-1][\"content\"])[\"error\"] == \"source_changed\"",
    "        assert json.loads(history[-1][\"content\"]) == old",
    "        print(view[1][\"content\"], view[-1][\"content\"])",
    "",
    "        # 只替换模型决策。登记、执行、消息回填和每轮输入组装都走本地实现。",
    "        from loop import agent_loop",
    "        from registry import ToolRegistry",
    "        from knowledge import register_knowledge",
    "        from memory import register_memory",
    "        registry = ToolRegistry()",
    "        register_knowledge(registry, GUIDES)",
    "        register_memory(registry, path, **scope)",
    "",
    "        def model(messages):",
    "            visible, _ = build_input(builder, messages, registry.definitions(), config)",
    "            result = json.loads(visible[-1][\"content\"])",
    "            if result.get(\"error\") == \"source_changed\":",
    "                assert \"历史建筑\" in visible[1][\"content\"]",
    "                name, args = \"search_knowledge\", {\"query\": \"富义仓\"}",
    "            elif \"hits\" in result:",
    "                best = result[\"hits\"][0]",
    "                name = \"read_source\"",
    "                args = {k: best[k] for k in (\"name\", \"version\", \"start\", \"end\")}",
    "            else:",
    "                assert result[\"ok\"] and \"公共仓储建筑群\" in result[\"text\"]",
    "                return {\"role\": \"assistant\", \"content\": (",
    "                    f\"富义仓保留了历史仓储建筑。依据 {result['name']} \"",
    "                    f\"{result['version'][:12]} [{result['start']}, {result['end']})。\"",
    "                    \"指南未提供这次步行距离，仍需核对 3 公里上限。\")}",
    "            print(name, args)",
    "            return {\"role\": \"assistant\", \"content\": \"\", \"tool_calls\": [",
    "                {\"id\": name, \"type\": \"function\", \"function\": {",
    "                    \"name\": name, \"arguments\": json.dumps(args, ensure_ascii=False)}}]}",
    "",
    "        print(agent_loop(history, model, registry.execute))",
    "",
    "",
    "if __name__ == \"__main__\":",
    "    main()"
  ]
},
 changes: {
  "practice": [
    "@@ -59,4 +59,36 @@",
    "         print(view[1][\"content\"], view[-1][\"content\"])",
    " ",
    "+        # 只替换模型决策。登记、执行、消息回填和每轮输入组装都走本地实现。",
    "+        from loop import agent_loop",
    "+        from registry import ToolRegistry",
    "+        from knowledge import register_knowledge",
    "+        from memory import register_memory",
    "+        registry = ToolRegistry()",
    "+        register_knowledge(registry, GUIDES)",
    "+        register_memory(registry, path, **scope)",
    "+",
    "+        def model(messages):",
    "+            visible, _ = build_input(builder, messages, registry.definitions(), config)",
    "+            result = json.loads(visible[-1][\"content\"])",
    "+            if result.get(\"error\") == \"source_changed\":",
    "+                assert \"历史建筑\" in visible[1][\"content\"]",
    "+                name, args = \"search_knowledge\", {\"query\": \"富义仓\"}",
    "+            elif \"hits\" in result:",
    "+                best = result[\"hits\"][0]",
    "+                name = \"read_source\"",
    "+                args = {k: best[k] for k in (\"name\", \"version\", \"start\", \"end\")}",
    "+            else:",
    "+                assert result[\"ok\"] and \"公共仓储建筑群\" in result[\"text\"]",
    "+                return {\"role\": \"assistant\", \"content\": (",
    "+                    f\"富义仓保留了历史仓储建筑。依据 {result['name']} \"",
    "+                    f\"{result['version'][:12]} [{result['start']}, {result['end']})。\"",
    "+                    \"指南未提供这次步行距离，仍需核对 3 公里上限。\")}",
    "+            print(name, args)",
    "+            return {\"role\": \"assistant\", \"content\": \"\", \"tool_calls\": [",
    "+                {\"id\": name, \"type\": \"function\", \"function\": {",
    "+                    \"name\": name, \"arguments\": json.dumps(args, ensure_ascii=False)}}]}",
    "+",
    "+        print(agent_loop(history, model, registry.execute))",
    "+",
    " ",
    " if __name__ == \"__main__\":"
  ]
},
 scenes: {
  "过期重查": [
    [
      "harness",
      71,
      78,
      "先重建本轮输入",
      "上次会话已确认喜欢历史建筑，本次任务要求每天最多 3 公里。旧资料需要重新核对。",
      "input",
      "历史建筑 · 3",
      {
        "input": {
          "兴趣": "历史建筑",
          "上限": 3
        }
      }
    ],
    [
      "knowledge",
      109,
      118,
      "旧位置失效",
      "工具消息仍与原调用配对，但内容换成了重新检索提示。",
      "error",
      "source_changed",
      {
        "error": "source_changed"
      }
    ],
    [
      "loop",
      5,
      7,
      "请求检索杭州的富义仓",
      "示例把地点作为补查线索。能否采信，仍取决于工具返回的来源。",
      "query",
      "富义仓",
      {
        "role": "assistant",
        "tool_calls": [
          {
            "id": "search_knowledge",
            "type": "function",
            "function": {
              "name": "search_knowledge",
              "arguments": "{\"query\": \"富义仓\"}"
            }
          }
        ]
      }
    ],
    [
      "knowledge",
      62,
      68,
      "找回杭州片段",
      "首条命中从 6400 开始。它携带文件名、位置和版本，供下次回读。",
      "hit",
      "hangzhou.md · 6400 · 6820",
      {
        "hit": {
          "file": "hangzhou.md",
          "start": 6400,
          "end": 6820
        }
      }
    ],
    [
      "loop",
      10,
      14,
      "候选回到消息列表",
      "工具调用 ID 让模型知道这条消息对应哪个问题。带着候选进入下一次输入组装。",
      "role",
      "tool · search_knowledge",
      {
        "role": "tool",
        "tool_call_id": "search_knowledge",
        "content": "{\"hits\": [{\"name\": \"hangzhou.md\", \"version\": \"8ab4a1cddd88\", \"start\": 6400, \"end\": 6820}]}"
      }
    ],
    [
      "practice",
      76,
      79,
      "用候选构造回读请求",
      "从命中结果取出四个字段，避免靠模型猜原文位置。",
      "read_source",
      "hangzhou.md · 8ab4a1cddd88 · 6400 · 6820",
      {
        "role": "assistant",
        "tool_calls": [
          {
            "id": "read_source",
            "type": "function",
            "function": {
              "name": "read_source",
              "arguments": "{\"name\": \"hangzhou.md\", \"version\": \"8ab4a1cddd88\", \"start\": 6400, \"end\": 6820}"
            }
          }
        ]
      }
    ],
    [
      "knowledge",
      75,
      85,
      "核对出处与内容",
      "原文确实提到古代城市公共仓储建筑群。尚无从出发地到富义仓的步行距离。",
      "text",
      "公共仓储建筑群",
      {
        "text": "公共仓储建筑群"
      }
    ],
    [
      "loop",
      10,
      14,
      "把核对后的证据写回",
      "回读结果和检索候选分属两次调用。下一轮再次检查版本和当前要求。",
      "role",
      "tool · read_source",
      {
        "role": "tool",
        "tool_call_id": "read_source",
        "content": "{\"ok\": true, \"partial\": true, \"text\": \"…古代城市公共仓储建筑群…\"}"
      }
    ],
    [
      "loop",
      7,
      9,
      "没有新工具请求，返回回答",
      "富义仓符合历史建筑兴趣。引用杭州指南 [6400, 6820)，保留 3 公里上限，步行距离仍待核对。",
      "answer",
      "推荐富义仓 · 距离待查",
      {
        "answer": "推荐富义仓 · 距离待查"
      }
    ]
  ],
  "跨城补查": [
    [
      "harness",
      71,
      78,
      "先重建本轮输入",
      "上次会话已确认喜欢历史建筑，本次任务要求每天最多 3 公里。旧资料需要重新核对。",
      "input",
      "历史建筑 · 3",
      {
        "input": {
          "兴趣": "历史建筑",
          "上限": 3
        }
      }
    ],
    [
      "knowledge",
      109,
      118,
      "旧位置失效",
      "工具消息仍与原调用配对，但内容换成了重新检索提示。",
      "error",
      "source_changed",
      {
        "error": "source_changed"
      }
    ],
    [
      "loop",
      5,
      7,
      "先按兴趣发起宽泛查询",
      "模拟模型直接把兴趣当作查询，看看前几条候选都来自哪里。",
      "query",
      "历史建筑",
      {
        "role": "assistant",
        "tool_calls": [
          {
            "id": "search_1",
            "type": "function",
            "function": {
              "name": "search_knowledge",
              "arguments": "{\"query\": \"历史建筑\"}"
            }
          }
        ]
      }
    ],
    [
      "knowledge",
      65,
      68,
      "候选落在另一座城市",
      "前三条都属于苏州。相关词匹配了，用户所在的城市却对不上。",
      "hits",
      "['苏州 0', '苏州 3200', '苏州 320']",
      {
        "hits": [
          "苏州 0",
          "苏州 3200",
          "苏州 320"
        ]
      }
    ],
    [
      "loop",
      10,
      14,
      "带着不匹配的结果再问一次",
      "把工具返回追加到历史中，下一轮缩小查询范围。",
      "tool_call_id",
      "search_1",
      {
        "tool_call_id": "search_1"
      }
    ],
    [
      "loop",
      5,
      7,
      "请求检索杭州的富义仓",
      "示例把地点作为补查线索。能否采信，仍取决于工具返回的来源。",
      "query",
      "富义仓",
      {
        "role": "assistant",
        "tool_calls": [
          {
            "id": "search_knowledge",
            "type": "function",
            "function": {
              "name": "search_knowledge",
              "arguments": "{\"query\": \"富义仓\"}"
            }
          }
        ]
      }
    ],
    [
      "knowledge",
      62,
      68,
      "找回杭州片段",
      "首条命中从 6400 开始。它携带文件名、位置和版本，供下次回读。",
      "hit",
      "hangzhou.md · 6400 · 6820",
      {
        "hit": {
          "file": "hangzhou.md",
          "start": 6400,
          "end": 6820
        }
      }
    ],
    [
      "loop",
      10,
      14,
      "候选回到消息列表",
      "工具调用 ID 让模型知道这条消息对应哪个问题。带着候选进入下一次输入组装。",
      "role",
      "tool · search_knowledge",
      {
        "role": "tool",
        "tool_call_id": "search_knowledge",
        "content": "{\"hits\": [{\"name\": \"hangzhou.md\", \"version\": \"8ab4a1cddd88\", \"start\": 6400, \"end\": 6820}]}"
      }
    ],
    [
      "practice",
      76,
      79,
      "用候选构造回读请求",
      "从命中结果取出四个字段，避免靠模型猜原文位置。",
      "read_source",
      "hangzhou.md · 8ab4a1cddd88 · 6400 · 6820",
      {
        "role": "assistant",
        "tool_calls": [
          {
            "id": "read_source",
            "type": "function",
            "function": {
              "name": "read_source",
              "arguments": "{\"name\": \"hangzhou.md\", \"version\": \"8ab4a1cddd88\", \"start\": 6400, \"end\": 6820}"
            }
          }
        ]
      }
    ],
    [
      "knowledge",
      75,
      85,
      "核对出处与内容",
      "原文确实提到古代城市公共仓储建筑群。尚无从出发地到富义仓的步行距离。",
      "text",
      "公共仓储建筑群",
      {
        "text": "公共仓储建筑群"
      }
    ],
    [
      "loop",
      10,
      14,
      "把核对后的证据写回",
      "回读结果和检索候选分属两次调用。下一轮再次检查版本和当前要求。",
      "role",
      "tool · read_source",
      {
        "role": "tool",
        "tool_call_id": "read_source",
        "content": "{\"ok\": true, \"partial\": true, \"text\": \"…古代城市公共仓储建筑群…\"}"
      }
    ],
    [
      "loop",
      7,
      9,
      "没有新工具请求，返回回答",
      "富义仓符合历史建筑兴趣。引用杭州指南 [6400, 6820)，保留 3 公里上限，步行距离仍待核对。",
      "answer",
      "推荐富义仓 · 距离待查",
      {
        "answer": "推荐富义仓 · 距离待查"
      }
    ]
  ]
},
 draw({i,j,edge,node,cap,panel,band,top,output}){
 top("06   /   AGENT LOOP","杭州两日游    ·    "+(j?"跨城补查":"过期重查"));
 let k=i-(j?3:0),early=j&&i>=2&&i<=4,call=early?i-2:(k-2)%3,done=i===steps.length-1;
 node(35,63,236,"知识",i<1?"上次的片段":k>=6?"富义仓 · 已核对":k>=3?"杭州 · 新候选":"旧版本失效",i===1,"blue");
 node(344,63,232,"记忆","兴趣 · 历史建筑",i===0,"blue");node(647,63,236,"任务状态","步行 ≤ 3 km",i===0,"blue");
 edge("M153 145V177H349V210",i<2);edge("M460 145V177H349V210",i===0);edge("M765 145V177H349V210",i===0);
 node(239,210,220,"组装输入","刷新证据与要求",i<2||call===2);edge("M459 251H526",call===0||done);
 node(526,210,193,"模型",done?"证据已足够":k>=5?"核对原文":"寻找依据",call===0||done);
 edge("M719 251H758",done);node(758,210,142,"回答","距离待查",done);
 edge("M623 292V384",call===1&&!done);cap(637,343,"请求工具");
 node(493,384,260,k>=5?"read_source":"search_knowledge",i<2?"等待请求":early?"历史建筑":k>=5?"[6400, 6820)":"富义仓",call===1&&!done,"blue");
 edge("M493 425H396",call===2);node(136,384,260,"工具结果",i<3?"等待检索":early||k===2?"苏州 · 需要补查":k>=6?"公共仓储建筑群":"杭州 · 6400",call===2);
 edge("M136 425H82Q62 425 62 405V271Q62 251 82 251H239",call===2);
 cap(84,333,"回填 messages","muted");cap(139,505,"调用 ID 配对    /    保留历史，下一轮重新组装","blue",17);
 }
};
