# How-Agentic Companion

《从零开始设计智能体》的配套学习仓库。项目计划围绕前四章的旅行助手，整理代码的章节版本、对照导读和可视化材料，帮助读者结合正文理解代码如何演进。

原项目：[datawhalechina/how-agentic](https://github.com/datawhalechina/how-agentic) · 需求讨论：[Issue #8](https://github.com/datawhalechina/how-agentic/issues/8)

> 当前阶段：仅建立仓库结构和占位文件。章节代码、可视化材料和章节 tag 尚未完成。

## 目录结构

```text
How-Agentic-Companion/
├── README.md
├── travel_assistant/             # 旅行助手代码，随章节版本演进
├── docs/                         # 与正文对应的章节导读
│   ├── chapter01.md              # 第 1 章：认识智能体
│   ├── chapter02.md              # 第 2 章：工具与执行
│   ├── chapter03.md              # 第 3 章：理解上下文
│   └── chapter04.md              # 第 4 章：知识与记忆
└── visualizations/               # 按章组织的可视化材料
    ├── chapter01/
    ├── chapter02/
    ├── chapter03/
    └── chapter04/
```

空目录中的 `.gitkeep` 是占位文件，用于让 Git 保留目录；目录内的实际内容将逐步补充。

## 内容规划

| 章节 | 导读 | 计划内容 | 状态 |
| --- | --- | --- | --- |
| 第 1 章：认识智能体 | [chapter01.md](docs/chapter01.md) | 旅行助手与行动循环 | 待编写 |
| 第 2 章：工具与执行 | [chapter02.md](docs/chapter02.md) | 工具组织、执行与章节变化 | 待编写 |
| 第 3 章：理解上下文 | [chapter03.md](docs/chapter03.md) | 上下文组织与管理 | 待编写 |
| 第 4 章：知识与记忆 | [chapter04.md](docs/chapter04.md) | 检索与记忆 | 待编写 |

章节导读计划提供正文小节、相关代码和可视化材料的对应入口；可视化的形式和具体内容待结合章节确定。

## 版本组织

计划在每章完成时创建章节 tag，让读者切换并比较对应的代码状态。第 1 章先整理为一个完整章节状态；第 2 章考虑按学习需要细分演进过程，具体步骤仍需对照正文和源码讨论。实际 tag 和切换命令将在对应版本完成后补充。

## 来源与许可

本仓库基于 [How-Agentic](https://github.com/datawhalechina/how-agentic) 的学习需求建设。原项目 README 声明采用 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hans) 许可；引用或改编时将保留相应的来源和许可信息。第三方材料依其各自许可处理。
