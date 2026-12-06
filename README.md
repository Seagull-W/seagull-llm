<p align="center">
  <a href="https://seagull-llm.pages.dev/">
    <img src="docs/public/images/along-way/train-rest.webp" width="900" alt="阳光透过列车窗帘，一位乘客靠在窗边闭目休息">
  </a>
</p>

<h1 align="center">Seagull 的学习主页</h1>

<p align="center">我在这里记录大模型与强化学习的课程实验、读论文时留下的批注，以及值得单独追下去的问题。</p>
<p align="center">
  <strong><a href="https://seagull-llm.pages.dev/">进入网站</a></strong> ·
  <a href="https://seagull-llm.pages.dev/atlas">知识星图</a> ·
  <a href="https://seagull-llm.pages.dev/tags">全部内容</a> ·
  <a href="https://seagull-llm.pages.dev/research/#精选调研">精选调研</a>
</p>

## 从哪里开始读

| 想弄清的问题 | 可以从这里开始 |
| --- | --- |
| 怎样从头实现一个 Transformer，再测出它在 GPU 上跑一步需要多久？ | [CS336 · 从 RoPE 到 Transformer 块](https://seagull-llm.pages.dev/cs336/a1-transformer) · [GPU 计时与预热实验](https://seagull-llm.pages.dev/cs336/a2-benchmark) |
| 奖励怎样影响策略更新？DeepSeek-R1 又怎样为推理任务设计奖励？ | [西湖强化学习讲义](https://seagull-llm.pages.dev/westlake-rl/) · [DeepSeek-R1 技术报告阅读笔记](https://seagull-llm.pages.dev/papers/deepseek-r1/) |
| PPO、GRPO、CISPO 的损失有何差异？奖励模型与知识蒸馏各自有哪些工程边界？ | [Agentic RL · Loss Function](https://seagull-llm.pages.dev/datawhale-agentic-rl/task-01) · [奖励模型调研](https://seagull-llm.pages.dev/research/2026-11-29-reward-model-2026) · [知识蒸馏技术路线全景](https://seagull-llm.pages.dev/research/2026-12-07-knowledge-distillation) |
| GPU 内核怎样访问显存？推理引擎怎样算出能放多少 KV Cache？ | [CUDA · SIMT 内核与合并访存](https://seagull-llm.pages.dev/cuda-notes/simt-kernels) · [vLLM · KV Cache 配置源码](https://seagull-llm.pages.dev/vllm-notes/kv-cache-config) |

## 全画幅沉浸式首页与四套视觉风格

打开网站默认进入全画幅沉浸舞台：支持 **GPU 体积粒子物理**（42,000 颗粒子随鼠标与触控实时流动）、2K 昼夜实景场景与循环影像，底部可切换同一风格下的多幕场景（支持移动端左右触控滑切），左侧直达标准首页、全屏栏目索引、知识星图与全局搜索，右上角随时切换风格、昼夜模式或切回标准内容首页。[视觉规范](VISUAL_STYLES.md)

<table>
  <tr>
    <td width="50%" valign="top"><img src="design/readme/style-paper-coast.webp" width="100%" alt="剪纸风格全画幅沉浸首页，42,000 颗 GPU 体积粒子在纸面留白中构成白鸥与浪潮"><br><sub><b>剪纸 · Paper Coast</b>　42,000 颗 GPU 粒子白鸥潮汐与海雾留白</sub></td>
    <td width="50%" valign="top"><img src="design/readme/style-monster-hunter.webp" width="100%" alt="怪物猎人风格全画幅沉浸首页，修雷德城黑龙喷火实景、锻金徽章与火星余烬"><br><sub><b>怪物猎人 · Monster Hunter</b>　修雷德城黑龙、雷狼龙等 7 幕实景与锻金徽章</sub></td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="design/readme/style-along-the-way.webp" width="100%" alt="灿烂人生风格全画幅沉浸首页，阳光洒进列车车厢与漂浮金色微尘"><br><sub><b>灿烂人生 · Along the Way</b>　列车窗光原帧与柔光微尘</sub></td>
    <td width="50%" valign="top"><img src="design/readme/style-grace-night.webp" width="100%" alt="艾尔登法环风格暗夜沉浸首页，玛莉卡实景影像与幽影暗金粒子"><br><sub><b>艾尔登法环 · Grace Archive</b>　新增玛莉卡、玛莲妮亚、葛孚雷与暗月菈妮昼夜实景</sub></td>
  </tr>
</table>

<p><b>沉浸式全屏栏目面板</b> · 在舞台左侧点开 <code>INDEX</code>，全屏毛玻璃浮层以双列排布 11 个专栏（「论文与项目解读」「每日调研」置顶第一排）及全部内容入口，悬停即可直达。<br>
<img src="design/readme/immersive-directory.webp" width="840" alt="怪物猎人风格沉浸式全屏狩猎栏目面板，双列展示 11 个专栏并将论文与项目解读、每日调研置顶第一排"></p>

## 全新 Frutiger Aero 磨砂玻璃 UI 与导航

全站共享界面升级为**克制现代 Frutiger Aero 磨砂玻璃**：顶栏导航胶囊、按钮高光边缘、弹窗背板与栏目目录卡片统一采用半透玻璃质感，并随四套风格与昼夜模式自动解耦配色（含原生 HTML 调研文章的章节徽章与组件）；手机端自动折叠桌面导航胶囊、仅保留单行紧凑工具栏。

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="design/readme/directory-aero.webp" width="100%" alt="灿烂人生暗夜模式下的每日调研栏目页，Aero 磨砂玻璃顶栏胶囊、渐变融入圆角卡片的栏目头图与精选卡片">
      <br><sub><b>Aero 玻璃栏目页与渐变头图</b> · 栏目剧照满高贴合圆角并以遮罩自然融入玻璃底板，顶栏胶囊与精选卡片层次清晰。</sub>
    </td>
    <td width="50%" valign="top">
      <img src="design/readme/home-standard.webp" width="100%" alt="标准内容首页，剪纸风格 Aero 磨砂玻璃顶栏与直接悬浮在画布上的无框交互式知识星图">
      <br><sub><b>标准首页与无框知识星图</b> · 星图去框直接悬浮在画布上，搭配 Aero 高光胶囊搜索与全屏入口。</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="design/readme/search-palette.webp" width="100%" alt="Aero 磨砂玻璃风格的 Ctrl K 全局搜索命令面板，支持栏目范围切换、热门主题计数与最近更新直达">
      <br><sub><b>全局搜索面板（Ctrl K）</b> · 按栏目范围过滤，展示动态热门主题计数与最近更新直达。</sub>
    </td>
    <td width="50%" valign="top">
      <img src="design/readme/style-switcher.webp" width="100%" alt="Aero 磨砂玻璃风格的换一片风景书封弹窗，陈列剪纸、怪物猎人、灿烂人生与艾尔登法环四本风格封面">
      <br><sub><b>「换一片风景」书封切换</b> · 四本定制封面一键同步切换全站配色、图标徽章与阅读页场景，昼夜独立可调。</sub>
    </td>
  </tr>
</table>

<details>
<summary>查看全屏知识星图与全部内容多维筛选</summary>

打开网站顶栏的「星图」或按 `/` 搜索「奖励」，选中节点即可点亮所属栏目与主题连线并跳转正文；在「全部内容」页可横向组合栏目、主题、内容类型与成熟度筛选，并在列表与图谱视图间切换。[打开全屏知识星图](https://seagull-llm.pages.dev/atlas) · [浏览「强化学习」主题](https://seagull-llm.pages.dev/tags#强化学习)

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="design/readme/knowledge-atlas.webp" width="100%" alt="知识星图中选中《奖励、优势与策略更新》，连线标出关联节点，底部卡片提供阅读入口">
      <br><sub><b>全屏知识星图（/atlas）</b> · 按 <code>/</code> 检索节点，查看跨栏目主题连线并直达正文。</sub>
    </td>
    <td width="50%" valign="top">
      <img src="design/readme/tags-catalog.webp" width="100%" alt="全部内容索引页，提供全宽搜索框与横向平铺的栏目、主题、类型和成熟度筛选胶囊">
      <br><sub><b>全部内容索引（/tags）</b> · 横向平铺栏目、主题、类型与成熟度筛选，支持列表与图谱切换。</sub>
    </td>
  </tr>
</table>

</details>

## 精选调研 · 0.5B–3B 小模型预训练

SmolLM2 在训练的哪个阶段增加数学语料？这样做对推理成绩有什么影响？下图取自文章的数据配方一节。左图追踪四个阶段的语料配比，右图比较退火时换用不同数学语料的结果。顺着正文往下读，可以对照各阶段的评测表，再回到论文原图核查。

[![SmolLM2 的四阶段数据配比与数学语料退火实验，保留原论文图号和读图说明](design/readme/research-smollm2.webp)](https://seagull-llm.pages.dev/research/2026-11-27-slm-pretraining-2026#h-data)

[从「数据配方」一节开始读](https://seagull-llm.pages.dev/research/2026-11-27-slm-pretraining-2026#h-data) · [最新一期：知识蒸馏的技术路线全景](https://seagull-llm.pages.dev/research/2026-12-07-knowledge-distillation) · [大语言模型奖励模型调研](https://seagull-llm.pages.dev/research/2026-11-29-reward-model-2026) · [进入每日调研](https://seagull-llm.pages.dev/research/)

## 对着原文读批注

我读网页时可以选中一句话、选高亮颜色，或用 Markdown 和 LaTeX 写批注。读 PDF 时也可以框住一张图，把问题留在对应页。批注公开后，读者点原文标记就能展开，也能从卡片回到当时选中的句子或图表。

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="design/readme/notes-pc-html.webp" width="100%" alt="DeepSeek-R1 笔记中有关奖励设计的高亮句子与右侧对应的批注卡片">
      <br><sub><b>网页选句</b> · 把对准确性奖励和格式奖励权重的疑问留在原句旁。</sub>
    </td>
    <td width="50%" valign="top">
      <img src="design/readme/notes-pc-pdf.webp" width="100%" alt="后训练讲义第 2 页中被框选的图表及对应的区域批注">
      <br><sub><b>PDF 框选</b> · 点批注里的页码，回到区分训练算力与测试算力的两幅图。</sub>
    </td>
  </tr>
</table>

上面两条批注是本地操作示例。文中带 TeX 源码的公式也可以直接复用，指向公式后点「TeX」即可复制，点「$…$」会连同定界符一起复制。[打开 RoPE 推导](https://seagull-llm.pages.dev/cs336/a1-transformer#derive) · [翻到讲义第 2 页](https://seagull-llm.pages.dev/papers/lambert-cornell-2026/#page=2)

<details>
<summary>查看选色、公式复制和手机批注面板</summary>

<p><b>网页高亮</b><br>
<img src="design/readme/read-highlight.webp" width="350" alt="原句处的选文工具栏，展开后可选预设高亮色或输入自定义色值"></p>

<p><b>复制公式</b><br>
<img src="design/readme/read-formula.webp" width="720" alt="RoPE 相对位置公式旁的 TeX 源码复制按钮和定界符按钮"></p>

<p><b>手机阅读</b> · 批注在底部抽屉中展开，上方保留原文。<br>
<img src="design/readme/notes-mobile.webp" width="260" alt="手机竖屏上的原文与底部批注抽屉"></p>

</details>

## 本地运行与实现

<details>
<summary>运行网站、校验测试与调研流程</summary>

在仓库根目录运行以下命令，然后打开终端显示的本地地址。本次构建使用 Node.js 22.23.3。

```sh
npm ci
npm run dev
```

用 `npm run build` 生成静态站点，`npm run preview` 预览构建结果；样式与主题状态测试可运行 `npm run test:styles`，构建后的内容检索校验可运行 `node scripts/test-content-discovery.mjs --built`。VitePress 将 Markdown 和 HTML 构建为页面，Vue 与 WebGL/Canvas 组件负责全画幅粒子舞台、知识星图、PDF 阅读和批注。线上批注通过 Cloudflare Pages Functions 与 D1 存取，本地静态预览可用于浏览正文、沉浸舞台与星图。[站点配置](docs/.vitepress/config.mts) · [沉浸首页舞台](docs/.vitepress/components/ImmersiveHomeStage.vue) · [粒子雕塑引擎](docs/.vitepress/components/immersive/particle-sculptures.ts) · [知识星图](docs/.vitepress/components/KnowledgeAtlas.vue) · [PDF 阅读器](docs/.vitepress/components/PdfViewer.vue) · [批注接口](server/notes-api.ts)

调研时，Hermes 传递原始问题并调度，Codex 核对原文并留下带出处的笔记，Antigravity 据此编排图表并默认交付与调研风格一致的原生 HTML 初稿（Codex 不可用时由 Antigravity 全流程接管）。我审阅、反馈后以站内原生 HTML 接入发布。[协作约定](hermes/README.md) · [调研流程](research/daily.md)

</details>

## 许可协议

- **原创代码**采用 MIT 许可。分发代码副本或实质性部分时须保留版权与许可声明。[MIT 全文](LICENSE)
- **原创文章**采用 CC BY 4.0。转载、翻译或改编时请注明作者、原文链接和许可，并标明改动。[协议全文](licenses/CC-BY-4.0.txt) · [官方中文说明](https://creativecommons.org/licenses/by/4.0/deed.zh-hans)
- **第三方材料**按各自的授权使用，包括论文、课件、引用图表、影视与游戏画面、字体和第三方代码。请查阅文件、图注或原始来源中的声明。[CS336 作业一许可](docs/public/cs336/sources/assignment1/LICENSE) · [作业二许可](docs/public/cs336/sources/assignment2/LICENSE) · [Noto Serif SC 字体许可](docs/.vitepress/theme/fonts/OFL-NotoSerifSC.txt)
