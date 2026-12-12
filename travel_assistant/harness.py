"""第 2.5 节教学重建：按需加载旅行指南，复用已有工具和行动循环。"""
import asyncio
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
async def assemble(search_client, output, *, mcp=False, maps=False, skill=False):
    registry = create_registry(search_client, output, maps=maps)
    hint = ""
    if skill:
        from plugins.skill import register_skill
        hint = register_skill(registry)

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
        yield registry, hint


async def run_agent(messages, config, search_client, output, *, mcp=False, maps=False, skill=False):
    async with assemble(search_client, output, mcp=mcp, maps=maps, skill=skill) as (registry, hint):
        if hint:
            messages[0]["content"] += "\n" + hint

        def model(current):
            return call_model(current, config, registry.definitions())

        # 同步循环在工作线程等待结果，让事件循环继续处理 MCP 请求。
        return await asyncio.to_thread(
            agent_loop, messages, model, registry.execute, 20 if maps else 10,
        )
