# 仓库工作入口

## 仓库与工作目录

命令在当前 checkout 根目录执行；`/home/ubuntu/seagull-llm` 是既有部署路径，不是所有执行器的固定目录。
`archive/` 保存历史快照与迁移素材，当前任务从下表进入。

写作先识别本次问题、读者已有知识和交付目的，再选体例与技能。建立理解、查阅、证据综合与行动判断都可以成为主要目的；栏目名称和既有模板提供默认路径。规则强度、适用范围与成稿质量以 [写作总则](writing/README.md) 为主维护位置。

## 论文调研

对指定论文、主题方向或其他可检索材料做调研时，直接执行[论文调研技能](.agents/skills/paper-research/SKILL.md)（内含精简写作要求、HTML 排版速查与独立底稿），不必再层层套用全站写作规范；仅当需要发布上站时再看[发布流程](writing/publishing.md)。

**默认交付格式（硬约束）**：所有调研成稿与上站发布一律默认使用**与调研风格一致的原生 HTML**（离线初稿基于 `.agents/skills/paper-research/assets/article.html`，上站使用 `contentFormat: html` + 同名 `.html`），**严禁为了省事退化为纯 Markdown 正文**（仅在用户明确指定只要 Markdown 时例外）。

## 其他任务

| 任务 | 入口 |
| --- | --- |
| 正文撰写、改写与审阅 | [写作入口](writing/README.md) |
| 正文文件、公式、图注与组件 | [正文格式](HTML_FORMATS.md) |
| 视觉、配色与动效 | [视觉规范](VISUAL_STYLES.md) |
| 新增、导入或发布网站内容 | [发布流程](writing/publishing.md) |

分析文章、比较给定材料、核实具体结论时，按当前问题决定取材范围。
新增或发布内容按发布入口完成整套接入。

## 三条硬约束

1. 来源：事实与结论须可追溯，证据口径按[跨类硬规则](writing/README.md#跨类硬规则)。
2. 验证：完成任务对应的检查并报告实际结果；发布检查按[发布前验证](writing/publishing.md#发布前验证)。
3. 不编造：数据、引用、命令、实验与执行结果均据实记录，未核实内容明确标注。

## 知乎 CLI

开始使用前阅读官方 `~/.codex/skills/zhihu/SKILL.md`，按其能力边界选择命令。
系统凭证库不可用，使用 `python3 scripts/zhihu-cli.py <命令与参数>` 调用已安装的 CLI。
入口仅从仓库已有 `.env` 向子进程注入 `ZHIHU_ACCESS_SECRET`；已有非空环境变量优先。
不另存密钥、不修改 PATH、不输出 `.env` 或凭证。

## Hermes、Codex 与 Antigravity 协作

执行与委派见 [协作约定](hermes/README.md)。采用串行分工：**Hermes** 负责原文透传、串行调度、每次调用的额度记录（`scripts/log-usage.py` → `.research/usage-log.jsonl`）、产物回传与权限边界（严禁改写原话或预设提纲）；**Codex CLI**（默认 Codex 6.2 Sol / `medium`）负责调研与核对原文（产出 `research-notes.md`）；**Antigravity CLI（`agy`）**（阶段二写作默认 Gemini 4 Neon / `medium`，轻量修订可用 Hydrogen；批量文献调研/材料整理或接管阶段一调研优先使用 Orchestrator）负责结构编排、图表与最终 HTML 写作。**当 Codex 不可用时，全流程任务（含阶段一调研、原图裁切与后续补查）交由 Antigravity CLI 完成**（详见 [回退规范](hermes/README.md#codex-不可用时的-antigravity-全流程回退)）。同一时刻最多运行 1 个重型 CLI 进程，避免服务器过载。

完整调研与实质改写按 [阶段回传与反馈](hermes/README.md#阶段回传与反馈) 执行：默认串行产出精简初稿并等待用户反馈，再定向修订并按授权发布；用户要求先看选材清单时只跑调研阶段。
