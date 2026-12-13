# How-Agentic Companion

《从零开始设计智能体》的代码辅助导读。当前代码对应第 2 章 2.6 节，2.7 节回顾完整执行流程。使用 `git diff chapter-01 HEAD -- travel_assistant/` 查看从第一章到当前版本的变化。

原项目：[datawhalechina/how-agentic](https://github.com/datawhalechina/how-agentic) · [需求讨论](https://github.com/datawhalechina/how-agentic/issues/8)

## 章节与代码

| 章节 | 代码 | 导读 | 交互演示 |
| --- | --- | --- | --- |
| 第 1 章 · 认识智能体 | [chapter-01](https://github.com/Liu567MAY/How-Agentic-Companion/blob/chapter-01/travel_assistant/main.py) | [智能体循环](docs/chapter01.md) | [跟踪一次旅行任务](visualizations/chapter01/demo/index.html) |
| 第 2 章 · 工具与执行（2.1～2.2） | [728c536](https://github.com/Liu567MAY/How-Agentic-Companion/tree/728c536ac8fb5d34ea9cf3f970f013badca7d1e1/travel_assistant) | [工具登记与统一执行](docs/chapter02.md) | [对照三种读取结果](visualizations/chapter02/demo/index.html#registry) |
| 第 2 章 · 工具执行与恢复（2.3） | [行程工具](travel_assistant/plan_tools.py) | [保存与回读](docs/chapter02.md#recovery) | [版本冲突与反馈丢失](visualizations/chapter02/demo/index.html#recovery) |
| 第 2 章 · MCP 与能力接入（2.4） | [资料与地图服务](travel_assistant/plugins/) | [工具如何跨进程调用](docs/chapter02.md#mcp) | [本地与 MCP 对照](visualizations/chapter02/demo/index.html#mcp) |
| 第 2 章 · Skill 加载与采用（2.5） | [旅行指南](travel_assistant/plugins/skills/travel-plan/SKILL.md) | [加载与采用](docs/chapter02.md#skill) | [对照步行行程](visualizations/chapter02/demo/index.html#skill) |
| 第 2 章 · 工具选择与组合（2.6） | [工具发现](travel_assistant/plugins/discovery.py) | [工具可见范围](docs/chapter02.md#discovery) | [全量与按需对照](visualizations/chapter02/demo/index.html#discovery) |
| 第 2 章 · 本章小结（2.7） | [行动循环](travel_assistant/loop.py) | [跟踪一条工具反馈](docs/chapter02.md#overview) | [两章完整循环对照](visualizations/chapter02/demo/index.html#overview) |

## 来源与版本

两章导读参考了 Datawhale《从零开始设计智能体》的对应章节，插图沿用下列版本的原图。

第一章代码参考原项目提交 [`5ecd5d5`](https://github.com/datawhalechina/how-agentic/tree/5ecd5d554b347f343a343622dc8763c0e5e8854e/code/chapter01)：`main.py` 从脚本所在目录读取配置，和上游相比有一处路径调整；资料来自上游。原项目 README 声明使用 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hans) 许可；引用或改编时保留出处和适用许可信息。

第二章 2.1～2.2 节参考[上游代码 2e7ad3f](https://github.com/datawhalechina/how-agentic/tree/2e7ad3f71eead145fff0537ed812f6ae79a02d39/code/chapter02/travel_assistant)，按教学顺序重建了仅接入读取和搜索工具的中间版本。2.3 节沿用同一上游版本的 `plan_tools.py`，在当前同步入口接入行程读写。2.4 节沿用同一版本的资料服务、客户端桥接和地图模块，将路线实验整合进现有入口。2.5 节沿用上游的加载函数和旅行指南，在现有入口增加两组对照。2.6 节沿用上游登记表和发现工具，将实验 2-5 整合到现有入口。演示使用对应阶段的源码快照和模拟轨迹。
