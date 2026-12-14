"""第四章：沿用行动循环，在工具登记和输入组装处接入新来源。"""
import asyncio
import json
from contextlib import AsyncExitStack, asynccontextmanager

from loop import agent_loop
from model_client import call_model
from plan_tools import register_plan_tools
from registry import TEXT, ToolRegistry, object_schema
from travel_tools import read_document, search_web


def create_registry(search_client, output, *, maps=False):
    registry = ToolRegistry(max_tools=32 if maps else 16)
    search_count = 0

    def search(query):
        nonlocal search_count
        if search_count >= 4:
            return {"ok": False, "error": "搜索次数已用尽，请根据已有资料回答并说明缺项。"}
        if search_client is None:
            return {"ok": False, "error": "未配置搜索服务，不能声称取得了网页资料。"}
        search_count += 1
        return search_web(search_client, query)

    registry.add("search_web", "搜索网页，返回标题、链接和摘要。",
                 object_schema(query={**TEXT, "maxLength": 200}), search)
    register_plan_tools(registry, output)
    return registry


@asynccontextmanager
async def assemble(search_client, output, *, config=None, review=None, mcp=False, maps=False, skill=False, discovery=False):
    registry = create_registry(search_client, output, maps=maps)
    config = config or {}
    hint = ""
    if skill:
        from plugins.skill import register_skill
        hint = register_skill(registry)
    if "knowledge_dir" in config:
        from knowledge import register_knowledge
        from retrieval import make_ranker
        ranker = make_ranker(config.get("retrieval", {}))
        register_knowledge(registry, config["knowledge_dir"], ranker=ranker)
        hint += "\n先用 search_knowledge 定位，再用 read_source 核对条件。引用文件名、版本和字符区间。只根据实际回读内容回答，不能把指南快照当作实时信息。"
    if "memory_path" in config:
        from memory import register_memory
        register_memory(registry, config["memory_path"], **config["scope"])
        if review is not None:
            review.register(registry)
        hint += "\n按本行程的确认记录回答，本轮明确要求优先。只为用户明确要求长期保存的偏好提出候选。用户确认前不得宣称已保存。"
    if "knowledge_dir" in config:
        hint += "\n遇到 source_changed 请重新检索并回读，不能继续引用旧版本。"

    async with AsyncExitStack() as stack:
        if mcp:
            from plugins.mcp_bridge import document_service
            await stack.enter_async_context(document_service(registry))
        else:
            registry.add("read_document", "读取资料目录内的 UTF-8 文本文件，返回文件名和正文。",
                         object_schema(name=TEXT), read_document)
        if maps:
            from plugins.maps import map_service
            await stack.enter_async_context(map_service(registry))
        if discovery:
            from plugins.discovery import register_discovery
            hint = (hint + "\n" + register_discovery(registry)).strip()
        yield registry, hint


def build_input(builder, messages, tools, config):
    if "knowledge_dir" in config:
        from knowledge import refresh_evidence
        messages = refresh_evidence(messages, config["knowledge_dir"])
    if "memory_path" in config:
        from memory import build_with_memory
        return build_with_memory(builder, messages, tools, config["memory_path"], **config["scope"])
    return builder.build(messages, tools)


async def run_agent(messages, config, search_client, output, builder, *, review=None, mcp=False, maps=False, skill=False, discovery=False):
    async with assemble(
        search_client, output, config=config, review=review, mcp=mcp, maps=maps, skill=skill, discovery=discovery,
    ) as (registry, hint):
        builder.archive.register(registry)
        if hint and len(messages) == 2:
            messages[0]["content"] += "\n" + hint

        def model(current):
            tools = registry.definitions()
            view, diagnostics = build_input(builder, current, tools, config)
            request = {"messages": view, "tools": tools}
            with (output / "requests.jsonl").open("a", encoding="utf-8") as stream:
                stream.write(json.dumps(request, ensure_ascii=False) + "\n")
            with (output / "diagnostics.jsonl").open("a", encoding="utf-8") as stream:
                stream.write(json.dumps(diagnostics, ensure_ascii=False) + "\n")
            reply, usage = call_model(view, config, tools)
            with (output / "usage.jsonl").open("a", encoding="utf-8") as stream:
                stream.write(json.dumps(usage, ensure_ascii=False) + "\n")
            return reply

        # 同步循环在工作线程等待结果，让事件循环继续处理 MCP 请求。
        return await asyncio.to_thread(
            agent_loop, messages, model, registry.execute, 20 if maps else 10,
        )
