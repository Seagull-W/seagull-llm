<script setup lang="ts">
import { computed, ref } from 'vue'
import { withBase } from 'vitepress'

const tabs = [
  { id: 'overview', label: '训练闭环' },
  { id: 'rollout', label: '多轮 Rollout' },
  { id: 'mask', label: 'Observation Mask' },
  { id: 'modules', label: '模块地图' }
] as const
const activeTab = ref<(typeof tabs)[number]['id']>('overview')
const trajectory = ref(0)
const rewards = [1, 0, 0, -0.1, 1, 0, 0, -0.1]
const meanReward = rewards.reduce((sum, reward) => sum + reward, 0) / rewards.length
const advantage = computed(() => rewards[trajectory.value] - meanReward)
const signed = (value: number) => (value > 0 ? '+' : '') + value.toFixed(3)
const tokens = [
  { label: '[SYS]', assistant: false, logprob: 0.0 },
  { label: '[USER]', assistant: false, logprob: 0.0 },
  { label: '<tool>', assistant: true, logprob: -0.42 },
  { label: 'search', assistant: true, logprob: -0.15 },
  { label: 'query', assistant: true, logprob: -0.88 },
  { label: '</tool>', assistant: true, logprob: -0.05 },
  { label: '[END]', assistant: false, logprob: 0.0 },
  { label: '[OBS1]', assistant: false, logprob: 0.0 },
  { label: '[OBS2]', assistant: false, logprob: 0.0 },
  { label: 'Answer:', assistant: true, logprob: -0.11 },
  { label: 'France', assistant: true, logprob: -0.23 },
  { label: '<eos>', assistant: true, logprob: -0.02 }
]
const shifted = tokens.slice(1)
</script>

<template>
  <div class="search-r1-architecture" role="group" aria-label="Search-R1 交互架构图">
    <h3>Search-R1 代码架构与核心算法流程图</h3>
    <p>本地 Python 控制多轮搜索，PyTRIO 负责 LoRA 采样与策略更新。每批 8 题，每题 8 条轨迹，上下文上限为 8,192 tokens。</p>
    <div class="arch-tabs" role="group" aria-label="架构图视图">
      <button v-for="tab in tabs" :key="tab.id" type="button" :aria-pressed="activeTab === tab.id" @click="activeTab = tab.id">{{ tab.label }}</button>
    </div>
    <div v-show="activeTab === 'overview'" class="arch-panel">
      <h4>单步训练闭环</h4>
      <div class="legend">
        <span><i style="background:var(--chart-1)"></i>本地 Python 控制面</span>
        <span><i style="background:var(--chart-2)"></i>PyTRIO 远端计算面</span>
        <span><i style="background:var(--chart-3)"></i>在线搜索环境</span>
      </div>
      <div class="stages">
        <details class="stage" name="search-r1-stages" open>
          <summary><span class="stage-number" style="background:var(--chart-1)">0</span><strong>数据准备与批次采样</strong></summary>
          <div class="stage-detail">
            <p>NQ + HotpotQA 169,615 题固定 seed 打乱；<code>take_batch()</code> 每步取 8 题（仅含 question &amp; answers）。</p>
            <h5>无人工轨迹的问答数据流</h5>
            <p class="stage-file">prepare_data.py / data.py</p>
            <ul>
                <li>数据源：ModelScope 镜像 <code>nq_hotpotqa_train</code>（79,168 NQ + 90,447 HotpotQA = <b>169,615 题</b>）。</li>
                <li>固定评测集：7 个 benchmark 各抽 10 题，共 <b>70 题</b> <code>dev.jsonl</code>。</li>
                <li>每条样本仅保留 <code>{id, question, answers, data_source}</code>，训练时按 seed 打乱并每步循环取 8 题。</li>
            </ul>
            <p class="why-box">Search-R1 不依赖 SFT 搜索示范，模型只拿到问题与最终答案的奖励信号，自主通过 RL 学习多跳检索决策。</p>
          </div>
        </details>
        <details class="stage" name="search-r1-stages">
          <summary><span class="stage-number" style="background:var(--chart-2)">1</span><strong>同步当前 LoRA 权重到 Sampler</strong></summary>
          <div class="stage-detail">
            <p><code>save_weights_and_get_sampling_client()</code> 导出当前步最新 LoRA 权重，确保本轮采样严格 On-Policy。</p>
            <h5>On-Policy Sampler 刷新</h5>
            <p class="stage-file">train.py :: L470</p>
            <ul>
                <li>每步调用 <code>training_client.save_weights_and_get_sampling_client()</code> 导出当前 LoRA 权重快照。</li>
                <li>通过 <code>training_client.get_tokenizer()</code> 复用与服务端完全一致的分词器。</li>
            </ul>
            <p class="why-box">确保本步采样严格来自最新策略（On-Policy），同时本地无需维护 GPU 或 vLLM 推理服务。</p>
          </div>
        </details>
        <details class="stage" name="search-r1-stages">
          <summary><span class="stage-number" style="background:var(--chart-3)">2</span><strong>多轮分叉 Rollout 与并发在线搜索</strong></summary>
          <div class="stage-detail">
            <p>首轮共享 prompt (<code>num_samples=8</code>) 分叉出 64 条轨迹 → 后续每条未结束轨迹独立 <code>sample_async(num_samples=1)</code> + 线程池并发搜索。</p>
            <h5>异步采样 + 并发搜索状态机</h5>
            <p class="stage-file">rollout.py / protocol.py / search.py</p>
            <ul>
                <li><b>首轮共享</b>：8 题各发 1 个 <code>sample_async(num_samples=8)</code>，深拷贝分叉出 64 条独立轨迹。</li>
                <li><b>并发搜索</b>：<code>ThreadPoolExecutor</code> 并发调用 DeepSeek（16 并发）或 Wikipedia（3 并发 + 200 RPM）。</li>
                <li><b>次轮独立</b>：<code>build_next_prompt()</code> 无损拼接采样 token 与 tool observation，未结束轨迹以 <code>num_samples=1</code> 并发推进，受 4 次搜索 / 6 轮 / 8192 tokens 约束。</li>
            </ul>
            <p class="why-box">以在线搜索 API 替代 160 GB 本地检索基础设施；PyTRIO 按实际训练 Token 计费，搜索等待与长尾轨迹不产生 GPU 空转费用。</p>
          </div>
        </details>
        <details class="stage" name="search-r1-stages">
          <summary><span class="stage-number" style="background:var(--chart-1)">3</span><strong>Outcome Reward 评分</strong></summary>
          <div class="stage-detail">
            <p><code>reward.py</code> 只评最终 <code>Answer:</code>：EM 命中 <b>1.0</b> / 格式对答错 <b>0.0</b> / 格式错 <b>-0.1</b>。</p>
            <h5>极简三档结果奖励</h5>
            <p class="stage-file">reward.py :: score_answer()</p>
            <ul>
                <li>提取唯一非空 <code>Answer: &lt;short answer&gt;</code> 行；缺失、为空或多行记 <b>-0.1</b>。</li>
                <li>格式合法时，经小写/去标点/去英文冠词归一化后与参考答案 Exact Match：命中记 <b>1.0</b>，否则 <b>0.0</b>。</li>
            </ul>
            <p class="why-box">不设中间搜索次数或关键词奖励，防止模型通过刷搜索或堆砌关键词进行 reward hacking。</p>
          </div>
        </details>
        <details class="stage" name="search-r1-stages">
          <summary><span class="stage-number" style="background:var(--chart-1)">4</span><strong>组内中心化 Advantage</strong></summary>
          <div class="stage-detail">
            <p>按题分组（每组 8 条）：<code>A_i = r_i - mean(r_group)</code>（不做标准差除权）。</p>
            <h5>GRPO 组内中心化</h5>
            <p class="stage-file">rollout.py :: assign_group_advantages()</p>
            <ul>
                <li>64 条轨迹按 <code>question_index</code> 分为 8 组，每组计算 <code>advantage = reward - mean_reward</code>。</li>
                <li>整组同奖则 advantage 全为 0，计入 <code>rollout/degenerate_group_rate</code>。</li>
            </ul>
            <p class="why-box">省去 Critic 网络；不做标准差除权，避免低方差题组放大梯度噪声。</p>
          </div>
        </details>
        <details class="stage" name="search-r1-stages">
          <summary><span class="stage-number" style="background:var(--chart-1)">5</span><strong>Observation Mask 与 Datum 构造</strong></summary>
          <div class="stage-detail">
            <p>system/user/tool 填 <code>adv=0, lp=0</code>，assistant 填真实 <code>A_i, old_lp</code>，统一自回归右移。</p>
            <h5>只训练 Assistant 动作 Token</h5>
            <p class="stage-file">train.py :: build_datum()</p>
            <ul>
                <li>逐轮校验 <code>prompt_tokens</code> 为已有轨迹的前缀扩展，提取增量 <code>delta_observation</code>。</li>
                <li><code>delta_observation</code> 填 <code>old_logprob=0, advantage=0</code>；<code>completion_tokens</code> 填采样时的真实 <code>old_logprobs</code> 与 <code>trajectory.advantage</code>。</li>
                <li>整条序列统一自回归右移（<code>[:-1]</code> 与 <code>[1:]</code>）封装为 <code>trio.Datum</code>。</li>
            </ul>
            <p class="why-box">搜索结果属于环境状态而非策略动作；保留在上下文中支撑后续推理，同时通过 <code>advantage=0</code> 屏蔽其策略梯度。</p>
          </div>
        </details>
        <details class="stage" name="search-r1-stages">
          <summary><span class="stage-number" style="background:var(--chart-2)">6</span><strong>远端策略更新与日志 / Checkpoint</strong></summary>
          <div class="stage-detail">
            <p>全批 64 Datum 一次提交 <code>forward_backward("importance_sampling")</code> + <code>optim_step()</code>；整批全零则跳过更新。</p>
            <h5>Importance Sampling 策略优化</h5>
            <p class="stage-file">train.py :: L493-L550</p>
            <ul>
                <li>若整批 64 条轨迹 advantage 全为 0，则设 <code>update_skipped=True</code> 跳过更新。</li>
                <li>否则一次性提交全部 64 条 Datum（保留零 advantage 轨迹维持完整归一化分母），由 PyTRIO SDK 自动梯度累加并执行 <code>optim_step</code>。</li>
                <li>同步记录 reward / rollout / search / trainer 指标至 SwanLab，并保存 <code>*-state</code> 与 <code>*-weights</code>。</li>
            </ul>
            <p class="why-box">保持梯度归一化分母恒定，同时把搜索环境指标与 reward 并列监控，避免把外部 API 异常误判为策略退化。</p>
          </div>
        </details>
      </div>
    </div>
    <div v-show="activeTab === 'rollout'" class="arch-panel">
      <div class="grid-2">
        <div class="card">
          <h4>1. 为什么必须「首轮共享，次轮分叉」？</h4>
          <p class="muted" style="margin-bottom:10px;">单轮 GRPO 中同一题的 8 条轨迹共享同一个 prompt；而在 Search-R1 中，一旦执行首次搜索，不同分支的 query 和搜索结果不同，上下文彻底分化。</p>
          <div class="scroll-x sub-box svg-box" tabindex="0">
            <svg role="img" aria-label="一道题分叉为八条轨迹，两条示例分支继续搜索，一条直接作答" viewBox="0 0 540 265" style="width:100%;min-width:420px;display:block;" xmlns="http://www.w3.org/2000/svg">
              <rect x="145" y="10" width="250" height="44" rx="8" fill="#fffefa" stroke="#126958" stroke-width="2" />
              <text x="270" y="29" text-anchor="middle" fill="#1b3534" font-size="12" font-weight="600">Shared Root Prompt (Question q)</text>
              <text x="270" y="45" text-anchor="middle" fill="#506662" font-size="12">Turn 1: sample_async(num_samples=8)</text>
              <path d="M270 54 L270 72 L95 72 L95 92 M270 54 L270 92 M270 54 L270 72 L445 72 L445 92" fill="none" stroke="#96aaa0" stroke-width="1.8" />
              <rect x="18" y="92" width="154" height="58" rx="7" fill="#fffefa" stroke="#b76422" stroke-width="1.5" />
              <text x="95" y="111" text-anchor="middle" fill="#1b3534" font-size="12" font-weight="600">Branch #0 (deepcopy)</text>
              <text x="95" y="127" text-anchor="middle" fill="#506662" font-size="12">search("Little Prince...")</text>
              <text x="95" y="142" text-anchor="middle" fill="#b76422" font-size="12">→ Obs A (独立上下文)</text>
              <rect x="193" y="92" width="154" height="58" rx="7" fill="#fffefa" stroke="#b76422" stroke-width="1.5" />
              <text x="270" y="111" text-anchor="middle" fill="#1b3534" font-size="12" font-weight="600">Branch #1 (deepcopy)</text>
              <text x="270" y="127" text-anchor="middle" fill="#506662" font-size="12">search("author of...")</text>
              <text x="270" y="142" text-anchor="middle" fill="#b76422" font-size="12">→ Obs B (独立上下文)</text>
              <rect x="368" y="92" width="154" height="58" rx="7" fill="#fffefa" stroke="#15803d" stroke-width="1.5" />
              <text x="445" y="111" text-anchor="middle" fill="#1b3534" font-size="12" font-weight="600">Branch #7 (deepcopy)</text>
              <text x="445" y="127" text-anchor="middle" fill="#506662" font-size="12">Answer: France</text>
              <text x="445" y="142" text-anchor="middle" fill="#15803d" font-size="12">done = True (提前结束)</text>
              <line x1="95" y1="150" x2="95" y2="178" stroke="#96aaa0" stroke-width="1.8" />
              <line x1="270" y1="150" x2="270" y2="178" stroke="#96aaa0" stroke-width="1.8" />
              <rect x="18" y="178" width="329" height="44" rx="8" fill="#fffefa" stroke="#245877" stroke-width="1.8" />
              <text x="182" y="197" text-anchor="middle" fill="#1b3534" font-size="12" font-weight="600">Turn 2+: 每条未结束轨迹独立 num_samples=1</text>
              <text x="182" y="213" text-anchor="middle" fill="#506662" font-size="12">asyncio.gather 并发采样 + ThreadPoolExecutor 并发搜索</text>
              <text x="270" y="248" text-anchor="middle" fill="#506662" font-size="12">单条轨迹内严格串行（保持因果），跨轨迹并发（隐藏 API 与采样延迟）</text>
            </svg>
          </div>
        </div>
        <div class="card">
          <h4>2. 状态转移、终止边界与证据截断</h4>
          <div class="sub-box" style="margin-bottom:10px;">
            <strong>A. 协议解析 <code>parse_assistant(text)</code></strong>
            <p class="muted" style="margin-top:4px;">恰好 1 个合法 <code>&lt;tool_call&gt;</code> 且后无正文 → <code>tool</code>；不含标签 → <code>answer</code> 并结束；多调用或半残标签 → <code>invalid</code> 并结束（reward=-0.1）。</p>
          </div>
          <div class="sub-box" style="margin-bottom:10px;">
            <strong>B. 强制终止条件</strong>
            <p class="muted" style="margin-top:4px;"><code>search_calls ≥ 4</code>、<code>turns ≥ 6</code>、<code>len(prompt) ≥ 8192</code> 或 <code>fit_tool_content() is None</code>。</p>
          </div>
          <div class="sub-box">
            <strong>C. 证据预算装填 <code>fit_tool_content()</code></strong>
            <p class="muted" style="margin-top:4px;">在单次工具回复 ≤ 1,024 tokens 且总长 ≤ 8,192 约束下优先完整装入 Top-N 证据；若第 1 条超限则对首条正文执行<b>二分截断</b>并保留 Title/Source/URL。</p>
          </div>
        </div>
      </div>

      <div class="card">
        <h4>3. 无损 Token 拼接：<code>protocol.py :: build_next_prompt()</code></h4>
        <p class="muted" style="margin-bottom:12px;">Qwen3.5 chat template 会 trim 消息内容，不能直接对历史 messages 重新 encode。代码原样保留真实采样 token，仅差分提取闭合符与 tool observation，确保 <code>old_logprobs</code> 严格对齐：</p>
        <div class="grid-4">
          <div class="sub-box"><div class="muted">① 历史已确认</div><div class="mono"><b>previous_prompt_tokens</b></div><div class="muted" style="margin-top:4px;">上一轮喂给模型的精确序列</div></div>
          <div class="sub-box" style="border-color:var(--chart-2)"><div class="muted">② 真实采样</div><div class="mono" style="color:var(--chart-2)"><b>completion_tokens</b></div><div class="muted" style="margin-top:4px;">原样保留，绝不重新分词</div></div>
          <div class="sub-box"><div class="muted">③ 模板闭合补齐</div><div class="mono"><b>closing[overlap:]</b></div><div class="muted" style="margin-top:4px;">空 assistant 差分提取结束符并去重</div></div>
          <div class="sub-box" style="border-color:var(--chart-3)"><div class="muted">④ 新增 Tool 观测</div><div class="mono" style="color:var(--chart-3)"><b>observation_tokens</b></div><div class="muted" style="margin-top:4px;">差分提取 tool 消息段与下轮前缀</div></div>
        </div>
      </div>
    </div>
    <div v-show="activeTab === 'mask'" class="arch-panel">
      <h4>Group Advantage 与 Token-level Mask 右移对齐</h4>
      <label class="trajectory-label">样例轨迹
        <select v-model.number="trajectory">
          <option :value="0">#0 · 答对 (r = 1.0)</option>
          <option :value="1">#1 · 格式对答错 (r = 0.0)</option>
          <option :value="3">#3 · 格式非法 (r = -0.1)</option>
        </select>
      </label>
      <p>同题 8 条轨迹的平均奖励为 {{ meanReward.toFixed(3) }}。</p>
      <div class="group-grid">
        <div v-for="(reward, i) in rewards" :key="i" :class="{ selected: i === trajectory }">
          <span>#{{ i }}</span><b>r={{ reward.toFixed(1) }}</b><span>A={{ signed(reward - meanReward) }}</span>
        </div>
      </div>
      <p aria-live="polite">轨迹 #{{ trajectory }} 的优势为 <strong>{{ signed(advantage) }}</strong>。</p>
      <h5>步骤 A · 拼接完整序列 <code>full_tokens</code>（L = 12）</h5>
      <div class="scroll-x" tabindex="0" role="region" aria-label="未右移的 Token 序列">
        <table><thead><tr><th scope="col">索引 i</th><th v-for="(_, i) in tokens" :key="i" scope="col">{{ i }}</th></tr></thead>
          <tbody>
            <tr><th scope="row">token</th><td v-for="(t, i) in tokens" :key="i" :class="{ action: t.assistant }">{{ t.label }}</td></tr>
            <tr><th scope="row">old_logprob</th><td v-for="(t, i) in tokens" :key="i">{{ t.logprob.toFixed(2) }}</td></tr>
            <tr><th scope="row">advantage</th><td v-for="(t, i) in tokens" :key="i">{{ t.assistant ? signed(advantage) : '0.000' }}</td></tr>
          </tbody>
        </table>
      </div>
      <h5>步骤 B · 自回归右移构造 <code>trio.Datum</code>（L − 1 = 11）</h5>
      <p><code>input = full[:-1]</code>，<code>target = full[1:]</code>，logprobs 和 advantages 随 target 一同右移。</p>
      <div class="scroll-x" tabindex="0" role="region" aria-label="右移后的训练样本">
        <table><thead><tr><th scope="col">位置 t</th><th v-for="(_, i) in shifted" :key="i" scope="col">{{ i }}</th></tr></thead>
          <tbody>
            <tr><th scope="row">model_input</th><td v-for="(_, i) in shifted" :key="i">{{ tokens[i].label }}</td></tr>
            <tr><th scope="row">target_tokens</th><td v-for="(t, i) in shifted" :key="i" :class="{ action: t.assistant }">{{ t.label }}</td></tr>
            <tr><th scope="row">logprobs</th><td v-for="(t, i) in shifted" :key="i">{{ t.logprob.toFixed(2) }}</td></tr>
            <tr><th scope="row">advantages</th><td v-for="(t, i) in shifted" :key="i">{{ t.assistant ? signed(advantage) : '0.000' }}</td></tr>
            <tr><th scope="row">参与 Loss?</th><td v-for="(t, i) in shifted" :key="i" :class="{ action: t.assistant }">{{ t.assistant ? '✓ 训练' : '× Mask' }}</td></tr>
          </tbody>
        </table>
      </div>
    </div>
    <div v-show="activeTab === 'modules'" class="arch-panel">
      <div class="card">
        <h4>experiments/search-r1 文件职责与调用关系</h4>
        <div class="grid-3">
          <div class="sub-box"><div class="mono" style="font-weight:700;color:var(--primary)">prepare_data.py</div><p class="muted" style="margin-top:4px;">从 ModelScope 下载固定版本 <code>nq_hotpotqa_train</code>，清洗为 4 字段 JSONL，并从 7 个测试集各抽 10 题生成固定 70 题 <code>dev.jsonl</code>。</p></div>
          <div class="sub-box"><div class="mono" style="font-weight:700;color:var(--primary)">data.py</div><p class="muted" style="margin-top:4px;">定义 <code>SearchExample</code>，提供 <code>load_examples()</code>、<code>shuffled_examples()</code> 与循环取批 <code>take_batch()</code>。</p></div>
          <div class="sub-box"><div class="mono" style="font-weight:700;color:var(--primary)">protocol.py</div><p class="muted" style="margin-top:4px;">定义 <code>SEARCH_TOOL</code>、<code>SYSTEM_PROMPT</code>、<code>parse_assistant()</code> 与无损拼接 <code>build_next_prompt()</code>。</p></div>
          <div class="sub-box"><div class="mono" style="font-weight:700;color:var(--primary)">search.py</div><p class="muted" style="margin-top:4px;">统一 DeepSeek Search API（并发 16，Top-3 snippet）与 Wikipedia（免 Key，并发 3，200 RPM）两种后端及线程安全指标统计。</p></div>
          <div class="sub-box"><div class="mono" style="font-weight:700;color:var(--primary)">reward.py</div><p class="muted" style="margin-top:4px;">提取唯一非空 <code>Answer:</code> 行，归一化后按 1.0 / 0.0 / -0.1 计算纯 Outcome Reward。</p></div>
          <div class="sub-box"><div class="mono" style="font-weight:700;color:var(--primary)">rollout.py</div><p class="muted" style="margin-top:4px;">多轮状态机：首轮共享、次轮异步分叉、线程池并发搜索、证据二分截断、打分与组内 advantage。</p></div>
          <div class="sub-box"><div class="mono" style="font-weight:700;color:var(--primary)">train.py</div><p class="muted" style="margin-top:4px;">PyTRIO 训练主循环：权重同步、<code>build_datum()</code>、<code>importance_sampling</code> 更新、SwanLab 监控与双格式 Checkpoint 保存。</p></div>
          <div class="sub-box"><div class="mono" style="font-weight:700;color:var(--primary)">eval.py</div><p class="muted" style="margin-top:4px;">复用 <code>rollout_batch(group_size=1, temp=0)</code> 在固定 70 题上评测 Base / Checkpoint 并流式落盘 JSONL。</p></div>
          <div class="sub-box"><div class="mono" style="font-weight:700;color:var(--primary)">analyse.py</div><p class="muted" style="margin-top:4px;">读取评测 JSONL 末行 <code>summary</code>，校验 70 题与搜索配置一致性后绘制 Macro EM / Format Rate 对比图。</p></div>
        </div>
      </div>
    </div>
    <a class="png-link" :href="withBase('/datawhale-agentic-rl/task-06/search-r1-architecture.png')" download>下载完整架构图（PNG）</a>
  </div>
</template>

<style scoped>
.search-r1-architecture {
  --primary: var(--vp-c-brand-1); --chart-1: #126958; --chart-2: #245877; --chart-3: #a45821;
  container-type: inline-size; min-width: 0; margin: 1.25rem 0; padding: clamp(12px, 2.3vw, 22px);
  border: 1px solid var(--vp-c-divider); border-radius: 12px;
  background: var(--vp-c-bg); color: var(--vp-c-text-1); font: 14px/1.6 var(--vp-font-family-base);
}
.search-r1-architecture :is(h3,h4,h5) { margin: .75em 0 .4em; border: 0; letter-spacing: normal; line-height: 1.4; }
.search-r1-architecture h3 { margin-top: 0; font-size: 19px; }
.search-r1-architecture h4 { font-size: 16px; }
.search-r1-architecture h5 { font-size: 14px; }
.search-r1-architecture p { margin: .35em 0; font: inherit; }
.search-r1-architecture code { overflow-wrap: anywhere; white-space: normal; }
.arch-tabs,.legend { display: flex; flex-wrap: wrap; gap: 6px 12px; }
.arch-tabs { margin: 14px 0 0; padding-bottom: 12px; border-bottom: 1px solid var(--vp-c-divider); }
.arch-tabs button,.trajectory-label select { padding: 5px 10px; border: 1px solid var(--vp-c-divider); border-radius: 6px; background: var(--vp-c-bg); color: inherit; font: inherit; }
.arch-tabs button[aria-pressed="true"] { color: var(--vp-c-bg); background: var(--primary); border-color: var(--primary); }
.arch-tabs button:focus-visible, summary:focus-visible,.scroll-x:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
.arch-panel { margin-top: 12px; min-width: 0; }
.legend,.muted,.stage-file { font-size: 13px; color: var(--vp-c-text-2); }
.legend i { display: inline-block; width: 9px; height: 9px; margin-right: 5px; border-radius: 50%; }
.stages { margin-top: 8px; }
.stage { margin: 0; padding: 0; border-bottom: 1px solid var(--vp-c-divider); }
.stage summary { padding: 8px 0; cursor: pointer; overflow-wrap: anywhere; }
.stage-number { display: inline-block; margin: 0 8px; padding: 0 6px; border-radius: 4px; font: 600 12px/20px var(--vp-font-family-mono); color: white; }
.stage-detail { padding: 0 8px 10px 28px; overflow-wrap: anywhere; }
.stage-detail ul { margin: 5px 0; padding-left: 18px; }
.why-box { border-left: 2px solid var(--primary); padding-left: 9px; }
.mono,.stage-file,.group-grid { font-family: var(--vp-font-family-mono); overflow-wrap: anywhere; }
.card { min-width: 0; }
.card + .card { margin-top: 12px; }
.grid-2,.grid-3,.grid-4 { display: grid; gap: 10px; }
.grid-2 { grid-template-columns: repeat(2,minmax(0,1fr)); }
.grid-3 { grid-template-columns: repeat(3,minmax(0,1fr)); }
.grid-4 { grid-template-columns: repeat(4,minmax(0,1fr)); }
.sub-box,.group-grid > div { border: 1px solid var(--vp-c-divider); border-radius: 6px; padding: 8px 10px; min-width: 0; overflow-wrap: anywhere; }
.scroll-x { overflow-x: auto; min-width: 0; }
.svg-box { background: #fffefa; }
.trajectory-label { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin: 12px 0; }
.group-grid { display: grid; grid-template-columns: repeat(8,minmax(0,1fr)); gap: 4px; margin: 8px 0; text-align: center; font-size: 11px; }
.group-grid > div { padding: 4px; }
.group-grid :is(span,b) { display: block; }
.group-grid .selected { outline: 2px solid var(--primary); outline-offset: -2px; }
.arch-panel table { display: table; margin: 0; width: max-content; min-width: 100%; font: 12px/1.4 var(--vp-font-family-mono); border-collapse: collapse; }
.arch-panel :is(th,td) { padding: 5px; white-space: nowrap; text-align: center; border: 1px solid var(--vp-c-divider); }
.arch-panel th:first-child { text-align: left; }
.action { background: var(--vp-c-brand-soft); }
.png-link { display: inline-block; margin-top: 14px; }
@container (max-width: 820px) {
  .grid-2 { grid-template-columns: 1fr; }
  .grid-4 { grid-template-columns: repeat(2,minmax(0,1fr)); }
}
@container (max-width: 560px) {
  .grid-3,.grid-4 { grid-template-columns: 1fr; }
  .group-grid { grid-template-columns: repeat(4,minmax(0,1fr)); }
  .stage-detail { padding-left: 8px; }
}
</style>
