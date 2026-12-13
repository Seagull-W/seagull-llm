<p align="center">
  <a href="https://seagull-llm.pages.dev/">
    <img src="design/readme/style-fractal.webp" width="920" alt="Seagull 学习主页分形风格全画幅沉浸舞台：黑曜石夜色下的铋晶青紫曼德博集与左侧交互入口">
  </a>
</p>

<h1 align="center">Seagull 的学习主页</h1>

<p align="center">
  记录大模型预训练与后训练、强化学习推理对齐、论文逐页批注与系统工程实践的个人数字图书馆。
</p>

<p align="center">
  <strong><a href="https://seagull-llm.pages.dev/">进入网站</a></strong> ·
  <a href="https://seagull-llm.pages.dev/papers/">论文与项目解读</a> ·
  <a href="https://seagull-llm.pages.dev/research/#精选调研">每日调研</a> ·
  <a href="https://seagull-llm.pages.dev/atlas">全屏知识星图</a> ·
  <a href="https://seagull-llm.pages.dev/tags">全部内容与标签筛选</a> ·
  <a href="VISUAL_STYLES.md">视觉规范</a>
</p>

---

## 从哪里开始读

| 关心的问题 | 可以直接读这些专题 |
| --- | --- |
| **大模型全阶段训练体系** · 数据配比、中期训练扩展、后训练五大支柱与蒸馏路线怎样衔接？ | [全阶段训练框架综述（中文译本）](https://seagull-llm.pages.dev/papers/llm-all-stages-training-framework/) · [中期训练综述](https://seagull-llm.pages.dev/papers/llm-mid-training-survey/) · [后训练综述](https://seagull-llm.pages.dev/papers/llm-post-training-survey/) · [0.5B–3B 小模型预训练调研](https://seagull-llm.pages.dev/research/2026-11-27-slm-pretraining-2026) · [知识蒸馏技术路线全景](https://seagull-llm.pages.dev/research/2026-12-07-knowledge-distillation) |
| **强化学习与推理对齐** · 奖励怎样塑造策略更新？DeepSeek-R1、GRPO 与智能体信用分配如何设计？ | [西湖强化学习讲义（第 1–9 讲）](https://seagull-llm.pages.dev/westlake-rl/) · [DeepSeek-R1 技术报告阅读笔记](https://seagull-llm.pages.dev/papers/deepseek-r1/) · [智能体 RL 全景综述](https://seagull-llm.pages.dev/papers/agentic-rl-survey/) · [奖励模型调研](https://seagull-llm.pages.dev/research/2026-11-29-reward-model-2026) · [RIPO](https://seagull-llm.pages.dev/papers/ripo/) · [GiGPO](https://seagull-llm.pages.dev/papers/gigpo/) |
| **从零手写 Transformer 与底层算力** · CUDA 内核如何合并访存？vLLM 怎样规划 KV Cache 显存？ | [CS336 · 从 RoPE 到 Transformer 块](https://seagull-llm.pages.dev/cs336/a1-transformer) · [GPU 计时与预热实验](https://seagull-llm.pages.dev/cs336/a2-benchmark) · [CUDA · SIMT 内核与合并访存](https://seagull-llm.pages.dev/cuda-notes/simt-kernels) · [vLLM · KV Cache 配置源码](https://seagull-llm.pages.dev/vllm-notes/kv-cache-config) |

<details>
<summary>展开全站 11 个核心专栏目录</summary>

| 专栏 | 内容与定位 | 直达入口 |
| --- | --- | --- |
| **论文与项目解读** | 论文全译与精读笔记（DeepSeek-R1、Agentic RL 综述、三大阶段训练综述、RIPO 等）与公开后训练项目追踪 | [`/papers/`](https://seagull-llm.pages.dev/papers/) |
| **每日调研** | 以一手论文与实测数据回应具体研究问题的独立 HTML 长文（知识蒸馏、奖励模型、小模型预训练等） | [`/research/`](https://seagull-llm.pages.dev/research/) |
| **RL 学习笔记** | 从监督微调（SFT）到奖励建模、偏好对齐与训练实验 | [`/rl-book/`](https://seagull-llm.pages.dev/rl-book/) |
| **DataWhale Agentic RL** | Agentic RL 算法损失函数与多轮轨迹训练复现笔记 | [`/datawhale-agentic-rl/`](https://seagull-llm.pages.dev/datawhale-agentic-rl/) |
| **西湖强化学习** | 第 1–9 讲对照原版 PDF 的网页讲义，支持公式与页码直连 | [`/westlake-rl/`](https://seagull-llm.pages.dev/westlake-rl/) |
| **CS336 学习笔记** | Stanford CS336 讲义整理、作业源码剖析与 GPU Benchmark 实验 | [`/cs336/`](https://seagull-llm.pages.dev/cs336/) |
| **Rust 笔记** | 所有权、异步并发模型与系统编程代码示例 | [`/rust-notes/`](https://seagull-llm.pages.dev/rust-notes/) |
| **Linux 笔记** | 进程调度、命名空间隔离、虚拟内存与实用排障命令 | [`/linux-notes/`](https://seagull-llm.pages.dev/linux-notes/) |
| **CUDA C++ 学习笔记** | SIMT 执行模型、共享内存 bank 冲突、Warp 原语与核函数剖析 | [`/cuda-notes/`](https://seagull-llm.pages.dev/cuda-notes/) |
| **vLLM 学习笔记** | PagedAttention、连续批处理调度与 KV Cache 引擎源码拆解 | [`/vllm-notes/`](https://seagull-llm.pages.dev/vllm-notes/) |
| **科普视频** | 以交互可视化拆解抽象机制的视频合集 | [`/videos/`](https://seagull-llm.pages.dev/videos/) |

</details>

---

## 全画幅沉浸舞台 · 分形（Fractal v2.0）与四套视觉世界

访问首页默认进入**全画幅沉浸式舞台**：默认采用全新设计的 **分形 · Fractal v2.0** 主题，并可在右上角星环罗盘中随时切换至 **怪物猎人**（2K 实景 + 体积火焰与雷光粒子）、**灿烂人生**（胶片窗光 + 微尘粒子）与 **艾尔登法环**（昼夜黄金树与暗月群星实景）。全部背景径向雾化暗角已移除，日间搭配浅瓷笔画描边隔离，夜景保持黑曜玄武岩冷冽通透。详细设计见 [视觉规范](VISUAL_STYLES.md)。

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="design/readme/style-fractal.webp" width="100%" alt="分形风格暗夜沉浸首页，铋晶青紫曼德博集矢量边界与左侧快捷入口">
      <br><sub><b>分形 · Fractal v2.0（默认）</b>　6 组纯数学实时分形、无限缩放平移与零暗角高清排印。</sub>
    </td>
    <td width="50%" valign="top">
      <img src="design/readme/style-monster-hunter.webp" width="100%" alt="怪物猎人风格全画幅沉浸首页，修雷德城黑龙喷火实景、锻金徽章与火星余烬">
      <br><sub><b>怪物猎人 · Monster Hunter</b>　修雷德城黑龙、超带电雷狼龙等 7 幕实景与锻金余烬。</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="design/readme/style-along-the-way.webp" width="100%" alt="灿烂人生风格全画幅沉浸首页，阳光洒进列车车厢与漂浮金色微尘">
      <br><sub><b>灿烂人生 · Along the Way</b>　胶片质感列车窗光原帧与柔光微尘。</sub>
    </td>
    <td width="50%" valign="top">
      <img src="design/readme/style-grace-night.webp" width="100%" alt="艾尔登法环风格暗夜沉浸首页，玛莉卡实景影像与幽影暗金粒子">
      <br><sub><b>艾尔登法环 · Grace Archive</b>　玛莉卡、玛莲妮亚、葛孚雷与暗月菈妮昼夜实景。</sub>
    </td>
  </tr>
</table>

### 六组纯数学分形与无限缩放技术栈

<p align="center">
  <img src="design/readme/fractal-six-scenes.webp" width="900" alt="六组纯数学分形全景网格：曼德博集、朱利亚集、燃烧船分形、牛顿分形、阿波罗尼斯垫片、曼德盒">
</p>

- **单一世界连续双精度缩放**：摒弃多层渐变切换，WebGL1 引擎 [fractal-engine.ts](docs/.vitepress/components/immersive/fractal-engine.ts) 在缩放倍率跨越 `1.25e-4` 边界时自动由 `float32` 无缝接力至 **48-bit `df64` 双单精度仿真着色器**；围绕 6 组 16 位有效数字的不动点 / Misiurewicz 螺旋点 / Wada 排斥点采用 CPU 锚定减法消扰，支持 `× 0.28` 至 `× 4.9e+11` 的连续一致性放缩。
- **无缝无限平移与移动端轻量驻留**：通过环面映射 `torusOffset` 与三角镜像 `foldAnchor` 实现无边界拖拽漫游；几何距离场烘焙进 `RGBA8` 离屏 FBO，交互时自适应降采样并在松手 `95ms` 后高精度补绘，静态与纯色彩轮转阶段 GPU 迭代开销为 **`0 iter/f`**。
- **Oklab 等感知明度轮转**：在 Oklab 均匀色彩空间执行带红橙色度限幅的平滑相位轮转，白昼保持轻盈亮瓷（`L ≈ 0.70–0.97`）与高可读性深墨字迹，黑夜呈深邃冷青、绯铜与紫晶层次。

---

## Frutiger Aero 磨砂玻璃 UI、3D 旋臂星图与多维索引

进入标准主页或各专栏页面后，顶栏导航胶囊、按钮高光边缘、搜索面板与风格切换弹窗统一呈现克制的 **Frutiger Aero 磨砂玻璃** 质感，并同步适配当前风格配色与昼夜模式；标准主页首屏下方的 [3D 旋臂星系知识星图](docs/.vitepress/components/atlas/galaxy-engine.ts) 则按主题实时渲染旋臂星团与跨栏目知识连线。

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="design/readme/home-standard.webp" width="100%" alt="标准内容首页日间模式：全视口实时分形画布铺满整页背景，上方为 Aero 磨砂玻璃顶栏与可拖拽分形首屏，下方嵌有 3D 旋臂星系知识星图">
      <br><sub><b>全背景分形首页与 3D 旋臂星图</b> · 实时曼德博集全视口铺底，搭配通透 Aero 磨砂顶栏与主题着色 3D 旋臂知识星图。</sub>
    </td>
    <td width="50%" valign="top">
      <img src="design/readme/directory-aero.webp" width="100%" alt="灿烂人生暗夜模式下的每日调研栏目页，Aero 磨砂玻璃顶栏胶囊、渐变融入圆角卡片的栏目头图与精选卡片">
      <br><sub><b>Aero 玻璃栏目页与渐融头图</b> · 栏目剧照以柔和遮罩融入玻璃面板，精选调研与月份期号有序排布。</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="design/readme/search-palette.webp" width="100%" alt="Aero 磨砂玻璃风格的 Ctrl K 全局搜索命令面板，支持栏目范围切换、热门主题计数与最近更新直达">
      <br><sub><b>全局搜索面板（<code>Ctrl K</code> / <code>/</code>）</b> · 支持分栏过滤、热门主题计数与最近更新直达。</sub>
    </td>
    <td width="50%" valign="top">
      <img src="design/readme/style-switcher.webp" width="100%" alt="暗夜模式下的换一片风景书封弹窗，并列展示分形、怪物猎人、灿烂人生与艾尔登法环四套风格封面">
      <br><sub><b>「换一片风景」书封切换</b> · 分形、怪物猎人、灿烂人生与艾尔登法环四本定制封面一键同步换肤。</sub>
    </td>
  </tr>
</table>

<details>
<summary>查看全屏 INDEX 浮层、/atlas 星图与 /tags 多维筛选</summary>

<table>
  <tr>
    <td width="33.3%" valign="top">
      <img src="design/readme/immersive-directory.webp" width="100%" alt="沉浸式全屏栏目面板，双列排布 11 个专栏及全部内容入口">
      <br><sub><b>全屏 <code>INDEX</code> 栏目浮层</b> · 悬停即亮，直达 11 个专栏。</sub>
    </td>
    <td width="33.3%" valign="top">
      <img src="design/readme/knowledge-atlas.webp" width="100%" alt="知识星图中选中节点并高亮跨栏目关联连线">
      <br><sub><b>全屏知识星图（<code>/atlas</code>）</b> · 跨栏连线与原文卡片预览。</sub>
    </td>
    <td width="33.3%" valign="top">
      <img src="design/readme/tags-catalog.webp" width="100%" alt="全部内容索引页，横向平铺栏目、主题、类型和成熟度筛选胶囊">
      <br><sub><b>多维筛选总览（<code>/tags</code>）</b> · 按栏目、主题与成熟度组合检索。</sub>
    </td>
  </tr>
</table>

</details>

---

## 原生 HTML 深度调研与交互式学术阅读

### 1. 原论文实图与自绘信息图并重的调研报告

每一期 [每日调研](https://seagull-llm.pages.dev/research/) 均从一手论文、官方配方与开源仓库出发，以站点统一的原生 HTML 排版呈现：既保留原论文关键实验图号与完整读图说明，也配以自绘结构对比图与定量表格。[从「数据配方」一节开始读 SmolLM2](https://seagull-llm.pages.dev/research/2026-11-27-slm-pretraining-2026#h-data) · [最新一期：知识蒸馏技术路线全景](https://seagull-llm.pages.dev/research/2026-12-07-knowledge-distillation) · [奖励模型调研](https://seagull-llm.pages.dev/research/2026-11-29-reward-model-2026)

[![SmolLM2 的四阶段数据配比与数学语料退火实验，保留原论文图号和读图说明](design/readme/research-smollm2.webp)](https://seagull-llm.pages.dev/research/2026-11-27-slm-pretraining-2026#h-data)

### 2. 对着原文选句、`B` 键框选与 PDF 跨页批注

全站文章页与内嵌 PDF 讲义共用一套持久化批注工具：
- **网页文章**：支持任意划词高亮多色批注，以及按 **`B` 键** 或批注栏按钮直接框选任意公式、SVG 图表与段落区域（含拖近视口边缘自动滚动、自动锚点重定位）。
- **PDF 原稿**：支持单页及 **PDF 跨页连续区域框选**，批注内附带可点击页码与 Markdown + LaTeX 渲染；点击公开批注卡片即可反向跳回原文所在句段或图表页。
- **公式源码复用**：悬停任意带 TeX 源码的数学公式，一键复制纯 `TeX` 或带定界符的 `$…$`。[体验 RoPE 推导](https://seagull-llm.pages.dev/cs336/a1-transformer#derive) · [打开后训练讲义第 2 页](https://seagull-llm.pages.dev/papers/lambert-cornell-2026/#page=2)

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="design/readme/notes-pc-html.webp" width="100%" alt="DeepSeek-R1 笔记中有关奖励设计的高亮句子与右侧对应的批注卡片">
      <br><sub><b>网页划词与 Markdown/LaTeX 批注</b> · 把对奖励权重与算法细节的追问直接留在原句旁。</sub>
    </td>
    <td width="50%" valign="top">
      <img src="design/readme/notes-pc-pdf.webp" width="100%" alt="后训练讲义第 2 页中被框选的图表及对应的区域批注">
      <br><sub><b>PDF 区域与跨页框选</b> · 点批注页码瞬间跳回原始讲义与对应实验对比图。</sub>
    </td>
  </tr>
</table>

<details>
<summary>查看高亮色板、TeX 公式复制与移动端抽屉布局</summary>

<table>
  <tr>
    <td width="35%" valign="top">
      <img src="design/readme/read-highlight.webp" width="100%" alt="选文工具栏，可选预设高亮色或自定义色值">
      <br><sub><b>选色高亮工具栏</b> · 支持预设色板与自定义 HEX 色值。</sub>
    </td>
    <td width="40%" valign="top">
      <img src="design/readme/read-formula.webp" width="100%" alt="公式旁的 TeX 源码复制与定界符复制按钮">
      <br><sub><b>公式一键复制</b> · 直接复用 <code>TeX</code> 源码或 <code>$…$</code> 定界块。</sub>
    </td>
    <td width="25%" valign="top">
      <img src="design/readme/notes-mobile.webp" width="100%" alt="手机竖屏原文与底部批注抽屉">
      <br><sub><b>移动端底部抽屉</b> · 上文下笺同屏对照。</sub>
    </td>
  </tr>
</table>

</details>

---

## 本地运行、核心架构与协作约定

<details>
<summary>展开本地构建测试命令、核心模块索引与调研工作流</summary>

在仓库根目录执行以下命令（当前环境已验证 Node.js v22.23.3）：

```sh
npm ci
npm run dev       # 自动同步标签索引并启动本地热更新预览
npm run build     # 校验标签后构建完整静态站点
npm run preview   # 本地预览构建产物
```

校验脚本：`npm run test:styles`（主题/资产/分形相机与 SVG 轮廓校验，共 20 项）、`npm run test:content`（正文 HTML、公开内容边界、公式渲染、TeX 剪贴板与批注存储/API 全链路测试）、`node scripts/test-content-discovery.mjs --built`（构建产物检索与图谱校验）。

- **关键源码模块**：[站点配置](docs/.vitepress/config.mts) · [沉浸首页舞台](docs/.vitepress/components/ImmersiveHomeStage.vue) · [分形双精度引擎](docs/.vitepress/components/immersive/fractal-engine.ts) · [分形交互画布](docs/.vitepress/components/immersive/FractalCanvas.vue) · [3D 星系引擎](docs/.vitepress/components/atlas/galaxy-engine.ts) · [全屏知识星图](docs/.vitepress/components/KnowledgeAtlas.vue) · [PDF 阅读器](docs/.vitepress/components/PdfViewer.vue) · [批注存储接口](server/notes-api.ts)
- **多智能体调研与发布流**：Hermes 负责原始问题透传与调度，Codex 核对原文并整理出处笔记，Antigravity 负责结构编排、SVG 信息图绘制与站内原生 HTML 交付（Codex 不可用时由 Antigravity 全流程接管）。[协作约定](hermes/README.md) · [调研流程](research/daily.md)

</details>

---

## 许可协议

- **原创代码**采用 MIT 许可，分发代码副本或实质性部分时请保留版权与许可声明：[MIT 全文](LICENSE)。
- **原创文章与译稿说明**采用 CC BY 4.0 许可，转载、翻译或改编时请署名作者、原始链接与许可协议并注明修改：[协议全文](licenses/CC-BY-4.0.txt) · [官方中文说明](https://creativecommons.org/licenses/by/4.0/deed.zh-hans)。
- **第三方材料**（原论文、课件、引用图表、影视与游戏视觉素材、字体与第三方开源代码）均按各自原始许可使用：[CS336 作业一许可](docs/public/cs336/sources/assignment1/LICENSE) · [作业二许可](docs/public/cs336/sources/assignment2/LICENSE) · [Noto Serif SC 字体许可](docs/.vitepress/theme/fonts/OFL-NotoSerifSC.txt)。
