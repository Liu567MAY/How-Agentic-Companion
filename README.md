# How-Agentic Companion

跟着《从零开始设计智能体》里的旅行助手，看看一次工具调用怎样从模型请求变成执行结果，又怎样回到下一轮对话。

原项目：[datawhalechina/how-agentic](https://github.com/datawhalechina/how-agentic) · [需求讨论](https://github.com/datawhalechina/how-agentic/issues/8)

点击章标题查看章末版本，点击表格中的代码链接查看当时的源码。

## [第一章 · 认识智能体](https://github.com/Liu567MAY/How-Agentic-Companion/tree/chapter-01)

| 主题 | 代码 | 导读 | 交互演示 |
| --- | --- | --- | --- |
| 旅行助手的第一次工具调用 | [旅行助手入口](https://github.com/Liu567MAY/How-Agentic-Companion/blob/chapter-01/travel_assistant/main.py) | [智能体循环](docs/chapter01.md) | [跟踪一次旅行任务](visualizations/chapter01/demo/index.html) |

## [第二章 · 工具与执行](https://github.com/Liu567MAY/How-Agentic-Companion/tree/chapter-02)

| 小节 | 代码 | 导读 | 交互演示 |
| --- | --- | --- | --- |
| 2.1～2.2 工具登记与统一执行 | [工具登记表与执行入口](https://github.com/Liu567MAY/How-Agentic-Companion/tree/df7365d65ca31d6798f3f3b5fefae1828f645a1f/travel_assistant) | [工具登记与统一执行](docs/chapter02.md) | [对照三种读取结果](visualizations/chapter02/demo/index.html#registry) |
| 2.3 工具执行与恢复 | [行程工具](https://github.com/Liu567MAY/How-Agentic-Companion/blob/460aa33ab9d73df60f767accc18717d4f2136fe8/travel_assistant/plan_tools.py) | [保存与回读](docs/chapter02.md#recovery) | [版本冲突与反馈丢失](visualizations/chapter02/demo/index.html#recovery) |
| 2.4 MCP 与能力接入 | [资料与地图服务](https://github.com/Liu567MAY/How-Agentic-Companion/tree/f4cda9ed2d40c55427c39f31342ff0225152c40b/travel_assistant/plugins) | [工具如何跨进程调用](docs/chapter02.md#mcp) | [本地与 MCP 对照](visualizations/chapter02/demo/index.html#mcp) |
| 2.5 Agent Skills 与能力组织 | [旅行指南](https://github.com/Liu567MAY/How-Agentic-Companion/blob/c79358ebe517bdf3850b5cb814160384be63332a/travel_assistant/plugins/skills/travel-plan/SKILL.md) | [加载与采用](docs/chapter02.md#skill) | [对照步行行程](visualizations/chapter02/demo/index.html#skill) |
| 2.6 工具选择与组合 | [工具发现](https://github.com/Liu567MAY/How-Agentic-Companion/blob/620147914478183d5fdcfa45c9c672562d46dae5/travel_assistant/plugins/discovery.py) | [工具可见范围](docs/chapter02.md#discovery) | [全量与按需对照](visualizations/chapter02/demo/index.html#discovery) |
| 2.7 本章小结 · 完整执行流程 | [行动循环](https://github.com/Liu567MAY/How-Agentic-Companion/blob/22ad379482ca0b450671d953615ba240ebd707c2/travel_assistant/loop.py) | [跟踪一条工具反馈](docs/chapter02.md#overview) | [两章完整循环对照](visualizations/chapter02/demo/index.html#overview) |

## [第三章 · 理解上下文](https://github.com/Liu567MAY/How-Agentic-Companion/tree/chapter-03)

| 小节 | 代码 | 导读 | 交互演示 |
| --- | --- | --- | --- |
| 3.1 上下文与系统状态 | [输入组装器](https://github.com/Liu567MAY/How-Agentic-Companion/blob/77f72658995efbd015c1a594d053e8625f70b508/travel_assistant/context.py) | [消息与输入](docs/chapter03.md#context) | [工具结果何时可见](visualizations/chapter03/demo/index.html#context) |
| 3.2 上下文内容与任务状态 | [确认入口](https://github.com/Liu567MAY/How-Agentic-Companion/blob/5a38f100954f1b7a57ab5093ff1d094c6aa5e93f/travel_assistant/main.py) | [要求与证据](docs/chapter03.md#state) | [用户确认与工具返回](visualizations/chapter03/demo/index.html#state) |
| 3.3 输入预算与内容选择 | [输入估算](https://github.com/Liu567MAY/How-Agentic-Companion/blob/42e0a3ce5c50a22ce6d291167b287a8549175b19/travel_assistant/context.py) | [必选与可选](docs/chapter03.md#budget) | [拖动输入限额](visualizations/chapter03/demo/index.html#budget) |
| 3.4 上下文压缩与恢复 | [回读练习](https://github.com/Liu567MAY/How-Agentic-Companion/blob/a001c4fcb28b58b6512504767aa26dbc88d87204/travel_assistant/practice.py) | [归档与回填](docs/chapter03.md#recover) | [回读成功与两类错误](visualizations/chapter03/demo/index.html#recover) |
| 3.5 缓存与计算复用 | [数值对照](https://github.com/Liu567MAY/How-Agentic-Companion/blob/4bd916168d9321c717760763e16ea84c096f6aa9/travel_assistant/cache_demo.py) | [KV 与前缀](docs/chapter03.md#cache) | [对比两种复用](visualizations/chapter03/demo/index.html#cache) |
| 3.6 上下文设计与评价 | [预算核验](https://github.com/Liu567MAY/How-Agentic-Companion/blob/87f56204fed710621b0b0b49502bdc46ab98c7d9/travel_assistant/evaluate.py) | [成本与质量](docs/chapter03.md#evaluate) | [本地核对与教材实验](visualizations/chapter03/demo/index.html#evaluate) |
| 3.7 本章小结 | [执行入口](https://github.com/Liu567MAY/How-Agentic-Companion/blob/chapter-03/travel_assistant/harness.py) | [跟踪确认状态](docs/chapter03.md#summary) | [完整循环与超限停止](visualizations/chapter03/demo/index.html#summary) |

## [第四章 · 知识与记忆](https://github.com/Liu567MAY/How-Agentic-Companion/tree/chapter-04)

| 小节 | 代码 | 导读 | 交互演示 |
| --- | --- | --- | --- |
| 4.1 外部知识与交互记忆 | [指南读取](https://github.com/Liu567MAY/How-Agentic-Companion/blob/17abf10699732f72fa358b03ad67584cac2206f4/travel_assistant/knowledge.py) | [信息来源](docs/chapter04.md#sources) | [切换会话](visualizations/chapter04/demo/index.html#sources) |
| 4.2 资料组织与基础检索 | [词项检索](https://github.com/Liu567MAY/How-Agentic-Companion/blob/38f5535272de456f9dc7bf4f548dc917cae286f4/travel_assistant/knowledge.py) | [切分与回读](docs/chapter04.md#lexical) | [定位地铁站名](visualizations/chapter04/demo/index.html#lexical) |
| 4.3 语义检索与有据回答 | [候选融合](https://github.com/Liu567MAY/How-Agentic-Companion/blob/5231c3f4a72ffefef3b5cc10e7963284093d003f/travel_assistant/fusion.py) | [融合与重排](docs/chapter04.md#ranking) | [对照两路名次](visualizations/chapter04/demo/index.html#ranking) |
| 4.4 持久记忆的构建 | [偏好存储](https://github.com/Liu567MAY/How-Agentic-Companion/blob/3c3b86cb20c65ecdad17b3c6b4bd275f9d7dc2a0/travel_assistant/memory.py) | [确认与撤回](docs/chapter04.md#memory) | [追踪修订和生效时间](visualizations/chapter04/demo/index.html#memory) |
| 4.5 知识与记忆的协同 | [输入刷新](https://github.com/Liu567MAY/How-Agentic-Companion/blob/25e115a77fdadee9adc0c4e5b7f9a1db10c876ba/travel_assistant/harness.py) | [证据与要求](docs/chapter04.md#refresh) | [对照偏好与资料更新](visualizations/chapter04/demo/index.html#refresh) |
| 4.6 本章小结 | [完整回放](https://github.com/Liu567MAY/How-Agentic-Companion/blob/chapter-04/travel_assistant/practice.py) | [四章串联](docs/chapter04.md#summary) | [重查与跨城补查](visualizations/chapter04/demo/index.html#summary) |

## 对比章节代码

从 [第一章](https://github.com/Liu567MAY/How-Agentic-Companion/tree/chapter-01/travel_assistant) 到 [第二章](https://github.com/Liu567MAY/How-Agentic-Companion/tree/chapter-02/travel_assistant)，旅行助手保留了原来的行动循环，把工具登记、参数校验和执行分派拆了出来。第三章在模型调用前加入上下文组装，第四章接入指南检索与跨会话偏好。以下命令只对比相邻两章的 Python 源码，包含子目录中的 `.py` 文件，跳过旅行指南和示例数据。

```bash
git diff chapter-01 chapter-02 -- "travel_assistant/*.py"
git diff chapter-02 chapter-03 -- "travel_assistant/*.py"
git diff chapter-03 chapter-04 -- "travel_assistant/*.py"
```

## 资料来源与改编说明

导读参考 Datawhale [《从零开始设计智能体》](https://github.com/datawhalechina/how-agentic)，插图沿用原图。原项目采用 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hans) 许可。

- [第一章原始代码](https://github.com/datawhalechina/how-agentic/tree/5ecd5d554b347f343a343622dc8763c0e5e8854e/code/chapter01) · 保留原教程的旅行资料，调整了 `main.py` 的配置读取路径，使其从脚本所在目录读取配置。
- [第二章原始代码](https://github.com/datawhalechina/how-agentic/tree/2e7ad3f71eead145fff0537ed812f6ae79a02d39/code/chapter02/travel_assistant) · 本仓库按教学顺序重建了中间版本，从读取和搜索开始，逐步接入行程读写、MCP、Skill 和工具发现。
- [第三章原始代码](https://github.com/datawhalechina/how-agentic/blob/2e7ad3f71eead145fff0537ed812f6ae79a02d39/code/chapter03/travel_assistant/context.py) · 按小节逐步接入上下文组装器，演示保留各阶段的源码快照。
- [第四章原始代码](https://github.com/datawhalechina/how-agentic/tree/2e7ad3f71eead145fff0537ed812f6ae79a02d39/code/chapter04/travel_assistant) · 沿用配套仓库的行动循环与入口，按小节重组检索和记忆代码。杭州与苏州指南来自维基导游，保留[快照来源及署名](travel_assistant/cases/long_guide/sources.json)，采用 CC BY-SA 4.0 许可。

交互演示展示各阶段的源码快照，消息和工具结果均为模拟数据。
