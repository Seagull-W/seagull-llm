# Hermes、Codex 与 Antigravity 协作约定

命令在当前 checkout 根目录执行（`/home/ubuntu/seagull-llm` 仅是既有部署路径示例）。本文件维护 **Hermes（远程消息入口）→ Codex CLI（调研）→ Antigravity CLI（`agy`，写作交付）** 的串行分工、**Codex 不可用时的 Antigravity 全流程回退**、进程控制与回传边界。

## 分工原则：串行解耦、防止二次传播失真

- **Hermes（DeepSeek 消息入口与调度器）**：只做**原文透传、串行调度、产物回传、反馈转交与权限门禁**。
  - **禁止改写或扩写用户原话**，禁止替下游预设提纲、比较轴或额外写作硬约束。
  - **禁止自己重写或“润色”成稿**；发现问题时交回对应执行者处理。
  - **调研文章一律默认交付与调研风格一致的原生 HTML**（离线初稿用 `assets/article.html`，上站用 `contentFormat: html` + 同名 `.html`），**严禁为了省事退化为纯 Markdown 正文**（除非用户明确要求 Markdown）。
  - **两个阶段都必须透传同一份用户原话**，避免 `agy` 只看到 Codex 转述而偏离原始目的。
- **阶段一 · Codex CLI（纯调研与核对）**：直接读用户原话与原始材料，只完成**选材、检索、读原文、核对关键机制与数字**（按 [.agents/skills/paper-research/SKILL.md](../.agents/skills/paper-research/SKILL.md) 第 1–2 节），产出精简、带原文定位的调研笔记 `research-notes.md`。不做 HTML 排版，不写最终长文。
- **阶段二 · Antigravity CLI（`agy`，写作与 HTML 交付）**：直接读**用户原话** + `research-notes.md`，按 [SKILL.md](../.agents/skills/paper-research/SKILL.md) 第 3–4 节完成**结构编排、精简表达、SVG 图表与独立 HTML 初稿**（`draft-v1.html`）。若笔记缺少关键事实，如实标出缺口或按定位复核原文，不编造。
- 简单任务或仅需单一工具时可按需只跑一个阶段；**当 Codex 不可用时，全流程任务（含阶段一调研、原图裁切与后续补查）交由 Antigravity CLI（`agy`）完成**（详见下方[回退规范](#codex-不可用时的-antigravity-全流程回退)）；批量检索工具见 [skills.md](skills.md)。
- **本机 Codex 账号当前没有可用额度**：未经用户明确要求，调研与写作一律直接走 `agy` 全流程（阶段一调研也交 `agy`），不要先试 `codex` 再回退，也不要换 slug 绕额度。用户点名要 Codex 时才启动 `codex exec`，报错即按回退规范处理。

## 进程与资源限制（防服务器卡死）

1. **严格串行，全局并发上限 = 1**：同一时刻**最多运行 1 个重型 CLI 进程**，禁止同时并行拉起 `codex` 和 `agy`，也禁止同时跑多个调研/写作任务。
2. **先退出再衔接**：必须等阶段一 `codex exec` 完全退出、核对退出码且 `research-notes.md` 已落盘后，再启动阶段二 `agy -p`；禁止用 `&` 后台堆叠多个 CLI，也不在 CLI 运行期间同时跑网站构建或浏览器任务。
3. **启动前检查、设超时、不留常驻**：启动前确认没有残留的 `codex` / `agy` 进程；`agy -p` 一律使用单次无头模式并加 `--print-timeout`（如 `15m`），完成后自动退出，不常驻交互 TUI。
4. **下游轻量执行**：交接任务时明确要求执行者单线程轻量运行，不无节制拉起大量子代理或常驻后台进程。

## 阶段回传与反馈

本节是交互节奏的唯一维护位置，适用于独立调研、长文及实质改写；即时答疑或小改动无需套用。

1. **关键节点主动报进度（默认发简明完成情况）**：
   - **阶段一进程结束时**（Codex 或回退模式下的 `agy` 调研）：立刻发一句简短进度（退出码、耗时、是否落盘、单行用量），告知即将进入阶段二；若 Codex 因不可用/限流/凭据失效失败，按下方回退规范通知并切换由 `agy` 接管，其他致命错误则立即报错停止。
   - **阶段二 `agy` 进程结束时**（或单次全流程结束时）：立刻发一句简短进度（退出码、耗时、单行用量），告知正在校验成稿。
   - **任务全部完成时（必发最终结果）**：**严禁静默结束或只报“已跑完”**，必须沿原渠道发回**最终交付结果**——默认发简明完成情况（字数/图表概况、校验结果、本轮总用量）+ 最终产物附件或可访问预览（如 `draft-v1.html`）；多篇批量任务逐篇简报、收尾发总表与全部最终文件。除非用户明确要求，不必刷屏贴出中间过程日志。
2. **默认直接出精简初稿（不强制“先报方案”）**：常规调研无需 Hermes 提前盲猜方案，串行跑完“Codex → `agy`”后直接交付精简初稿；仅当用户明确要求先看选材清单时，只跑阶段一并回传清单。
3. **初稿回传后等待反馈**：**回传后必须停在等待状态**，不自动定稿、不覆盖旧版、不擅自提交或发布。后台退出或检查通过不等于用户已批准。
4. **按反馈定向修订**：
   - 仅改表达、结构、篇幅或图表 → 直接把**用户反馈原话**交给 `agy` 修订（生成 `draft-v2.html`，轻量修订可用 `gemini-4-hydrogen-medium`）；
   - 需补新论文或新证据 → 先串行调 Codex（Codex 不可用时改由 `agy`）补充 `research-notes.md`，退出后再调 `agy` 修订。
   - 获得用户明确授权后，再按 [发布流程](../writing/publishing.md) 上站并核验。

## 默认模型与额度记录

若用户的 prompt 未指定模型，默认采用以下已在服务器实测确认的配置：

- **阶段一 · Codex 调研默认**：以当前账号实际可用的 slug 为准（`gpt-6.2-sol` 已于 2026-12 起报 `not supported`，当前可用 `gpt-6-luna`），推理强度 **`medium`**（`-m gpt-6-luna -c 'model_reasoning_effort="medium"'`）。
- **批量调研 / 材料整理 · Antigravity (`agy`) Orchestrator 优先**：当由 `agy` 执行批量文献调研、多篇材料整理，或在 Codex 不可用时接管阶段一调研 / 单次全流程时，优先通过 `--model` 指定 **Orchestrator** 模式（动态在规划/核对模型与快速执行模型间切换；具体模型 ID 启动前以 `agy models` 输出为准，通常为 `orchestrator`，区别于控制审批权限的 `--mode`；若当前账号或版本不支持则回退 `gemini-4-neon-medium`）。
- **阶段二 · Antigravity (`agy`) 纯写作默认**：**`gemini-4-neon-medium`**（固定单模型以保持文风与 SVG 排版稳定；`agy models` 中强度后缀直接包含在模型 ID 内；多篇复杂综述按需切 `gemini-4-neon-high`；仅做轻量改字、调样式或短笔记修订时可切 **`gemini-4-hydrogen-medium`** 节省额度）。
- **每次调用必记额度消耗**：每次 `codex exec` 或 `agy -p` 结束后，Hermes 必须运行 `scripts/log-usage.py` 将本次的 `model`、`effort`、token 消耗（input/cache/output/thinking/total）、耗时及可用额度/限流提示追加到 `.research/usage-log.jsonl`，并在向用户回传初稿或修订稿时**附上一行本轮实际消耗摘要**（未返回具体数字的字段标 `-`，严禁编造）。

## 串行委派命令与文件路径

任务目录固定在 `.research/handoffs/<唯一任务名>/`，使用 [交接模板](task-template.md) 分别写入 `task-research.md` 和 `task-write.md`。所有产物使用绝对路径并分开命名，不混用 `result.md`。

启动前可核对 `codex login status`、`agy models` 与 `agy --help`（`agy` 无头模式依赖已登录的本地凭据，首次需交互登录一次）。

```bash
project_root=/home/ubuntu/seagull-llm
task_name="example-task"
run_dir="$project_root/.research/handoffs/$task_name"
mkdir -p "$run_dir"

# 阶段一：Codex 只做调研，产出 research-notes.md（等它完全退出后再进阶段二）
codex_model="${CODEX_RESEARCH_MODEL:-gpt-6-luna}"
codex exec -C "$project_root" --sandbox workspace-write \
  -m "$codex_model" -c 'model_reasoning_effort="medium"' \
  -c 'web_search="live"' --json \
  --output-last-message "$run_dir/codex-last.md" - \
  < "$run_dir/task-research.md" > "$run_dir/codex-events.jsonl" 2> "$run_dir/codex-stderr.log"
codex_rc=$?
python3 "$project_root/scripts/log-usage.py" \
  --tool codex --stage research --task "$task_name" \
  --model "$codex_model" --effort medium --exit-code "$codex_rc" \
  --input "$run_dir/codex-events.jsonl"

# 确认 codex_rc=0 且调研笔记已生成后，先向用户发一句阶段一完成进度；
# 由 Hermes 预先复制 HTML 底稿，避免 agy 无头模式下调 cp 触发 Bash 权限拒绝空跑：
cp "$project_root/.agents/skills/paper-research/assets/article.html" "$run_dir/draft-v1.html"

# 阶段二：Antigravity CLI 独立写作，零 Bash 局部编辑 draft-v1.html（仅改 <title>、少量样式与 <article>）
agy_model="${AGY_WRITE_MODEL:-gemini-4-neon-medium}"
(
  cd "$project_root" && \
  agy -p "$(cat "$run_dir/task-write.md")" \
    --model "$agy_model" \
    --mode accept-edits \
    --output-format json \
    --print-timeout 15m \
    > "$run_dir/agy-result.json" 2> "$run_dir/agy-stderr.log"
)
agy_rc=$?
python3 "$project_root/scripts/log-usage.py" \
  --tool agy --stage write --task "$task_name" \
  --model "$agy_model" --exit-code "$agy_rc" \
  --input "$run_dir/agy-result.json"
# 发送阶段二完成进度 → 校验 draft-v1.html 完整与窄屏无溢出 → 发送最终完成情况与附件
```

- 沿用现有安全沙箱配置，不修改全局设置；失败时如实报告命令、错误和已产生的消耗记录。
- 可用 `python3 scripts/log-usage.py --summary --last 10` 查看近期累计消耗。
- 命令结束后先检查退出码并打开实际生成的 `draft-v1.html` 确认完整，再连同消耗摘要一起回传用户（`codex-last.md` 和 `agy-result.json` 仅为执行返回，不能代替正文）。
- **修订轮如需续接同一会话**：Codex 从 `codex-events.jsonl` 取 thread ID 恢复；`agy` 从对应的 `agy-*-result.json`（或 `agy-result.json`）取 `conversation_id` 并传 `--conversation <id>`（并发或跨任务禁用 `--continue` / `--last`）。

## Codex 不可用时的 Antigravity 全流程回退

当 Codex 不可用时，不阻塞任务，全流程（阶段一调研/原图裁切 + 阶段二写作/HTML 交付 + 后续补查修订）均交由 Antigravity CLI（`agy`）完成，同时遵守以下细节：

1. **触发条件与显式通知**：
   - 满足以下任一条件即判定 Codex 不可用：`codex login status` 未登录或凭据失效、`codex` 命令不可执行、启动/运行报配额耗尽或限流（429 / usage limit）、**配置或指定的模型 slug 不被当前账号支持（`... is not supported when using Codex with a ChatGPT account`、模型元数据缺失）**、接口连续不可达导致阶段一失败，或用户明确指定全程用 `agy`。**slug 不被支持时不要连换几个 slug 逐个试**：试一次默认值即可判不可用，按回退规范通知用户后交 `agy` 接管。
   - 触发回退前，Hermes 须先向用户发一句简短说明（写明 Codex 不可用的具体原因/报错摘要，告知已切换由 `agy` 接管全流程），**严禁静默切换或循环死重试 Codex**；若 Codex 已启动并产生失败日志，仍须先运行 `scripts/log-usage.py` 记录失败条目。
2. **执行节奏（常规仍两阶段串行，轻量可合并）**：
   - **常规/多篇调研（推荐两阶段串行）**：仍先跑阶段一（`agy` 读 `task-research.md`，完成检索、核对原文、原图裁切并落盘 `research-notes.md` 与 `figures/`），完全退出并汇报进度、由 Hermes 预复制 `assets/article.html` 后，再跑阶段二（`agy` 读 `task-write.md` 产出 `draft-v1.html`）。这样做可防止单次调用超时或上下文撑满，并完整保留“仅看选材清单”和断点续跑能力。
   - **轻量单篇/短任务（可选单次合并）**：用户已提供完整原文或链接、无需大规模检索裁图时，可用 `task-full.md` 单次调用 `agy` 走完第 1–4 节（仍由 Hermes 提前复制 `assets/article.html` 为 `draft-v1.html`，`--print-timeout` 放宽至 `20m`，`log-usage.py` 记为 `--stage full`）。
3. **模型与用量记账**：
   - **阶段一调研 / 批量材料整理 / 单次全流程**：优先使用 Antigravity **Orchestrator**（`--model orchestrator`，实际 ID 以 `agy models` 输出为准；账号/版本不支持时回退 `gemini-4-neon-medium`，高难度多篇深读可切 `gemini-4-neon-high`）。
   - **阶段二纯写作**：仍默认固定单模型 `gemini-4-neon-medium`（复杂综述用 `gemini-4-neon-high`，轻量改字/调样式修订用 `gemini-4-hydrogen-medium`）。
   - 两阶段调用必须**分开命名输出日志**（阶段一用 `agy-research-result.json` / `agy-research-stderr.log`，阶段二用 `agy-result.json` / `agy-stderr.log`，补查轮用 `agy-supplement-result.json`），防止覆盖前一阶段用量与 `conversation_id`；每次结束后均调用 `scripts/log-usage.py --tool agy --stage <research|write|full|revise> --model "<实际传入模型ID>"` 记账。
4. **Shell 权限、检索与原图裁切边界**：
   - 阶段一（或单次全流程）需要运行 `python3 scripts/research-fetch.py` 检索、读论文或 300 DPI 裁切原图时，**不能沿用阶段二的“禁止 Bash”约束**；启动前先用 `agy --help` 核对当前版本支持的模式（如终端沙箱下使用 `--mode auto` 自动批准工作区编辑与安全沙箱命令），沿用现有安全沙箱，不修改全局配置。
   - 若当前无头环境受策略限制只能用 `--mode accept-edits`（调用 shell 会触发权限拒绝），则不要空跑 Bash：改用 `agy` 内置检索/网页阅读能力完成调研（必要时由 Hermes 预先执行只读的 `research-fetch.py` 命令将论文/原图落到任务目录），并在 `research-notes.md` 与成稿中**如实标注阅读范围及是否缺少原图裁切**，绝不编造未读细节。
   - 进入阶段二纯写作时，仍恢复 `--mode accept-edits` + 预复制底稿 + 零 Bash 局部编辑。
5. **并发与门禁不变**：仍严格遵守全局并发上限 = 1、双阶段透传同一份用户原话、关键节点报进度、初稿回传后停下等待用户反馈，不自动定稿或发布。

```bash
# 回退示例（两阶段串行：agy 接管阶段一调研，完成后接上文阶段二 agy 写作）
project_root=/home/ubuntu/seagull-llm
task_name="example-task"
run_dir="$project_root/.research/handoffs/$task_name"
mkdir -p "$run_dir"

agy_research_model="${AGY_RESEARCH_MODEL:-orchestrator}" # 启动前以 agy models 核对实际 ID；不支持时改为 gemini-4-neon-medium
agy_research_mode="${AGY_RESEARCH_MODE:-auto}" # 先以 agy --help 确认支持；受限时改 accept-edits 并避免 shell 调用
(
  cd "$project_root" && \
  agy -p "$(cat "$run_dir/task-research.md")" \
    --model "$agy_research_model" \
    --mode "$agy_research_mode" \
    --output-format json \
    --print-timeout 15m \
    > "$run_dir/agy-research-result.json" 2> "$run_dir/agy-research-stderr.log"
)
agy_research_rc=$?
python3 "$project_root/scripts/log-usage.py" \
  --tool agy --stage research --task "$task_name" \
  --model "$agy_research_model" --exit-code "$agy_research_rc" \
  --input "$run_dir/agy-research-result.json"

# 确认 agy_research_rc=0 且 research-notes.md 已落盘后：
# 汇报阶段一进度 → cp assets/article.html 为 draft-v1.html → 按上文阶段二命令运行 agy 写作
```

## 兼容边界

- 文献检索工具环境见 [skills.md](skills.md)；旧结构化 CLI 流水线见 [task-pipeline.md](../research/task-pipeline.md)。
- 无人值守定时任务仅在用户明确免除初稿反馈环节时才可自动定稿发布。
- Hermes 账户与网关状态位于 `/home/ubuntu/.hermes/`，不纳入本仓库。
