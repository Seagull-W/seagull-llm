---
title: "知识蒸馏的技术路线全景：从软标签到推理链"
description: "蒸馏的每条路线都在补前一条的漏：软标签只传端部统计，中间特征要求架构可比，关系蒸馏改看样本几何，DKD 拆开 TCKD 与 NCKD 才看清增益来源，on-policy 才治暴露偏差。按时间线拆 15 条主线、7 幅机制图与 4 张原文证据表，讲清各法的公式、成立条件与失效边界。"
date: "2026-12-07"
tags: ["每日调研", "知识蒸馏", "模型压缩", "on-policy 蒸馏", "推理链蒸馏", "LLM"]
---

# 知识蒸馏的技术路线全景：从软标签到推理链

## 1. 问题设定与统一记号

在深度神经网络的训练与部署之间，长期存在一对结构性矛盾：训练阶段需要高容量模型（例如大规模集成模型、深层卷积网络或千亿参数大语言模型）去平滑非凸损失地形并吸收海量统计规律，而推理阶段受限于延迟、显存与算力，往往只允许部署参数量低一到两个数量级的紧凑模型。知识蒸馏（Knowledge Distillation, KD）将这一矛盾转化为函数逼近问题：不再要求小模型独自从离散硬标签（one-hot label）中摸索泛化边界，而是借助已经训练好或同步演化的教师模型 $f_T$，将其包含的结构化预测信息迁移至目标学生模型 $f_S$。

设输入样本为 $x$，分类任务包含 $K$ 个类别，真实独热标签为 $y \in \{0,1\}^K$。教师与学生网络在最后线性层输出的对数几率（logits）分别记作 $z_T = f_T(x) \in \mathbb{R}^K$ 与 $z_S = f_S(x) \in \mathbb{R}^K$。引入温度超参数（temperature）$\tau > 0$，温度缩放后的 Softmax 概率分布记作 $p^\tau$，其第 $i$ 维分量为：

$$p_i^\tau = \frac{\exp(z_i / \tau)}{\sum_{j=1}^{K} \exp(z_j / \tau)}$$

当 $\tau = 1$ 时，$p^1$ 退化为标准 Softmax 输出，简记为 $p_S$ 或 $p_T$。经典的离线软标签蒸馏损失（Hinton 等, 2015）写为交叉熵（cross-entropy）与相对熵（Kullback–Leibler divergence, KL）的加权和：

$$\mathcal{L}_{\text{KD}} = (1 - \alpha)\,\mathrm{CE}(y, p_S) + \alpha\,\tau^2\,\mathrm{KL}(p_T^\tau \parallel p_S^\tau)$$

其中 $\alpha \in [0, 1]$ 控制硬标签监督与教师软目标监督之间的权衡。公式中最易被误解的因子是 $\tau^2$。对学生 logits $z_{S,i}$ 求软目标项 $\mathrm{KL}(p_T^\tau \parallel p_S^\tau)$ 的偏导数，可得：

$$\frac{\partial\,\mathrm{KL}(p_T^\tau \parallel p_S^\tau)}{\partial z_{S,i}} = \frac{1}{\tau}\left(p_{S,i}^\tau - p_{T,i}^\tau\right)$$

当温度 $\tau$ 远大于 logits 的幅值尺度时，对指数项做一阶泰勒展开 $\exp(z_i/\tau) \approx 1 + z_i/\tau$，代入上式并假设师生 logits 均已零均值化（即 $\sum_{j=1}^{K} z_{T,j} = \sum_{j=1}^{K} z_{S,j} = 0$），梯度在高温极限下满足：

$$\frac{\partial\,\mathrm{KL}(p_T^\tau \parallel p_S^\tau)}{\partial z_{S,i}} \approx \frac{1}{K\tau^2}\left(z_{S,i} - z_{T,i}\right)$$

这一推导同时揭示了两个关键机制。第一，随着 $\tau$ 增大，未缩放 KL 项对 $z_S$ 的梯度幅值会以 $1/\tau^2$ 的速率迅速衰减；若不乘以 $\tau^2$ 进行梯度尺度补偿，改变温度 $\tau$ 时软目标项与硬目标项 $\mathrm{CE}(y, p_S)$ 的实际梯度比例会发生剧烈漂移，导致同一个 $\alpha$ 在不同温度下失去可比性。第二，当 $\tau \to \infty$ 时，最小化软标签 KL 散度等价于最小化师生 logits 之间的均方误差 $\frac{1}{2}\|z_S - z_T\|_2^2$，此时全部非目标类别的相对大小关系都会被完整保留，从而把类别之间的几何相似度结构直接传递给学生。需要特别说明的是，上述高温极限与 logits 匹配之间的等价推导，本身就是 Hinton 等（2015）原文第 2.1 节的核心论证，而非后来研究者补写的事后解释；在有限温度下，软标签相对直接匹配 logits 的优势在于，它能抑制教师在极端负值 logits 上的噪声（这些极小概率几乎不受原始训练数据的充分约束）。

<figure class="kg-figure">
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 260" style="width:100%;height:auto;display:block"> <rect width="720" height="260" fill="#ffffff"/> <text x="360" y="26" text-anchor="middle" font-family="sans-serif" font-size="15" font-weight="bold" fill="#1e293b">输入图像「橘猫」：硬标签 / 低温输出与高温软标签（τ = 4）的分布对比</text> <!-- Left Panel: One-hot / tau=1 --> <rect x="24" y="44" width="320" height="196" rx="8" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/> <text x="184" y="68" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="bold" fill="#334155">硬标签 y 与 τ = 1 教师分布</text> <line x1="60" y1="196" x2="320" y2="196" stroke="#64748b" stroke-width="1.5"/> <!-- Bars Left --> <rect x="78" y="88" width="40" height="108" fill="#2563eb" rx="2"/> <text x="98" y="82" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#1e40af">0.996</text> <text x="98" y="216" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#334155">猫</text> <rect x="138" y="193" width="40" height="3" fill="#64748b" rx="1"/> <text x="158" y="185" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#64748b">0.003</text> <text x="158" y="216" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#334155">狗</text> <rect x="198" y="195" width="40" height="1" fill="#94a3b8"/> <text x="218" y="185" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#64748b">0.001</text> <text x="218" y="216" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#334155">狐狸</text> <rect x="258" y="195.5" width="40" height="0.5" fill="#cbd5e1"/> <text x="278" y="185" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#94a3b8">~0</text> <text x="278" y="216" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#334155">卡车</text> <text x="184" y="234" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#64748b">非目标类概率坍缩至近零，梯度信号微弱</text> <!-- Arrow --> <line x1="350" y1="142" x2="372" y2="142" stroke="#0f766e" stroke-width="2.5"/> <polygon points="370,136 382,142 370,148" fill="#0f766e"/> <text x="364" y="128" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#0f766e">τ=4</text> <!-- Right Panel: tau=4 --> <rect x="386" y="44" width="310" height="196" rx="8" fill="#f0fdfa" stroke="#5eead4" stroke-width="1.5"/> <text x="541" y="68" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="bold" fill="#115e59">高温软标签 p_T^τ（τ = 4）</text> <line x1="416" y1="196" x2="676" y2="196" stroke="#0f766e" stroke-width="1.5"/> <!-- Bars Right --> <rect x="434" y="114" width="40" height="82" fill="#0d9488" rx="2"/> <text x="454" y="108" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#115e59">0.64</text> <text x="454" y="216" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#334155">猫</text> <rect x="494" y="166" width="40" height="30" fill="#f59e0b" rx="2"/> <text x="514" y="160" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#b45309">0.22</text> <text x="514" y="216" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#334155">狗</text> <rect x="554" y="180" width="40" height="16" fill="#fbbf24" rx="2"/> <text x="574" y="174" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#b45309">0.12</text> <text x="574" y="216" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#334155">狐狸</text> <rect x="614" y="193" width="40" height="3" fill="#94a3b8" rx="1"/> <text x="634" y="186" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#64748b">0.02</text> <text x="634" y="216" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#334155">卡车</text> <text x="541" y="234" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#0f766e">「猫更像狗与狐狸，不像卡车」的相对结构显露</text> </svg>
</figure>

<span class="kg-figure-caption">图 1：关注左右两栏非目标类（狗、狐狸、卡车）柱高的变化。低温与硬标签将非目标类概率压缩到近乎不可分辨的零值，而提高温度 $\tau$ 后，教师在错类上的相对概率排序被抬升到可产生有效梯度的量级，类间语义亲疏关系随之传递给学生。</span>


学生究竟为何能从教师的软输出中获益？围绕这一问题，学界形成了三类互补但不完全等价的主流解释，每一类都有清晰的适用边界：

1. **类间相似度结构（暗知识，dark knowledge）**：Hinton 等（2015）认为软分布编码了单个样本到各个类别决策边界的距离，提供比硬标签高得多的每样本信息熵。该解释在类别数较多、语义存在明显层级结构的任务（如细粒度分类、多类别图像识别）上预测力很强，但在二分类或类别间缺乏语义关联的任务中解释力减弱，也难以单独说明为何准确率低于学生的「弱教师」或同构自蒸馏依然有效。
2. **数据分布纠正与统计方差缩减（Bayes probability approximation）**：Menon 等（2021）从统计学习视角指出，真实数据的硬标签 $y$ 只是底层贝叶斯条件分布 $p^*(y \mid x)$ 的一次离散随机采样，直接用其计算经验风险方差极高；若教师模型校准良好，其软输出 $p_T(y \mid x)$ 会比 one-hot 更接近真实贝叶斯后验，从而严格降低学生经验风险估计的方差，并对难易样本与带噪标注起到重加权作用。这一解释同样划出了失效边界：当教师严重过拟合或校准失真（例如高置信度错判）时，偏差项会压过方差缩减收益，反而毒化学生。与此密切相关的是标签平滑正则化（Label Smoothing Regularization, LSR）视角（Yuan 等, 2020）：经典 KD 可被改写为样本自适应的标签平滑，它在解释弱教师和自蒸馏的正则化收益方面非常有效，但容易低估教师准确语义排序带来的额外增益。
3. **特征流形与梯度对齐（feature / gradient alignment）**：当师生网络深度、宽度或架构差异显著时，仅靠输出层软概率无法约束浅层与中层表征的优化路径，深窄学生往往陷入劣质局部极小。通过在中间层施加特征对齐、注意力对齐或样本间关系约束（Romero 等, 2015；Park 等, 2019；Tian 等, 2020），蒸馏转变为对学生隐藏空间几何结构与梯度流向的直接塑形；其代价是对网络结构的耦合度上升，在跨架构与黑盒场景下适用性迅速收缩。

为了在不混淆工程约束的前提下横向比较二十年来的各类蒸馏方法，统一设定四个正交分类维度与三层信息面（information plane）。四个分类维度如下：

- **离线（Offline） / 在线（Online）**：教师参数是否在蒸馏前已经固定完毕（离线），还是与学生在同一训练过程中同步更新、彼此互教（在线）。
- **白盒（White-box） / 黑盒（Black-box）**：训练流程能否访问教师的内部中间表示或词表级完整 logits（白盒），还是仅能拿到教师生成的硬预测、离散文本或推理轨迹（黑盒）。
- **有原始数据（Data-available） / 无原始数据（Data-free）**：是否依赖教师原训练集或同分布的真实无标注语料（有原始数据），还是在无权访问真实数据时通过反演或对抗生成合成伪样本（无原始数据）。
- **同策略（On-policy） / 异策略（Off-policy）**：主要针对自回归序列生成任务——训练所用的输入前缀与序列轨迹是由学生当前策略自行采样生成（on-policy），还是来自固定标注集或教师预先生成的离线语料（off-policy）。判别式单步分类任务不存在自回归前缀偏移，通常归为 off-policy。

与之对应，知识从教师流向学生的通道可划分为三层**信息面**：① **输出面**（logits、软概率分布、生成文本与推理链）；② **中间表示面**（隐层特征图、空间/自注意力矩阵、层间流矩阵、样本间几何关系）；③ **数据面**（原始有标/无标数据、反演或对抗合成数据、学生自生成轨迹）。

---

## 2. 时间线总览

知识蒸馏从 2006 年的集成模型压缩起步，经历了输出软标签形式化、中间层表征对齐、样本间关系建模、无教师与无数据松绑、解耦 logits 再审视，最终在大语言模型时代转向自回归同策略对齐与推理链迁移。表 1 按时间顺序梳理了各条主线的代表工作、调用的信息面，以及每一步对前一路线缺陷的直接回应。

| 年份 | 路线与代表工作 | 用到的信息面 | 它补的是什么 |
| :--- | :--- | :--- | :--- |
| 2006 | 模型压缩（集成转单模型）（Buciluǎ 等, 2006, KDD 2006） | 输出面（伪标签/软预测）+ 数据面（无标注数据） | 解决多模型集成推理延迟与存储过高的问题 |
| 2015 | 经典软标签 KD（Hinton 等, 2015, arXiv:1503.02531） | 输出面（温度缩放 logits / 软分布）+ 数据面（原始数据） | 低温 Softmax 压扁非目标类概率，无法有效传递类间相似结构 |
| 2015 | 中间层特征蒸馏（FitNets）（Romero 等, 2015, ICLR 2015 / arXiv:1412.6550） | 中间表示面（隐层特征）+ 输出面 | 仅靠末端软标签难以优化更深更窄的学生网络，易陷劣质极小 |
| 2017 | 注意力迁移（AT）（Zagoruyko & Komodakis, 2017, ICLR 2017 / arXiv:1612.03928） | 中间表示面（空间注意力图）+ 输出面 | FitNets 需逐通道对齐并引入额外回归器，通道维度不匹配时约束过硬 |
| 2017 | 层间流矩阵蒸馏（FSP）（Yim 等, 2017, CVPR 2017） | 中间表示面（跨层特征内积矩阵） | 单层静态特征难以刻画教师「如何逐层变换信息」的求解过程 |
| 2018 | 在线深度互学习（DML）（Zhang 等, 2018, CVPR 2018 / arXiv:1706.00384） | 输出面（同伴软分布）+ 数据面（原始数据） | 离线两阶段蒸馏必须预先训练高成本强教师，训练管线重 |
| 2018 | 迭代自蒸馏（BAN）（Furlanello 等, 2018, ICML 2018 / arXiv:1805.04770） | 输出面（同构前代教师软分布） | 质疑蒸馏仅服务于模型压缩，探索无更大教师时软目标的自身增益 |
| 2019 | 关系知识蒸馏（RKD）（Park 等, 2019, CVPR 2019 / arXiv:1904.05068） | 中间表示面（样本间距离与角度关系） | 逐样本绝对特征对齐在师生容量差或架构差较大时严重失配 |
| 2019–2020 | 预训练模型蒸馏：DistilBERT / PKD / TinyBERT / MiniLM（Sanh 2019；Sun 2019；Jiao 2020；Wang 2020） | 输出面 + 中间表示面（隐态、注意力、Value 关系） | 深层预训练模型要在预训练与微调两阶段分别压缩 |
| 2019–2020 | 数据无关蒸馏：DAFL / ZSKT / DFAD / DeepInversion（Chen 2019；Micaelli 2019；Yin 2020） | 数据面（合成样本）+ BN 统计 | 拿不到教师原始训练数据 |
| 2020 | 对比表示蒸馏（CRD）（Tian 等, 2020, ICLR 2020 / arXiv:1910.10699） | 中间表示面（跨样本对比互信息）+ 输出面 | 逐维 $L_2$ 特征损失隐含维度条件独立假设，丢失高阶跨维结构依赖 |
| 2022 | 解耦知识蒸馏（DKD）（Zhao 等, 2022, CVPR 2022 / arXiv:2203.08679） | 输出面（解耦目标类与非目标类 logits） | 经典 KD 将非目标类损失与 $(1 - p_{T,t}^\tau)$ 耦合，反而压制高置信样本的暗知识 |
| 2023–2024 | 同策略 LLM 蒸馏：GKD / MiniLLM / DistiLLM（Agarwal 2024；Gu 2024；Ko 2024） | 学生自生成序列 + 词表级分布 | 离线 SeqKD 与前向 KL 的暴露偏差、模式覆盖 |
| 2023–2025 | 推理链蒸馏：Orca 2 / R1-Distill / s1 / LIMO（Mitra 2023；DeepSeek-AI 2025；Muennighoff 2025） | 文本推理过程 + 精选长思维链 | 闭源或跨词表教师拿不到 logits；只学答案迁不动多步推理 |
| 2023–2025 | 智能体轨迹蒸馏（新兴）：FireAct / AgentTuning / Lumos | 多轮环境交互轨迹 + 工具调用动作 | 静态推理链覆盖不到工具反馈与长程纠错 |

---

## 3. 各技术路线逐条展开

### 3.1 从集成压缩到软标签蒸馏：输出面的奠基

> **四维定位**：离线（Offline） ｜ 白盒（需完整 logits 或概率） ｜ 有原始数据（Data-available） ｜ 异策略（Off-policy）

在神经网络尚未主导工业界的 2006 年，高精度模型往往是成百上千棵决策树、神经网络与支持向量机构成的庞大集成，在线推理几乎不可行。Buciluǎ 等（2006）发现，如果仅用有限的真实标注集训练单个紧凑神经网络，其泛化误差远高于集成；但若借助大量廉价的无标注数据，先由集成模型给出连续预测值（伪标签）再让小模型拟合这些预测，单模型便能逼近集成的泛化水平。信息在这里完全沿**输出面与数据面**流动：无标注数据充当「探针」，将集成函数在输入空间各处的局部响应采样出来交给学生模仿。

到了深层神经网络时代，标准 Softmax 分类器的输出却极为尖锐：对于绝大多数训练样本，教师在正确类别上的概率高达 $0.999$ 以上，其余类别的概率在浮点精度边缘趋近于零，导致直接拟合教师概率退化为拟合硬标签。Hinton 等（2015）因此引入温度参数 $\tau > 1$ 拉平 Softmax 分布，并提出前文给出的统一损失：

$$\mathcal{L}_{\text{KD}} = (1 - \alpha)\,\mathrm{CE}(y, p_S) + \alpha\,\tau^2\,\mathrm{KL}(p_T^\tau \parallel p_S^\tau)$$

当 $\tau$ 从 1 升高到 3–10 时，教师原本藏在极小概率里的次优类别排序被放大（如图 1 所示），学生在每个样本上不再只得到「它是一只猫」的 1 比特信号，而是同时获得「它比狐狸更像狗，且完全不像卡车」的连续约束。随着样本在输出空间被这些软约束钉住相对位置，学生决策边界的泛化能力显著提升。

然而，这种纯粹在输出面做功的路线建立在两个隐含前提上：第一，教师输出分布经过良好校准，且与学生之间的容量差距（capacity gap）不至于大到学生根本无法拟合教师的函数形态；第二，学生自身的优化难度可控，仅凭末端梯度回传便能学好浅层特征。Cho & Hariharan（2019）以及 Mirzadeh 等（2020）的实证研究揭示了这一路线的失效边界：当教师网络远大于学生网络时，更强、更准确的教师反而可能导致更差的学生，因为小模型受限于表达容量，在强行拟合高度复杂的教师软分布时出现了严重的优化欠拟合与校准失配。针对这一现象，Mirzadeh 等（2020）提出了引入中等规模「助教模型（Teacher Assistant, TAKD）」的多步接力蒸馏；而在另一条更早展开的技术分支里，研究者选择直接打开网络黑箱，把监督信号注入学生的中间隐层。

---

### 3.2 中间表示与结构化特征对齐：打开网络内部的通道

> **四维定位**：离线（Offline） ｜ 白盒（White-box，需访问隐层与注意力） ｜ 有原始数据（Data-available） ｜ 异策略（Off-policy）

仅用末端软标签监督学生时，深度更深但通道更窄的学生网络（thin deep nets）会遇到严重的优化瓶颈：梯度经过十余层非线性变换反传到浅层时已经弥散，学生即便在理论上拥有足够表达力，也难以收敛到良好解。Romero 等（2015）提出的 **FitNets** 正是为了打破「学生只能比教师浅、不能比教师深」的限制，将知识传递从输出面下沉到**中间表示面**。

FitNets 采用两阶段训练：第一阶段在教师网络的中间某层选取特征输出作为「提示（hint）」，在学生网络的对应层选取特征作为「受导层（guided layer）」，最小化两者之间的欧氏距离；第二阶段再用经典软标签 KD 联合微调全网。其因果机制包含三个常被忽略的关键设计：

1. **为什么 hint 层必须选在中间偏浅的位置？** 浅层特征主要编码边缘、纹理等通用低级统计量，语义区分度弱，单独对齐对最终分类帮助有限；反之，如果把 hint 层选在靠近输出端的极深层，细窄学生由于参数容量不足，会被迫把宝贵的表达能力耗费在死记教师高维语义坐标上，反而形成过度正则化（over-regularization），丧失后续适应分类任务的自由度。将 hint 层定在网络中部偏浅的位置，相当于在第一阶段帮学生把前半段特征提取器初始化到一个与教师对齐的良好优化盆地，同时为后半段保留足够的可塑空间。
2. **回归器（regressor）的作用与跨维度对齐机制**：学生的受导层通道数往往远小于教师的 hint 层，甚至空间分辨率也不同，两者张量形状无法直接相减。FitNets 在学生受导层之后接入一个轻量的卷积线性投影（回归器）$r(\cdot; W_r)$，将学生特征 $u_g(x; W_{\text{guided}})$ 映射到与教师提示特征 $v_h(x; W_{\text{hint}})$ 相同的通道与空间维度：

$$\mathcal{L}_{\text{HT}}(W_{\text{guided}}, W_r) = \frac{1}{2}\left\| u_h\big(x; W_{\text{hint}}\big) - r\Big(v_g\big(x; W_{\text{guided}}\big); W_r\Big) \right\|_2^2$$

这一投影的本质并非要求学生逐通道复刻教师，而是要求学生受导层的低维特征经线性变换后能够张成（span）教师提示特征的主要子空间；一旦第一阶段完成，回归器 $r$ 就会被直接丢弃，推理阶段不增加任何参数或延迟。

<figure class="kg-figure">
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 270" style="width:100%;height:auto;display:block"> <rect width="720" height="270" fill="#ffffff"/> <text x="360" y="25" text-anchor="middle" font-family="sans-serif" font-size="15" font-weight="bold" fill="#1e293b">FitNets：Hint 层位置、Regressor 跨维映射与两阶段监督</text> <!-- Teacher row --> <text x="48" y="84" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="bold" fill="#1e40af">宽浅教师</text> <text x="48" y="102" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#64748b">f_T (冻结)</text> <rect x="96" y="56" width="84" height="58" rx="6" fill="#dbeafe" stroke="#3b82f6" stroke-width="1.5"/> <text x="138" y="89" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#1e3a8a">浅层块</text> <line x1="180" y1="85" x2="210" y2="85" stroke="#3b82f6" stroke-width="2"/> <rect x="210" y="50" width="120" height="70" rx="6" fill="#bfdbfe" stroke="#1d4ed8" stroke-width="2.5"/> <text x="270" y="79" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="bold" fill="#1e3a8a">Hint 层</text> <text x="270" y="100" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#1e40af">C_T × H × W</text> <line x1="330" y1="85" x2="380" y2="85" stroke="#3b82f6" stroke-width="2"/> <rect x="380" y="56" width="120" height="58" rx="6" fill="#dbeafe" stroke="#3b82f6" stroke-width="1.5"/> <text x="440" y="89" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#1e3a8a">高层与分类头</text> <line x1="500" y1="85" x2="554" y2="85" stroke="#3b82f6" stroke-width="2"/> <rect x="554" y="62" width="128" height="46" rx="6" fill="#eff6ff" stroke="#2563eb" stroke-width="1.5"/> <text x="618" y="89" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#1d4ed8">软标签 p_T^τ</text> <!-- Student row --> <text x="48" y="204" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="bold" fill="#0f766e">深窄学生</text> <text x="48" y="222" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#64748b">f_S (训练)</text> <rect x="96" y="188" width="46" height="38" rx="5" fill="#ccfbf1" stroke="#14b8a6" stroke-width="1.5"/> <text x="119" y="211" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#115e59">L1</text> <line x1="142" y1="207" x2="158" y2="207" stroke="#14b8a6" stroke-width="2"/> <rect x="158" y="188" width="46" height="38" rx="5" fill="#ccfbf1" stroke="#14b8a6" stroke-width="1.5"/> <text x="181" y="211" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#115e59">L2</text> <line x1="204" y1="207" x2="220" y2="207" stroke="#14b8a6" stroke-width="2"/> <rect x="220" y="184" width="100" height="46" rx="6" fill="#99f6e4" stroke="#0f766e" stroke-width="2.5"/> <text x="270" y="204" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#134e4a">Guided 层</text> <text x="270" y="222" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#0f766e">C_S ≪ C_T</text> <line x1="320" y1="207" x2="344" y2="207" stroke="#14b8a6" stroke-width="2"/> <rect x="344" y="188" width="52" height="38" rx="5" fill="#ccfbf1" stroke="#14b8a6" stroke-width="1.5"/> <text x="370" y="211" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#115e59">L4</text> <line x1="396" y1="207" x2="412" y2="207" stroke="#14b8a6" stroke-width="2"/> <rect x="412" y="188" width="52" height="38" rx="5" fill="#ccfbf1" stroke="#14b8a6" stroke-width="1.5"/> <text x="438" y="211" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#115e59">L5</text> <line x1="464" y1="207" x2="480" y2="207" stroke="#14b8a6" stroke-width="2"/> <rect x="480" y="188" width="52" height="38" rx="5" fill="#ccfbf1" stroke="#14b8a6" stroke-width="1.5"/> <text x="506" y="211" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#115e59">头</text> <line x1="532" y1="207" x2="554" y2="207" stroke="#14b8a6" stroke-width="2"/> <rect x="554" y="184" width="128" height="46" rx="6" fill="#f0fdfa" stroke="#0d9488" stroke-width="1.5"/> <text x="618" y="211" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#0f766e">学生输出 p_S^τ</text> <!-- Regressor & Stage 1 alignment --> <rect x="210" y="136" width="120" height="32" rx="6" fill="#fef3c7" stroke="#d97706" stroke-width="2" stroke-dasharray="4 2"/> <text x="270" y="157" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#92400e">Regressor r(·)</text> <line x1="270" y1="184" x2="270" y2="170" stroke="#d97706" stroke-width="2"/> <line x1="270" y1="136" x2="270" y2="122" stroke="#d97706" stroke-width="2"/> <text x="394" y="150" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#b45309">阶段一：L_HT 对齐</text> <text x="394" y="168" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#64748b">（推理时丢弃 r）</text> <!-- Stage 2 alignment --> <line x1="618" y1="112" x2="618" y2="180" stroke="#dc2626" stroke-width="2" stroke-dasharray="5 3"/> <rect x="552" y="134" width="134" height="28" rx="4" fill="#fef2f2" stroke="#fca5a5" stroke-width="1"/> <text x="619" y="153" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#b91c1c">阶段二：经典 KD</text> <text x="360" y="256" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#475569">中前部 Hint 层稳定学生早期特征提取，后半段网络保留独立适配分类任务的容量</text> </svg>
</figure>

<span class="kg-figure-caption">图 2：关注中部虚线框中的 Regressor 及其在阶段一和阶段二中的角色切换。学生受导层的通道维度 $C_S$ 远小于教师 Hint 层 $C_T$，借助临时投影 $r(\cdot)$ 在子空间内对齐中前部特征后，阶段二再由末端软标签微调全网并移除 $r(\cdot)$。</span>


FitNets 开启了中间表示蒸馏的浪潮，后续两项工作进一步放松了逐元素特征匹配的刚性约束。Zagoruyko & Komodakis（2017）提出**注意力迁移（Attention Transfer, AT）**，将三维卷积特征张量 $A \in \mathbb{R}^{C \times H \times W}$ 沿通道维度聚合为二维空间注意力图 $F_{\text{sum}}^p(A) = \sum_{c=1}^{C} |A_c|^p$ 并做 $L_2$ 归一化，迫使学生关注与教师相同的空间判别区域；由于通道维在聚合时被消去，AT 完全不需要额外回归器。Yim 等（2017）的 **FSP（Flow of Solution Procedure）** 则更进一步，不再对齐某一层的静态特征，而是计算网络相邻两层特征 $F^{(1)} \in \mathbb{R}^{m \times h \times w}$ 与 $F^{(2)} \in \mathbb{R}^{n \times h \times w}$ 之间的跨层内积矩阵 $G_{i,j}(x) = \frac{1}{h \cdot w} \sum_{s=1}^{h}\sum_{t=1}^{w} F_{i,s,t}^{(1)}(x) F_{j,s,t}^{(2)}(x)$，以此刻画「特征从输入流向输出时的变换关系」，既加快了学生优化速度，也允许教师与学生处于不同任务或深度配置。

这套中间表示对齐范式在 2019–2020 年被系统性地移植到了预训练 Transformer 压缩（BERT 蒸馏）中，演化出清晰的技术阶梯：

- **DistilBERT**（Sanh 等, 2019）主要在预训练阶段用教师隔层参数初始化 6 层学生，并结合掩码语言模型损失、软标签 KL 与隐层余弦距离，走轻量级通用压缩路线；
- **PKD（Patient Knowledge Distillation）**（Sun 等, 2019）指出只在下游任务最后一层蒸馏会过早丢失中间语义，提出在微调阶段让学生的多个中间层「耐心地」对齐教师对应层（skip 或 last 策略）的 `[CLS]` 表示；
- **TinyBERT**（Jiao 等, 2020）采用通用预训练蒸馏与任务特定蒸馏两阶段架构，同时对齐词嵌入层、各隐层状态（带线性投影矩阵以兼容窄隐藏维）、多头自注意力矩阵以及最终 logits，并配合数据增广在 4 层极小模型上保住绝大部分语言理解能力；
- **MiniLM**（Wang 等, 2020）则发现逐层对应关系限制了学生层数的自由度，提出**深度自注意力蒸馏（deep self-attention distillation）**：仅对齐教师最后一层的自注意力分布以及 Value 向量之间的点积关系矩阵（value-relation），从而彻底解除了学生层数与隐藏维度对教师的绑定。

中间表示对齐的**成立条件**是师生网络具有可比的分层抽象结构（例如同为卷积网络或同为 Transformer 编码器）且教师白盒可访问。其**失效条件**同样明确：当师生架构跨度极大（如 CNN 蒸馏至 MLP 或视觉 Transformer，或层数/词表完全异构），强行指定层对层映射不仅难以找到语义等价层，还会因归纳偏置冲突而损害学生泛化。这也直接催生了下一条路线——从对齐「单个样本的绝对特征」转向对齐「多个样本之间的相对几何关系」。

---

### 3.3 样本间关系与对比表征蒸馏：超越绝对坐标的几何迁移

> **四维定位**：离线（Offline） ｜ 白盒（White-box，需访问特征表示） ｜ 有原始数据（Data-available） ｜ 异策略（Off-policy）

当教师与学生的表征维度、网络家族甚至容量相差悬殊时，强迫学生把每个样本映射到与教师完全一致的特征坐标点上，往往在几何上就是不可实现的：一个低维嵌入空间无法在不扭曲局部邻域的前提下无损容纳高维流形。Park 等（2019）提出的**关系知识蒸馏（Relational Knowledge Distillation, RKD）**由此将信息面从单个样本的表示向量转向**多样本构成的几何结构关系**。

RKD 定义了两种关系势能函数（potential function），分别刻画二元组距离与三元组角度。记 $t_i = f_T^{\text{feat}}(x_i)$ 与 $s_i = f_S^{\text{feat}}(x_i)$ 为师生对样本 $x_i$ 提取的特征表示。**二元距离关系（distance-wise potential）**衡量小批量（mini-batch）内任意两个样本的相对欧氏距离：

$$\psi_D(t_i, t_j) = \frac{1}{\mu}\|t_i - t_j\|_2, \qquad \mu = \frac{1}{|\mathcal{X}^2|}\sum_{(x_i, x_j)\in \mathcal{X}^2} \|t_i - t_j\|_2$$

用批内平均距离 $\mu$ 做归一化至关重要：教师与学生特征向量的绝对模长尺度往往不同，归一化消除了全局尺度差异，只保留「谁离谁更近、谁离谁更远」的相对比例。在此基础上，**三元角度关系（angle-wise potential）**进一步刻画样本三元组 $(x_i, x_j, x_k)$ 在特征空间中张成的夹角余弦：

$$\psi_A(t_i, t_j, t_k) = \cos \angle t_i t_j t_k = \left\langle e^{ij},\, e^{kj} \right\rangle, \qquad e^{ij} = \frac{t_i - t_j}{\|t_i - t_j\|_2}, \quad e^{kj} = \frac{t_k - t_j}{\|t_k - t_j\|_2}$$

RKD 使用 Huber 损失 $\ell_\delta$ 分别对齐师生在距离关系与角度关系上的势能差：

$$\mathcal{L}_{\text{RKD-D}} = \sum_{(x_i, x_j)\in \mathcal{X}^2} \ell_\delta\big(\psi_D(t_i, t_j),\, \psi_D(s_i, s_j)\big), \qquad \mathcal{L}_{\text{RKD-A}} = \sum_{(x_i, x_j, x_k)\in \mathcal{X}^3} \ell_\delta\big(\psi_A(t_i, t_j, t_k),\, \psi_A(s_i, s_j, s_k)\big)$$

为什么这种关系约束比绝对特征对齐更耐受容量差与架构差？从几何不变性看，相对距离与三元夹角对特征空间的刚体旋转、平移、正交变换以及均匀缩放天然不变。学生不再需要费力去对齐教师的坐标系原点与坐标轴朝向，只需在自己的低维空间里重建出等价的局部流形拓扑；同时，三元角度作为高阶几何不变量，包含了比单纯距离更丰富的局部曲率与方向信息，因此在实际训练中往往收敛更快、泛化提升更明显。

<figure class="kg-figure">
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 265" style="width:100%;height:auto;display:block"> <rect width="720" height="265" fill="#ffffff"/> <text x="360" y="25" text-anchor="middle" font-family="sans-serif" font-size="15" font-weight="bold" fill="#1e293b">RKD：跨异构特征空间保持二元相对距离与三元几何角度</text> <!-- Teacher high-dim space --> <rect x="26" y="44" width="290" height="200" rx="10" fill="#eff6ff" stroke="#93c5fd" stroke-width="1.5"/> <text x="171" y="68" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="bold" fill="#1e40af">教师高维特征空间 (d_T 维)</text> <!-- Triangle in teacher space --> <line x1="86" y1="186" x2="176" y2="104" stroke="#2563eb" stroke-width="2.5"/> <line x1="176" y1="104" x2="268" y2="178" stroke="#2563eb" stroke-width="2.5"/> <line x1="86" y1="186" x2="268" y2="178" stroke="#60a5fa" stroke-width="2" stroke-dasharray="5 3"/> <!-- Angle arc at t_j (176, 104) --> <path d="M 155 123 A 26 26 0 0 0 198 122" fill="none" stroke="#dc2626" stroke-width="2.5"/> <text x="176" y="148" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#b91c1c">θ_T</text> <!-- Distance labels --> <text x="112" y="138" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#1d4ed8">d_ij / μ_T</text> <text x="244" y="132" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#1d4ed8">d_kj / μ_T</text> <!-- Nodes Teacher --> <circle cx="86" cy="186" r="14" fill="#1d4ed8"/> <text x="86" y="191" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#ffffff">t_i</text> <circle cx="176" cy="104" r="14" fill="#1d4ed8"/> <text x="176" y="109" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#ffffff">t_j</text> <circle cx="268" cy="178" r="14" fill="#1d4ed8"/> <text x="268" y="183" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#ffffff">t_k</text> <text x="171" y="228" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#334155">绝对坐标与模长较大，无需强行对齐</text> <!-- Center transfer arrows --> <rect x="328" y="96" width="96" height="92" rx="8" fill="#fef3c7" stroke="#f59e0b" stroke-width="1.5"/> <text x="376" y="118" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#92400e">对齐不变量</text> <text x="376" y="142" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#1d4ed8">ψ_D 比例距离</text> <text x="376" y="164" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#b91c1c">ψ_A 夹角余弦</text> <text x="376" y="182" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#64748b">→</text> <!-- Student low-dim space (rotated & scaled) --> <rect x="436" y="44" width="258" height="200" rx="10" fill="#f0fdfa" stroke="#5eead4" stroke-width="1.5"/> <text x="565" y="68" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="bold" fill="#0f766e">学生低维特征空间 (d_S ≪ d_T)</text> <!-- Rotated & smaller triangle in student space --> <line x1="494" y1="118" x2="588" y2="112" stroke="#0d9488" stroke-width="2.5"/> <line x1="588" y1="112" x2="626" y2="188" stroke="#0d9488" stroke-width="2.5"/> <line x1="494" y1="118" x2="626" y2="188" stroke="#5eead4" stroke-width="2" stroke-dasharray="5 3"/> <!-- Angle arc at s_j (588, 112) --> <path d="M 565 114 A 24 24 0 0 0 598 134" fill="none" stroke="#dc2626" stroke-width="2.5"/> <text x="566" y="144" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#b91c1c">θ_S ≈ θ_T</text> <!-- Nodes Student --> <circle cx="494" cy="118" r="14" fill="#0f766e"/> <text x="494" y="123" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#ffffff">s_i</text> <circle cx="588" cy="112" r="14" fill="#0f766e"/> <text x="588" y="117" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#ffffff">s_j</text> <circle cx="626" cy="188" r="14" fill="#0f766e"/> <text x="626" y="193" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#ffffff">s_k</text> <text x="565" y="228" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#334155">允许旋转与缩放，但保持局部几何结构</text> </svg>
</figure>

<span class="kg-figure-caption">图 3：对比左右两块特征空间中的三角形姿态。学生空间的三角形发生了整体旋转与尺度缩放，但相对边长比 $\psi_D$ 与夹角 $\theta_S \approx \theta_T$ 得以保持，从而绕开了异构网络间绝对坐标无法逐维对齐的障碍。</span>


沿着「捕捉高阶跨样本结构依赖」这一思路，Tian 等（2020）进一步从信息论角度审视传统特征蒸馏：无论是 FitNets 的逐维 $L_2$ 损失还是多数中间层对齐方法，都在隐含假设特征各维度条件独立，难以捕捉复杂的跨维非线性相关性。他们提出的**对比表示蒸馏（Contrastive Representation Distillation, CRD）**将蒸馏转化为最大化师生表示之间互信息 $I(f_T(x); f_S(x))$ 的下界问题。对同一个样本 $x_i$，师生表示对 $(t_i, s_i)$ 构成正样本对；对不同样本 $x_i, x_j$，$(t_j, s_i)$ 构成来自记忆库（memory bank）的大量负样本对。通过优化类 InfoNCE 的对比损失，学生被拉向同一输入对应的教师表征，同时推离其他样本的教师表征：

$$\mathcal{L}_{\text{CRD}} = -\mathbb{E}_{q(T, S \mid C=1)}[\log h(t, s)] - N\,\mathbb{E}_{q(T, S \mid C=0)}[\log(1 - h(t, s))]$$

其中 $h(t, s)$ 是衡量师生表示一致性的判别器（由余弦相似度经温度缩放与记忆库噪声比构成），$N$ 为每个正样本配对的负样本数量。

关系与对比路线的**成立条件**是拥有足够大且类别多样的批量或负样本记忆库，以支撑丰富的几何三元组和跨样本对比信号；在图像检索、度量学习与异构视觉骨干压缩上效果尤为突出。其**失效条件**在于计算与存储开销随样本关系阶数上升（三元组数量为 $O(B^3)$，CRD 需维护大规模特征记忆库），且当批量过小、类别高度不平衡或样本本身存在大量近重复时，负样本采样会出现假阴性（false negatives）进而扭曲特征几何。这一路线奠定了后来跨模态对齐（如视觉-语言双塔蒸馏）的表示层基础。

---

### 3.4 在线互学习、自蒸馏与数据无关蒸馏：打破「先验强教师」与「原始数据」双重依赖

> **四维定位**：DML（在线 / 白盒 / 有原始数据 / Off-policy）；BAN（迭代离线 / 白盒 / 有原始数据 / Off-policy）；DFKD（离线 / 白盒 / 无原始数据 / 合成数据面）

前述三条路线都默认两个前提成立：首先，手里已经有一个训练好、参数量大得多的强教师；其次，手里握有教师的原始训练数据。现实工程中这两个前提经常至少缺其一——要么从头训练超大教师的算力成本难以承受，要么由于医疗隐私、商业合规或老旧模型归档，原始训练集早已不可获取。2018–2020 年间，三条分别松绑上述前提的分支逐步成型。

**打破「预训练强教师」依赖的在线互学习与自蒸馏**。Zhang 等（2018）提出的**深度互学习（Deep Mutual Learning, DML）**取消了离线教师阶段：令 $M$ 个结构相同或不同的学生网络（即使容量同样很小）从随机初始化出发同步训练，每个网络既优化真实标签交叉熵，又将同伴当前的软输出作为动态教师：

$$\mathcal{L}_{\text{DML}}^{(m)} = \mathrm{CE}(y, p_m) + \frac{1}{M-1}\sum_{k=1, k\neq m}^{M} \mathrm{KL}(p_k \parallel p_m)$$

因果上看，不同随机初始化的同伴网络会在各自局部收敛轨迹上发现略有差异的判别特征，互教过程本质上要求每个网络在保持自身分类正确的同时向同伴的后验分布靠拢，从而迫使参数落入更平坦（flatter）的损失极小值区域，提升泛化性能。同年，Furlanello 等（2018）的**重生网络（Born-Again Networks, BAN）**给出了更具理论冲击力的结果：即便学生与教师拥有**完全相同的网络架构与参数量**，用第 $g-1$ 代教师的软输出训练第 $g$ 代同构学生，后代学生仍能稳定超越前代教师。BAN 进一步分析指出，同构自蒸馏之所以奏效，是因为教师软输出天然按样本难度对每个样本的梯度做了隐式重加权（即所谓「暗知识重加权」），放大了有辨别价值样本的影响并缓和了硬标签过拟合。这两类方法共同推动了后来单阶段在线蒸馏框架与自蒸馏正则化技术的普及，但其收益通常在迭代 2–3 代后饱和，且 DML 在训练期需同时在显存中维持多份网络。

**打破「原始数据」依赖的数据无关蒸馏（Data-Free Knowledge Distillation, DFKD）**。当原始训练数据完全缺失时，核心问题转变为：如何仅凭固定白盒教师 $f_T$ 内部残存的统计记忆，在**数据面**逆向合成足以覆盖决策边界的替代样本 $\hat{x}$？早期代表工作 **DAFL**（Chen 等, 2019）将冻结教师视作判别器，训练一个生成器 $G(z)$，使其合成图像能触发教师的高置信度独热响应、高特征激活值与类别均衡的信息熵。然而，只追求教师高置信度容易让合成样本扎堆在远离决策边界的简单区域，学生很难学到精细分类面。为此，**ZSKT**（Micaelli & Storkey, 2019）与 **DFAD**（Fang 等, 2019）引入了极小极大对抗博弈：生成器不再讨好教师，而是专门生成使教师与学生输出分歧最大的「困难样本」，学生则在这些分歧样本上追赶教师：

$$\min_{f_S}\,\max_{G}\;\mathbb{E}_{z \sim \mathcal{N}(0, I)}\Big[\mathcal{D}\big(f_T(G(z)),\, f_S(G(z))\big)\Big]$$

其中 $\mathcal{D}$ 为 KL 散度或 $L_1$ 差异度量。另一条更直接的技术路径是 **DeepInversion**（Yin 等, 2020），它不额外训练生成器，而是直接把输入像素 $\hat{x}$ 当作可优化变量，从随机高斯噪声出发利用反向传播迭代反演图像。其核心洞见在于利用卷积网络**批归一化（Batch Normalization, BN）**层中永久保存的训练集通道均值 $\mu_l$ 与方差 $\sigma_l^2$ 作为强先验约束：

$$\mathcal{R}_{\text{feature}}(\hat{x}) = \sum_{l}\left(\left\|\tilde{\mu}_l(\hat{x}) - \mu_l\right\|_2 + \left\|\tilde{\sigma}_l^2(\hat{x}) - \sigma_l^2\right\|_2\right)$$

再结合图像总变差正则（抑制高频噪声）与师生之间的 Jensen–Shannon 散度最大化（Adaptive DeepInversion，迫使反演样本覆盖学生尚未学会的困难区域），DeepInversion 在不接触单张真实 ImageNet 图片的前提下，反演出具备清晰语义结构的合成图像并完成蒸馏。

DFKD 的**成立条件**是教师为完全白盒、可微，且（对反演类方法而言）内部包含可靠的统计先验（如 BN 层均值方差）。其**失效条件**也很明显：首先，合成或反演的计算开销极高，在高分辨率图像和大规模类别数上容易发生模式坍塌（mode collapse），覆盖不到真实数据流形的长尾区域；其次，一旦教师改用 LayerNorm（如多数 Transformer）或仅提供黑盒推理接口，BN 反演先验立刻失效，此时数据无关蒸馏的性能往往显著落后于哪怕只含少量真实无标注数据的传统蒸馏。

---

### 3.5 重新审视输出面：解耦知识蒸馏（DKD）

> **四维定位**：离线（Offline） ｜ 白盒（White-box，需完整 logits） ｜ 有原始数据（Data-available） ｜ 异策略（Off-policy）

到 2020 年前后，视觉蒸馏领域普遍形成了一种直觉：纯输出面的 logits 蒸馏已经触顶，想要继续提点只能不断堆叠复杂的中间层特征对齐与对比损失。Zhao 等（2022）提出的**解耦知识蒸馏（Decoupled Knowledge Distillation, DKD）**打破了这一共识，证明经典 KD 表现逊于特征蒸馏并非因为 logits 里信息不够，而是因为经典 KL 损失的代数结构本身锁死了暗知识的释放。

设当前样本的真实类别索引为 $t$。对任意温度缩放概率分布 $p^\tau$，定义两个辅助分布：其一是区分「目标类 $t$ vs 所有非目标类 $\setminus t$」的二元分布 $b = [p_t^\tau,\; p_{\setminus t}^\tau]$，其中 $p_{\setminus t}^\tau = \sum_{k \neq t} p_k^\tau = 1 - p_t^\tau$；其二是在所有非目标类上重新归一化后的条件分布 $\hat{p}^\tau$，第 $i \neq t$ 维为 $\hat{p}_i^\tau = p_i^\tau / (1 - p_t^\tau)$。通过简单的对数拆项即可得到严格的代数恒等式：

$$\mathrm{KL}(p_T^\tau \parallel p_S^\tau) = \underbrace{\mathrm{KL}(b_T \parallel b_S)}_{\text{TCKD}} + \left(1 - p_{T,t}^\tau\right)\,\underbrace{\mathrm{KL}(\hat{p}_T^\tau \parallel \hat{p}_S^\tau)}_{\text{NCKD}}$$

这一恒等式将经典 KD 无损拆解为两项：**目标类知识蒸馏（Target Class Knowledge Distillation, TCKD）** 与 **非目标类知识蒸馏（Non-Target Class Knowledge Distillation, NCKD）**。两者承载的因果语义截然不同：TCKD 只关心「教师对当前样本有多确信」，传递的是**样本难度信息**（例如在强数据增广、遮挡或标签噪声下，教师的 $p_{T,t}^\tau$ 会自然下降，提醒学生不要死背该样本）；NCKD 则完全剔除了目标类，专门编码**非目标类之间的相似度结构**（即狭义的暗知识）。

关键问题正藏在 NCKD 前面的耦合系数 $(1 - p_{T,t}^\tau)$ 里。在经典 KD 中，当教师对某个样本学得越好、预测越自信时，$p_{T,t}^\tau \to 1$，导致耦合系数 $(1 - p_{T,t}^\tau) \to 0$。换言之，**教师越擅长的样本，经典 KD 对其 NCKD 施加的梯度权重反而越小**；反倒是教师自己都拿不准甚至预测出错的样本，获得了最大的 NCKD 权重。此外，TCKD 与 NCKD 在原公式里共用同一权重，无法根据数据集难易程度独立调节。

<figure class="kg-figure">
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 265" style="width:100%;height:auto;display:block"> <rect width="720" height="265" fill="#ffffff"/> <text x="360" y="25" text-anchor="middle" font-family="sans-serif" font-size="15" font-weight="bold" fill="#1e293b">DKD：拆分经典 KD，解除 (1 - p_T,t^τ) 对高置信样本暗知识的压制</text> <!-- Left: Classic KD coupled --> <rect x="24" y="46" width="318" height="198" rx="8" fill="#fef2f2" stroke="#fca5a5" stroke-width="1.5"/> <text x="183" y="70" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="bold" fill="#991b1b">经典 KD：强耦合结构</text> <text x="183" y="96" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#334155">KL = TCKD + (1 - p_T,t^τ) · NCKD</text> <rect x="44" y="114" width="278" height="44" rx="6" fill="#ffffff" stroke="#f87171" stroke-width="1.5"/> <text x="183" y="133" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#b91c1c">教师高置信样本 (p_T,t^τ = 0.96)</text> <text x="183" y="151" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#7f1d1d">权重 (1 - p_T,t^τ) = 0.04 → 暗知识被压扁</text> <rect x="44" y="170" width="278" height="58" rx="6" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/> <text x="183" y="191" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#334155">教师不确定样本 (p_T,t^τ = 0.50)</text> <text x="183" y="211" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#64748b">权重 = 0.50 → 含噪样本反而获 12.5× 权重</text> <!-- Arrow --> <line x1="348" y1="145" x2="370" y2="145" stroke="#0f766e" stroke-width="2.5"/> <polygon points="368,139 380,145 368,151" fill="#0f766e"/> <!-- Right: DKD decoupled --> <rect x="384" y="46" width="312" height="198" rx="8" fill="#f0fdfa" stroke="#5eead4" stroke-width="1.5"/> <text x="540" y="70" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="bold" fill="#115e59">DKD：解耦重加权</text> <text x="540" y="96" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#0f766e">L_DKD = α · TCKD + β · NCKD</text> <rect x="404" y="114" width="272" height="50" rx="6" fill="#ffffff" stroke="#14b8a6" stroke-width="1.5"/> <text x="540" y="135" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#0f766e">TCKD（目标 vs 非目标二元分布）</text> <text x="540" y="155" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#334155">传递样本难易度，强增广/难数据下收益高</text> <rect x="404" y="176" width="272" height="54" rx="6" fill="#ffffff" stroke="#0284c7" stroke-width="2"/> <text x="540" y="197" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#0369a1">NCKD（独立超参 β，脱离 1-p_T,t^τ）</text> <text x="540" y="217" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#334155">释放高置信样本上的非目标类相似结构</text> </svg>
</figure>

<span class="kg-figure-caption">图 4：左侧展示了经典 KD 中隐含耦合因子 $(1 - p_{T,t}^\tau)$ 造成的权重倒挂——教师越确信的优质样本，其非目标类暗知识反而被压制；右侧展示了 DKD 用独立超参数 $\alpha, \beta$ 替换耦合项后，样本难度传递（TCKD）与类间关系传递（NCKD）得以各自独立释放。</span>


DKD 直接去掉了 $(1 - p_{T,t}^\tau)$ 的束缚，将蒸馏损失改写为：

$$\mathcal{L}_{\text{DKD}} = \alpha_{\text{DKD}}\,\mathrm{TCKD} + \beta_{\text{DKD}}\,\mathrm{NCKD}$$

这一极其简洁的改动直接回答了「经典 KD 的提升到底来自哪里」：Zhao 等（2022）的消融实验表明，在标准图像分类基准上，单独保留 NCKD 就足以追平甚至超越完整经典 KD，而单独保留 TCKD 在干净小数据集上提升微弱，但在强数据增广（如 AutoAugment）或大规模困难数据集（ImageNet）上则能提供稳定的正增益。纯 logits 路线的 DKD 由此在多组视觉基准上追平甚至反超了复杂的中间层特征蒸馏方法（包括 CRD），且计算量与显存开销与经典 KD 几乎持平、对异构网络天然友好。

DKD 的**成立条件**是任务为多分类（类别数 $K \ge 3$，否则 NCKD 退化为零）且可访问完整教师 logits。其**失效条件**在于：超参数 $\beta_{\text{DKD}}$ 需要针对不同数据集与师生容量配对调优（过大易放大非目标类尾部噪声）；当输出空间变为开放词表且每步以自回归方式连贯生成时，仅调整单步 logits 损失仍无法解决跨时间步的序列分布漂移问题。

---

### 3.6 自回归生成与同策略蒸馏：对抗暴露偏差与模式覆盖

> **四维定位**：离线教师 + 在线学生采样 ｜ 白盒（White-box，需词表级 logits） ｜ 有原始提示数据（Data-available） ｜ 同策略（On-policy；DistiLLM 结合自适应 Off-policy 缓冲）

当蒸馏对象从判别式分类器转向自回归大语言模型（LLM）时，输入不再只映射到一个静态类别，而是生成长度为 $L$ 的词元序列 $y = (y_1, \dots, y_L)$，联合概率分解为 $p(y \mid x) = \prod_{t=1}^{L} p(y_t \mid x, y_{<t})$。早期面向机器翻译的序列级蒸馏 **SeqKD**（Kim & Rush, 2016）先让教师离线解码生成目标序列 $y_T \sim p_T(\cdot \mid x)$，再让学生在其上做标准监督微调（SFT）；常规的词元级监督 KD 则在固定参考序列（教师生成或人工标注）的前缀 $y_{<t}$ 上逐词最小化前向 KL 散度 $\mathrm{KL}(p_T(\cdot \mid x, y_{<t}) \parallel p_S(\cdot \mid x, y_{<t}))$。

在大语言模型指令微调与开放式生成任务中，这种离线前向 KL 范式同时撞上了两堵墙：

第一堵墙是**暴露偏差（exposure bias）**。在异策略（off-policy）训练阶段，学生每一步预测 $y_t$ 时看到的上下文前缀 $y_{<t}$ 永远来自真实答案或强大教师，处于「无错轨」分布上；但在真实推理阶段，学生必须以自己前面生成的词元作为下一步输入。只要学生在第 $k$ 步走出一个略偏离教师分布的词元，后续前缀 $y_{<k+1}$ 便迅速滑出训练覆盖区，由于学生从未学过「在自己犯错之后该如何拉回正轨」，误差会沿序列长度指数级累积。

第二堵墙是**前向 KL 的模式覆盖（mode-covering）缺陷**。语言生成的条件分布往往是高度多峰的（同一问题存在多种合法措辞或解法）。前向 KL 散度 $\mathrm{KL}(p_T \parallel p_S) = \sum_{v} p_T(v)\log\frac{p_T(v)}{p_S(v)}$ 在 $p_T(v) > 0$ 而 $p_S(v) \to 0$ 时惩罚趋于无穷，迫使学生必须把概率质量铺开去覆盖教师的所有峰（mode-covering）。当学生容量远小于教师、无法同时刻画所有峰时，其妥协结果是在多个峰之间的低密度「山谷」铺上大量概率质量——落到文本生成上，就是产出语法看似通顺却偏离事实的幻觉、复读或低质量长尾词元。

<figure class="kg-figure">
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 265" style="width:100%;height:auto;display:block"> <rect width="720" height="265" fill="#ffffff"/> <text x="360" y="25" text-anchor="middle" font-family="sans-serif" font-size="15" font-weight="bold" fill="#1e293b">双峰教师分布下：前向 KL（模式覆盖）与反向 KL（模式聚焦）的形态差异</text> <!-- Left: Forward KL --> <rect x="24" y="44" width="324" height="202" rx="8" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/> <text x="186" y="68" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="bold" fill="#1e40af">前向 KL(p_T ‖ p_S)：模式覆盖</text> <!-- Axis --> <line x1="48" y1="196" x2="324" y2="196" stroke="#64748b" stroke-width="1.5"/> <!-- Bimodal teacher curve --> <path d="M 56 195 C 76 195, 92 94, 118 94 C 144 94, 156 192, 186 192 C 216 192, 228 94, 254 94 C 280 94, 296 195, 316 195" fill="none" stroke="#1e293b" stroke-width="2.5"/> <!-- Broad unimodal student curve (covering valley) --> <path d="M 56 195 C 88 194, 116 126, 186 126 C 256 126, 284 194, 316 195" fill="#dbeafe" fill-opacity="0.55" stroke="#2563eb" stroke-width="2.5" stroke-dasharray="6 3"/> <!-- Valley annotation --> <line x1="186" y1="132" x2="186" y2="188" stroke="#dc2626" stroke-width="2"/> <text x="186" y="114" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#b91c1c">低概率山谷被高估</text> <text x="186" y="218" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#475569">为不漏峰而被迫铺平分布，易产生幻觉词</text> <!-- Legend left --> <line x1="56" y1="236" x2="80" y2="236" stroke="#1e293b" stroke-width="2.5"/> <text x="86" y="240" font-family="sans-serif" font-size="13" fill="#334155">教师 p_T</text> <line x1="170" y1="236" x2="194" y2="236" stroke="#2563eb" stroke-width="2.5" stroke-dasharray="6 3"/> <text x="200" y="240" font-family="sans-serif" font-size="13" fill="#1d4ed8">低容量学生 p_S</text> <!-- Right: Reverse KL --> <rect x="372" y="44" width="324" height="202" rx="8" fill="#f0fdfa" stroke="#5eead4" stroke-width="1.5"/> <text x="534" y="68" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="bold" fill="#0f766e">反向 KL(p_S ‖ p_T)：模式聚焦</text> <!-- Axis --> <line x1="396" y1="196" x2="672" y2="196" stroke="#0f766e" stroke-width="1.5"/> <!-- Bimodal teacher curve --> <path d="M 404 195 C 424 195, 440 94, 466 94 C 492 94, 504 192, 534 192 C 564 192, 576 94, 602 94 C 628 94, 644 195, 664 195" fill="none" stroke="#1e293b" stroke-width="2.5"/> <!-- Sharp unimodal student curve locked on right peak --> <path d="M 548 195 C 568 195, 580 86, 602 86 C 624 86, 636 195, 656 195" fill="#99f6e4" fill-opacity="0.65" stroke="#0d9488" stroke-width="2.5" stroke-dasharray="6 3"/> <text x="466" y="138" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#64748b">放弃次峰</text> <text x="602" y="152" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#115e59">锁定主峰</text> <text x="534" y="218" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#0f766e">避免落入教师零密度区，生成更精确可靠</text> <text x="534" y="238" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#64748b">代价：输出多样性下降</text> </svg>
</figure>

<span class="kg-figure-caption">图 5：对比左右两图中虚线表示的低容量单峰学生分布 $p_S$。左图前向 KL 迫使学生横跨双峰，把大量概率误分给中央低密度的非法山谷；右图反向 KL 严厉惩罚在 $p_T \approx 0$ 处分配概率的行为，促使学生收缩并紧贴教师的一个高概率主峰。</span>


2023–2024 年的三项代表工作从「采样策略」与「散度几何」两个轴同时击破了这两堵墙。Gu 等（2024）的 **MiniLLM** 明确将目标函数改为**反向 KL（reverse KL）** $\mathrm{KL}(p_S \parallel p_T)$，并通过策略梯度（policy gradient）在学生自生成序列上进行优化，配合单步分解、教师混合采样与长度归一化抑制强化学习式方差。由于反向 KL 具备**模式聚焦（mode-seeking）**特性，凡是教师概率极低的区域学生都不敢涉足，从而大幅压低小模型在开放指令生成中的胡言乱语率；其代价是输出多样性略微收缩。

Agarwal 等（2024）提出的 **GKD（Generalized Knowledge Distillation）** 则将这一思路统一为一个简洁、可微且无需复杂策略梯度的**同策略蒸馏框架**。GKD 精准切入暴露偏差的前缀生成环节：在每一步迭代中，不再仅依赖固定数据集中的目标序列，而是以概率 $\lambda$ 让**学生自身**根据提示 $x$ 自回归采样出完整输出序列 $y \sim p_S(\cdot \mid x)$（on-policy），再将 $(x, y)$ 送入冻结教师做一次并行前向计算，获取教师在学生走出的每一个真实前缀 $y_{<t}$ 上的词表级软分布 $p_T^\tau(\cdot \mid x, y_{<t})$，并直接沿逐词散度对学生参数回传梯度（把采样出的轨迹本身当作固定采样点，等价于模仿学习中的 DAgger 机制）：

$$\mathcal{L}_{\text{GKD}} = (1 - \lambda)\,\mathbb{E}_{(x,y)\sim \mathcal{D}}\Big[\mathcal{D}_{\text{seq}}(p_T^\tau \parallel p_S^\tau \mid x, y)\Big] + \lambda\,\mathbb{E}_{x\sim \mathcal{D},\, y\sim p_S(\cdot\mid x)}\Big[\mathcal{D}_{\text{seq}}(p_T^\tau \parallel p_S^\tau \mid x, y)\Big]$$

其中逐词散度 $\mathcal{D}_{\text{seq}}$ 可以灵活替换。为了在前向 KL 的高召回（多样性）与反向 KL 的高精度（低幻觉）之间按任务需求连续调节，GKD 引入了**广义 Jensen–Shannon 散度 $\mathrm{JSD}_\beta$**：

$$\mathrm{JSD}_\beta(p_T^\tau \parallel p_S^\tau) = \beta\,\mathrm{KL}\big(p_T^\tau \parallel m_\beta\big) + (1 - \beta)\,\mathrm{KL}\big(p_S^\tau \parallel m_\beta\big), \qquad m_\beta = \beta\,p_T^\tau + (1 - \beta)\,p_S^\tau$$

这里的插值系数 $\beta \in (0, 1)$ 具有清晰的极限几何意义：当 $\beta \to 0^+$ 时，混合分布 $m_\beta \to p_S^\tau$，第二项为 $O(\beta^2)$ 高阶小量，而 $\frac{1}{\beta}\mathrm{JSD}_\beta(p_T^\tau \parallel p_S^\tau) \to \mathrm{KL}(p_T^\tau \parallel p_S^\tau)$，退化为模式覆盖的前向 KL；当 $\beta \to 1^-$ 时，$m_\beta \to p_T^\tau$，第一项为 $O((1-\beta)^2)$，而 $\frac{1}{1-\beta}\mathrm{JSD}_\beta(p_T^\tau \parallel p_S^\tau) \to \mathrm{KL}(p_S^\tau \parallel p_T^\tau)$，退化为模式聚焦的反向 KL；取中间值（如 $\beta = 0.5$ 或 $0.1$）时，既通过有界混合分布 $m_\beta$ 避免了极端比值带来的梯度爆炸，又在精确度与多样性之间取得平衡。此外，由于学生始终在同策略轨迹上接受反馈，GKD 还能直接与基于人类反馈的强化学习（RLHF）奖励项无缝叠加。

<figure class="kg-figure">
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 265" style="width:100%;height:auto;display:block"> <rect width="720" height="265" fill="#ffffff"/> <text x="360" y="25" text-anchor="middle" font-family="sans-serif" font-size="15" font-weight="bold" fill="#1e293b">GKD 同策略回路：学生自生成轨迹 → 教师逐词打分 → 散度梯度回传</text> <!-- Step 1: Prompt --> <rect x="24" y="96" width="110" height="58" rx="8" fill="#f1f5f9" stroke="#64748b" stroke-width="1.5"/> <text x="79" y="121" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="bold" fill="#1e293b">输入提示 x</text> <text x="79" y="141" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#475569">(无须标准答案)</text> <line x1="134" y1="125" x2="164" y2="125" stroke="#475569" stroke-width="2"/> <polygon points="162,119 174,125 162,131" fill="#475569"/> <!-- Step 2: Student Rollout --> <rect x="174" y="84" width="160" height="82" rx="8" fill="#ccfbf1" stroke="#0f766e" stroke-width="2"/> <text x="254" y="109" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="bold" fill="#134e4a">① 学生自回归生成</text> <text x="254" y="131" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#0f766e">y ~ p_S(· | x)</text> <text x="254" y="152" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#334155">暴露真实推理前缀 y_&lt;t</text> <!-- Arrow to Teacher --> <line x1="334" y1="110" x2="386" y2="86" stroke="#2563eb" stroke-width="2"/> <polygon points="382,81 395,82 387,92" fill="#2563eb"/> <text x="360" y="84" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#1d4ed8">(x, y)</text> <!-- Step 3: Teacher Scoring --> <rect x="396" y="48" width="166" height="72" rx="8" fill="#dbeafe" stroke="#1d4ed8" stroke-width="2"/> <text x="479" y="73" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="bold" fill="#1e3a8a">② 冻结教师并行打分</text> <text x="479" y="95" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#1d4ed8">p_T^τ(· | x, y_&lt;t)</text> <text x="479" y="112" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#475569">针对学生错误即时纠偏</text> <!-- Arrow from Student to Divergence --> <line x1="334" y1="148" x2="430" y2="178" stroke="#0f766e" stroke-width="2"/> <text x="366" y="176" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#0f766e">p_S^τ(· | x, y_&lt;t)</text> <!-- Arrow from Teacher to Divergence --> <line x1="479" y1="120" x2="479" y2="152" stroke="#1d4ed8" stroke-width="2"/> <polygon points="473,150 479,162 485,150" fill="#1d4ed8"/> <!-- Step 4: Divergence Loss --> <rect x="404" y="162" width="290" height="66" rx="8" fill="#fef3c7" stroke="#d97706" stroke-width="2"/> <text x="549" y="187" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="bold" fill="#92400e">③ 逐词散度损失（无须策略梯度）</text> <text x="549" y="210" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#78350f">Reverse KL 或 JSD_β(p_T^τ ‖ p_S^τ)</text> <!-- Feedback Gradient Arrow back to Student --> <path d="M 404 208 L 254 208 L 254 176" fill="none" stroke="#dc2626" stroke-width="2.5" stroke-dasharray="5 3"/> <polygon points="248,178 254,166 260,178" fill="#dc2626"/> <text x="328" y="228" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#b91c1c">梯度更新学生 f_S</text> <text x="360" y="254" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#475569">训练前缀与测试前缀分布一致，从而直接阻断自回归暴露偏差</text> </svg>
</figure>

<span class="kg-figure-caption">图 6：沿顺时针方向观察三条路径：学生先自回归采样完整轨迹（①），冻结教师在学生实际走出的前缀上并行给出词表软分布（②），最终通过反向 KL 或 $\mathrm{JSD}_\beta$ 将纠偏梯度回传给学生（③），使训练态上下文与推理态保持同分布。</span>


同策略蒸馏的**成立条件**是师生共享同一分词器（tokenizer）与词表、教师能够在线返回词表级 logits，且训练集群具备支撑学生在线自回归采样与教师并发前向推理的显存与吞吐。其**失效条件**恰恰落在算力瓶颈与词表约束上：在线逐词采样往往占去总训练时间的七成以上。为此，Ko 等（2024）提出的 **DistiLLM** 引入了斜向 KL 散度（skew KL divergence，在目标分布中混入学生或教师的微小权重以稳定梯度方差）以及自适应异策略回放缓冲（adaptive off-policy replay buffer），根据学生当前收敛状态动态决定是复用历史采样还是重新生成，在保持接近同策略精度的同时将训练速度提升了数倍。然而，一旦教师变为闭源 API，或师生属于不同模型家族、分词器根本不兼容（例如将 671B MoE 模型蒸馏到 Qwen 或 Llama 稠密小模型），白盒词表分布匹配便彻底失去用武之地——这直接将行业推向了文本与数据面上的推理链蒸馏。

---

### 3.7 推理链蒸馏与智能体轨迹蒸馏：从分布匹配到认知过程迁移

> **四维定位**：离线（Offline） ｜ 黑盒（Black-box，仅需文本输出，跨词表/跨架构可用） ｜ 合成或精选提示数据（Data-available / Synthetic） ｜ 异策略（Off-policy）

当教师是前沿闭源推理模型或跨架构超大规模开源推理模型时，研究者不再能够、也无须访问教师的隐藏层或词表 logits，知识传递完全发生在**输出文本面与数据面**：由强教师针对问题 $x$ 生成包含中间推理链（chain-of-thought, CoT）$r$ 与最终答案 $a$ 的完整轨迹 $(r, a)$，筛选正确或高质量轨迹后，对学生模型直接施加标准的自回归交叉熵监督微调（SFT）：

$$\mathcal{L}_{\text{CoT-SFT}} = -\sum_{t=1}^{|r| + |a|} \log p_S\big(y_t \mid x, y_{<t}\big), \qquad y = [r;\, a]$$

在理解这一路线时，必须把两对容易混淆的概念彻底拆开。

第一对区分是**「教师生成数据做 SFT」与「对教师分布做匹配」**。从形式上看，黑盒 CoT-SFT 似乎脱离了经典 KL 蒸馏；但从统计估计角度看，若 $y \sim p_T(\cdot \mid x)$ 是从教师真实序列分布中采出的样本，最小化 $-\mathbb{E}_{y \sim p_T}[\log p_S(y \mid x)]$ 与最小化序列级前向 KL 散度 $\mathrm{KL}(p_T(y \mid x) \parallel p_S(y \mid x))$ 仅差一个与学生无关的教师熵常数。两者的真正差异在于**估计方差与支撑集覆盖度**：白盒 logits 蒸馏在每个词元位置直接给出完整的词表概率向量（零采样方差、保留全部次优候选词的暗知识），但被死死锁在同词表白盒教师之内；黑盒 CoT-SFT 用离散单条轨迹做蒙特卡洛单点近似（丢失了每个位置上未采样词元的软概率信息），却换来了彻底的架构无关与词表无关自由度。

第二对区分是**「蒸馏答案」与「蒸馏推理过程」**。如果只收集教师的最终答案 $(x, a)$ 来微调小模型，小模型必须在极少的固定前向层数内一步跨越从复杂题目到最终结论的高非线性函数映射；受限于参数容量，小模型只能靠死记表面模式拟合训练集，一旦题干数字或约束稍作变动便迅速崩塌。相反，当蒸馏对象变成包含推理过程的三元组 $(x, r, a)$ 时，原本极难的全局函数 $x \mapsto a$ 被拆解为一连串局部简单的条件预测 $y_t \sim p_S(\cdot \mid x, y_{<t})$。生成的中间词元序列 $r$ 在物理上充当了 Transformer 的外部工作记忆与可变计算草稿纸：它把原本靠参数规模硬扛的计算深度，转移到了推理时的序列长度上（test-time compute），并且将问题分解、试探假设、反例检验与自我回溯等解题策略显式写进了监督目标。

<figure class="kg-figure">
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 265" style="width:100%;height:auto;display:block"> <rect width="720" height="265" fill="#ffffff"/> <text x="360" y="25" text-anchor="middle" font-family="sans-serif" font-size="15" font-weight="bold" fill="#1e293b">推理链蒸馏的两条路径：直接蒸馏答案 vs 蒸馏完整推理过程</text> <!-- Path A: Answer-only distillation --> <rect x="24" y="44" width="672" height="84" rx="8" fill="#fef2f2" stroke="#fca5a5" stroke-width="1.5"/> <text x="42" y="68" font-family="sans-serif" font-size="14" font-weight="bold" fill="#991b1b">路径 A：只学答案 (x → a)</text> <rect x="42" y="80" width="110" height="36" rx="6" fill="#ffffff" stroke="#64748b" stroke-width="1.5"/> <text x="97" y="103" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#1e293b">复杂问题 x</text> <line x1="152" y1="98" x2="380" y2="98" stroke="#dc2626" stroke-width="2.5" stroke-dasharray="6 3"/> <polygon points="378,92 390,98 378,104" fill="#dc2626"/> <text x="270" y="90" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#b91c1c">陡峭一步映射（小模型容量不足）</text> <rect x="392" y="80" width="104" height="36" rx="6" fill="#fee2e2" stroke="#dc2626" stroke-width="1.5"/> <text x="444" y="103" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#991b1b">最终答案 a</text> <text x="596" y="94" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#7f1d1d">仅记结论与表面格式</text> <text x="596" y="112" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#7f1d1d">分布外题型易崩塌</text> <!-- Path B: Reasoning process distillation --> <rect x="24" y="142" width="672" height="108" rx="8" fill="#f0fdfa" stroke="#5eead4" stroke-width="1.5"/> <text x="42" y="166" font-family="sans-serif" font-size="14" font-weight="bold" fill="#115e59">路径 B：学推理过程 (x → r_1 → r_2 → 自检/回溯 → a)</text> <rect x="42" y="180" width="84" height="38" rx="6" fill="#ffffff" stroke="#64748b" stroke-width="1.5"/> <text x="84" y="204" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#1e293b">问题 x</text> <line x1="126" y1="199" x2="146" y2="199" stroke="#0f766e" stroke-width="2"/> <polygon points="144,194 154,199 144,204" fill="#0f766e"/> <rect x="154" y="180" width="106" height="38" rx="6" fill="#ccfbf1" stroke="#0d9488" stroke-width="1.5"/> <text x="207" y="204" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#134e4a">r_1 拆解子目标</text> <line x1="260" y1="199" x2="280" y2="199" stroke="#0f766e" stroke-width="2"/> <polygon points="278,194 288,199 278,204" fill="#0f766e"/> <rect x="288" y="180" width="114" height="38" rx="6" fill="#ccfbf1" stroke="#0d9488" stroke-width="1.5"/> <text x="345" y="204" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#134e4a">r_2 中间推导</text> <line x1="402" y1="199" x2="422" y2="199" stroke="#0f766e" stroke-width="2"/> <polygon points="420,194 430,199 420,204" fill="#0f766e"/> <rect x="430" y="180" width="122" height="38" rx="6" fill="#fef3c7" stroke="#d97706" stroke-width="1.5"/> <text x="491" y="204" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#92400e">r_3 验算与回溯</text> <line x1="552" y1="199" x2="572" y2="199" stroke="#0f766e" stroke-width="2"/> <polygon points="570,194 580,199 570,204" fill="#0f766e"/> <rect x="580" y="180" width="98" height="38" rx="6" fill="#99f6e4" stroke="#0f766e" stroke-width="2"/> <text x="629" y="204" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#134e4a">最终答案 a</text> <text x="360" y="240" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#0f766e">将高难度全局映射分解为多步局部简单预测，以推理长度换取小模型有效计算深度</text> </svg>
</figure>

<span class="kg-figure-caption">图 7：对比上下两条信息流。路径 A 强迫小模型在固定层数内完成 $x \to a$ 的陡峭一步拟合；路径 B 通过中间推理步骤（拆解、推导、验算与回溯）把全局计算展开为序列化的外部草稿纸，使紧凑学生也能复现复杂推理行为。</span>


这一路线的演进在 2023–2025 年呈现出三次关键推进：

- **策略选择而非机械模仿**：**Orca 2**（Mitra 等, 2023）指出，不同难度的任务适合不同推理策略（直接作答、逐步思考、先召回再推理等），盲目让小模型对所有提示模仿大模型的固定模板反而效率低下。Orca 2 在合成数据时由教师针对任务匹配最优推理策略，随后在训练输入中抹除对应的系统提示词（Prompt Erasing），迫使 7B/13B 学生学会根据问题本身自主选择合适的解题策略。
- **大规模长思维链蒸馏超越小模型原生 RL**：**DeepSeek-R1**（DeepSeek-AI, 2025）系统对比了两条打造强推理小模型的路线——一是在 32B 基座上直接做大规模强化学习（DeepSeek-R1-Zero-Qwen-32B），二是用旗舰教师 DeepSeek-R1 经拒绝采样生成的约 80 万条长思维链与通用数据直接对 1.5B–70B 开源稠密基座（Qwen 与 Llama 系列）做纯 SFT 蒸馏。实验结果给出了极具说服力的证据：从强推理教师直接蒸馏得到的 32B 模型在竞赛数学、科学与代码基准上全面大幅领先同基座纯 RL 模型，证明对于中等容量模型而言，直接吸收强教师通过大规模强化学习探索出的高级搜索与自检模式，远比小模型独自在稀疏奖励中摸索更高效。
- **极少样本激发的边界条件**：**s1**（Muennighoff 等, 2025）仅筛选了 1,000 条覆盖难度、多样性与质量维度的长推理轨迹（s1K），配合推理期预算强制（budget forcing，例如在思考终止符前追加 "Wait" 延长自检），便把 Qwen2.5-32B-Instruct 推至超越早期推理模型 o1-preview 的水平；**LIMO**（Ye 等, 2025）更是仅用 817 条精选推理轨迹就大幅拉升了同基座在竞赛数学上的表现。两项工作共同提出并验证了认知激发视角：推理链蒸馏之所以能以极少数据起效，核心**成立条件**是学生基座本身已在预训练阶段沉淀了充足的领域知识，蒸馏链扮演的是「认知模板」而非从零灌输百科知识。若把同样几百条长思维链喂给预训练知识薄弱的极小模型（如 1B 以下），便会立刻触及**失效条件**——学生只能学会「模仿思考的语气词和转折格式」，在关键步骤中却频繁编造错误公式与幻觉推导，且会把教师的冗余思考习惯与特定文风一并继承下来。

**新兴方向：智能体轨迹蒸馏（Agent Trajectory Distillation）**。当任务从静态文本推理延伸到需要反复调用外部工具、检索网页或操作代码终端的交互环境时，蒸馏对象进一步扩展为多轮环境交互轨迹 $\tau_{\text{traj}} = (s_0, \text{thought}_0, a_0, o_1, \dots, a_H)$，其中 $o_t$ 是环境返回的新观测。**FireAct**（Chen 等, 2023）率先验证了用强模型（如 GPT-4）生成的多任务、多格式推理-行动轨迹微调开源小模型，能够显著优于少样本提示并降低推理成本；**AgentTuning**（Zeng 等, 2024）构建了跨多环境的 AgentInstruct 轨迹集，证明与通用指令混合微调可在不损害通用对话能力的前提下赋予开源模型泛化智能体能力；**Lumos**（Yin 等, 2024）则将轨迹进一步解耦为高层规划（planning）与底层动作落地（grounding）两个模块分别蒸馏。需要强调的是，该方向目前仍处于**新兴演化阶段**：与纯文本 CoT 不同，环境观测 $o_t$ 属于不可控外部动态，离线收集的成功轨迹极易在真实长程交互中遭遇环境偏移与错误累积，且微调损失必须对环境观测词元做掩码（mask）以免学生去拟合外部返回文本；如何把 GKD 式的同策略在线纠错与智能体轨迹蒸馏结合，仍是尚未完全定型的前沿课题。

---

## 4. 效果：证据与边界

### 4.1 跨领域代表实验证据

表 2 到表 4 按任务类型分组：视觉分类、预训练语言模型压缩、大语言模型与推理链。每行的数字取自原始论文的指定表格，条件列写明它在什么设定下成立；原文只用柱状图呈现的结果，这里只写趋势并给出图号。

#### 表 2：视觉分类蒸馏基准（离线白盒，输出面 vs 中间表示面 vs 解耦 logits）

| 教师 → 学生 | 数据集 / 指标 | 原文报告 | 条件 |
| :--- | :--- | :--- | :--- |
| ResNet32×4 → ResNet8×4 | CIFAR-100｜Top-1 准确率 | 学生基线 72.50% → 经典 KD 73.33%（+0.83%）→ CRD 75.51%（+3.01%）→ DKD 76.32%（+3.82%） | 同架构压缩，教师精度 79.42%；DKD 纯 logits 方案超越对比特征蒸馏 CRD |
| ResNet32×4 → ResNet8×4 | CIFAR-100（强增广）｜Top-1 准确率 | 无 TCKD 73.82% → 加入 TCKD 75.33%（+1.51%） | 师生均采用 AutoAugment 强增广，验证 TCKD 在困难数据上的样本难度传递作用 |
| ResNet32×4 → ShuffleNet-V1 | CIFAR-100（强增广）｜Top-1 准确率 | 无 TCKD 77.13% → 加入 TCKD 77.98%（+0.85%） | 异构架构 + AutoAugment 强增广 |
| ResNet-34 → ResNet-18 | ImageNet｜Top-1 准确率 | 经典 KD 70.66% → DKD 71.70%（相对 KD +1.04%） | 大规模 1000 类标准验证集；同文消融显示单独加入 TCKD 由 70.71% 升至 71.03%（+0.32%） |

*数据来源：Zhao 等（2022, CVPR 2022 / arXiv:2203.08679）表 2（强增广 TCKD 消融）、表 4（ImageNet TCKD 消融）、表 6（CIFAR-100 同架构主结果）与表 8（ImageNet 主结果）。*

#### 表 3：预训练 Transformer / BERT 蒸馏基准（离线白盒，输出面 + 中间表示面）

| 教师 → 学生 | 数据集 / 指标 | 原文报告 | 条件 |
| :--- | :--- | :--- | :--- |
| $\text{BERT}_{\text{BASE}}$（12 层）→ DistilBERT（6 层） | GLUE（dev）｜平均分 | 教师 79.5 → 学生 77.0（保留约 97% 性能） | 仅做预训练阶段通用蒸馏；参数减少 40%，推理提速 60% |
| $\text{BERT}_{\text{BASE}}$（12 层）→ TinyBERT$_4$（4 层） | GLUE（test）｜平均分 | 教师 79.5 → 学生 77.0（保留 >96.8% 性能） | 两阶段通用 + 任务特定蒸馏（含特征/注意力对齐与数据增广）；推理提速约 9.4× |
| $\text{BERT}_{\text{BASE}}$（12 层）→ TinyBERT$_6$（6 层） | GLUE（test）｜平均分 | 教师 79.5 → 学生约 79.4（与教师基本持平） | 6 层结构，两阶段蒸馏 + 数据增广 |
| $\text{BERT}_{\text{BASE}}$（12 层, 109M）→ MiniLM（6 层, 66M） | SQuAD 2.0 / MNLI-m / 8 项平均｜F1 / 准确率 / 平均分 | 教师 76.8 / 84.5 / 81.5 → 学生 76.4 / 84.0 / 80.4（同规模 TinyBERT 为 73.1 / 83.5 / 79.1） | 任务无关蒸馏，仅对齐最后一层自注意力与 Value-Relation，不要求师生层数、隐藏维相同 |

*数据来源：Sanh 等（2019, arXiv:1910.01108）表 1；Jiao 等（2020, Findings of EMNLP 2020 / arXiv:1909.10351）表 1；Wang 等（2020, NeurIPS 2020 / arXiv:2002.10957）表 2。*

#### 表 4：大语言模型同策略蒸馏与推理链蒸馏基准

| 教师 → 学生 | 数据集 / 指标 | 原文报告 | 条件 |
| :--- | :--- | :--- | :--- |
| T5-XL（3B）→ T5-Small / Base / Large | XSum / WMT / GSM8K｜ROUGE-2 / BLEU / 准确率 | 原文在该设定下报告了同策略 GKD 在三种尺度与三类任务上均一致优于 SFT、常规 KD 与 SeqKD；原文以柱状图呈现，幅度见图 1 | 白盒同策略采样 + $\mathrm{JSD}_\beta$ / 反向 KL |
| LLaMA-13B → LLaMA-7B | DollyEval / VicunaEval｜GPT-4 评分 | SFT 73.0 → MiniLLM 76.4（DollyEval）；SFT 61.6 → 64.1（VicunaEval）；同表 KD 为 73.7 / 62.7、SeqKD 为 73.6 / 62.6 | 白盒反向 KL + 策略梯度同策略优化，5 个随机种子平均 |
| DeepSeek-R1 → Qwen-32B（Distill） vs 同基座纯 RL（Zero） | AIME 2024 / MATH-500 / GPQA Diamond / LiveCodeBench｜pass@1 | 相对同基座纯 RL：AIME 2024 47.0% → 72.6%（+25.6%）；MATH-500 91.6% → 94.3%（+2.7%）；GPQA 55.0% → 62.1%（+7.1%）；LiveCodeBench 40.2% → 57.2%（+17.0%） | 黑盒长思维链 SFT（约 80 万条精选数据），跨架构与跨词表迁移 |
| DeepSeek-R1 → Llama-70B（Distill） | AIME 2024 / MATH-500 / GPQA Diamond｜pass@1 | AIME 2024 达 70.0%，MATH-500 达 94.5%，GPQA Diamond 达 65.2% | 同上，黑盒离线长思维链 SFT；同表参考 GPT-4o-0513 在 AIME 2024 为 9.3%、o1-mini 为 63.6% |
| 前沿推理教师 → Qwen2.5-32B-Instruct（s1-32B） | AIME24 / MATH500 / GPQA Diamond｜pass@1 | 相对基座 Qwen2.5-32B-Instruct：AIME24 26.7% → 56.7%（+30.0%）；MATH500 84.0% → 93.0%（+9.0%）；GPQA 49.0% → 59.6%（+10.6%） | 仅 1,000 条精选推理链 s1K 做 SFT，并配合推理期预算强制 |
| 强推理轨迹 → Qwen2.5-32B-Instruct（LIMO） | AIME24 / MATH500｜pass@1 | AIME24 达 57.1%，MATH500 达 94.8% | 仅 817 条高难精选推理轨迹做 SFT（初始版本表 1 结果） |

*数据来源：Agarwal 等（2024, ICLR 2024 / arXiv:2306.13649）图 1；Gu 等（2024, ICLR 2024 / arXiv:2306.08543）表 1；DeepSeek-AI（2025, arXiv:2501.12948）表 5 与表 6；Muennighoff 等（2025, arXiv:2501.19393）表 1；Ye 等（2025, arXiv:2502.03387）表 1。*

### 4.2 蒸馏何时不划算

蒸馏并非免费的午餐，以下四类场景下强行引入蒸馏往往得不偿失：

1. **学生自身容量与监督数据已经充足**：如果任务数据量庞大、标注干净，且目标部署模型本身已具备足够的表达容量，从头标准训练（配合标签平滑与现代数据增广）不仅工程管线更简单，而且省去了训练超大教师模型以及在每个 epoch 重复执行教师前向推理的算力与存储成本。
2. **教师与学生架构差异过大时的特征或词表硬对齐**：跨架构视觉模型（如深度卷积与纯注意力骨干）或跨词表大语言模型之间，强行实施中间层逐维匹配或逐词 logits KL 散度会导致归纳偏置剧烈冲突或根本无法对齐；此时要么退回关系/对比表示或黑盒序列级蒸馏，要么直接放弃蒸馏改用独立微调。
3. **算力受限下的纯同策略在线蒸馏**：GKD 与 MiniLLM 虽然有效消除了暴露偏差，但每步迭代都要由学生串行自回归解码整段序列，再由大教师同步前向打分，显存占用翻倍且吞吐受限于解码延迟。若离线任务对长尾幻觉容忍度较高，或训练预算紧张，离线 SeqKD 或带回放缓冲的 DistiLLM 往往性价比更高。
4. **推理链蒸馏的副作用与能力上限**：黑盒 CoT-SFT 是一柄双刃剑——学生不仅吸收了教师的解题框架，也会把教师的系统性事实错误、思维定式、冗余自我重复（overthinking）乃至独特文风一并继承下来；更根本的是，纯模仿蒸馏的天花板受教师自身能力封顶，若目标是突破前沿能力上限，仍须依赖可验证奖励驱动的强化学习而非无限轮次蒸馏。

### 4.3 工程场景决策速查

面对具体落地需求，可按「原始数据有无 → 教师访问权限（logits 有无）→ 任务形态（判别 / 开放生成 / 复杂推理）」三个门槛快速定线：

- **无原始训练数据，但有白盒教师（含 BN 统计）**：走数据无关蒸馏（DeepInversion 或 DFAD / ZSKT 对抗合成）；若教师为黑盒且无任何领域语料，应先收集少量同域无标注数据或提示词再考虑蒸馏，否则成功率极低。
- **有原始数据、多分类判别任务、白盒 logits 可得**：优先采用 **DKD** 作为默认基线（工程最轻且不挑架构）；若师生容量差巨大且同属相似视觉/编码器家族，再叠加 **RKD**、**CRD** 或 **AT / MiniLM** 中间结构对齐；若连预训练强教师都没有，考虑 **DML** 在线互教或 **BAN** 自蒸馏。
- **有提示数据、同词表白盒大语言模型、需优化开放生成质量与减少幻觉**：优先走 **GKD**（选用 $\mathrm{JSD}_\beta$ 或反向 KL）或 **DistiLLM**（算力受限时用回放缓冲降本），直接压制暴露偏差与模式覆盖。
- **闭源教师或跨架构/跨词表大模型、需要迁移多步数学/代码/逻辑推理能力**：走**黑盒推理链蒸馏**（精选高质量、带验证/回溯过程的长思维链做 SFT）；若学生基座预训练扎实，可优先把投入放在数百至数千条高难度高纯度轨迹筛选上（s1 / LIMO 路线），而非盲目堆砌低质海量合成文本。

### 4.4 优势与潜在劣势小结

知识蒸馏的核心优势在于把「训练期探索」与「推理期执行」解耦：输出软分布降低了硬标签的估计方差并传递类间相似结构，中间表示与关系约束为窄深模型铺平优化路径，同策略散度对齐修正了自回归生成中的暴露偏差，而推理链蒸馏更是以极低的数据与算力代价，将前沿模型耗费巨额强化学习探索出的搜索与自检策略迁移到紧凑稠密模型上，且完全跨越了架构与词表壁垒。与此同时，蒸馏的潜在劣势与边界同样清晰：第一，学生能力的上限原则上受限于教师，且教师的校准偏差、知识盲区、冗余推理和文风会被同步放大传递；第二，当师生容量差距过大或架构异构时，盲目追求更大教师或硬性对齐中间特征反而会引起负迁移；第三，白盒在线蒸馏与数据无关合成都会大幅抬升训练期的显存与时间成本；第四，黑盒推理链蒸馏高度依赖学生基座自身的预训练知识底子，一旦底子薄弱便容易沦为「只学思考腔调、不具备真实纠错能力」的形式模仿。

---

## 来源与阅读范围

正文的机制描述与数字来自 33 篇一手文献，其中 28 篇有 arXiv 编号；编号与标题已逐条对过 arXiv API，没有凭记忆补的条目。检索窗口为 2006 年至 2025 年，按「输出面 → 中间表示面 → 关系面 → 数据面 → 同策略与推理链」的顺序覆盖了视觉分类、预训练语言模型压缩、自回归大模型生成与推理链迁移四类任务。

证据表里的数字只在原文给出标量时引用，条件写在备注列；原文以柱状图或分项多表呈现的，只写趋势并标出图号（GKD 的 T5 结果即属此类）。教师与学生的规模、数据集与指标随行给出，脱离这些条件谈「提点幅度」没有意义。

没有覆盖的部分：语音与多模态蒸馏、图神经网络的结构蒸馏、蒸馏与量化／剪枝的联合压缩，以及 2025 年之后仍在预印本阶段的智能体轨迹蒸馏工作。正文把 agent 轨迹蒸馏标为新兴方向，只作定位，不展开评估。

### 参考文献

1. Agarwal, R., Vieillard, N., Zhou, Y., Stanczyk, P., Ramos, S., Geist, M., & Bachem, O. (2024). On-Policy Distillation of Language Models: Learning from Self-Generated Mistakes. ICLR 2024 / [arXiv:2306.13649](https://arxiv.org/abs/2306.13649).
2. Buciluǎ, C., Caruana, R., & Niculescu-Mizil, A. (2006). Model Compression. KDD 2006.
3. Chen, B., Shu, C., Shareghi, E., Collier, N., Narasimhan, K., & Yao, S. (2023). FireAct: Toward Language Agent Fine-tuning. [arXiv:2310.05915](https://arxiv.org/abs/2310.05915).
4. Chen, H., Wang, Y., Xu, C., Yang, Z., Liu, C., Shi, B., Xu, C., Xu, C., & Tian, Q. (2019). Data-Free Learning of Student Networks. ICCV 2019 / [arXiv:1904.01186](https://arxiv.org/abs/1904.01186).
5. Cho, J. H., & Hariharan, B. (2019). On the Efficacy of Knowledge Distillation. ICCV 2019.
6. DeepSeek-AI (2025). DeepSeek-R1: Incentivizing Reasoning Capability in LLMs via Reinforcement Learning. [arXiv:2501.12948](https://arxiv.org/abs/2501.12948).
7. Fang, G., Song, J., Shen, C., Wang, X., Chen, D., & Song, M. (2019). Data-Free Adversarial Distillation. [arXiv:1912.11006](https://arxiv.org/abs/1912.11006).
8. Furlanello, T., Lipton, Z. C., Tschannen, M., Itti, L., & Anandkumar, A. (2018). Born Again Neural Networks. ICML 2018 / [arXiv:1805.04770](https://arxiv.org/abs/1805.04770).
9. Gu, Y., Dong, L., Wei, F., & Huang, M. (2024). MiniLLM: Knowledge Distillation of Large Language Models. ICLR 2024 / [arXiv:2306.08543](https://arxiv.org/abs/2306.08543).
10. Hinton, G., Vinyals, O., & Dean, J. (2015). Distilling the Knowledge in a Neural Network. [arXiv:1503.02531](https://arxiv.org/abs/1503.02531).
11. Jiao, X., Yin, Y., Shang, L., Jiang, X., Chen, X., Li, L., Wang, F., & Liu, Q. (2020). TinyBERT: Distilling BERT for Natural Language Understanding. Findings of EMNLP 2020 / [arXiv:1909.10351](https://arxiv.org/abs/1909.10351).
12. Kim, Y., & Rush, A. M. (2016). Sequence-Level Knowledge Distillation. EMNLP 2016 / [arXiv:1606.07947](https://arxiv.org/abs/1606.07947).
13. Ko, J., Kim, S., Chen, T., & Yun, S.-Y. (2024). DistiLLM: Towards Streamlined Distillation for Large Language Models. ICML 2024 / [arXiv:2402.03898](https://arxiv.org/abs/2402.03898).
14. Menon, A. K., Rawat, A. S., Reddi, S. J., Kim, S., & Kumar, S. (2021). A Statistical Perspective on Distillation. ICML 2021.
15. Micaelli, P., & Storkey, A. J. (2019). Zero-shot Knowledge Transfer via Adversarial Belief Matching. NeurIPS 2019 / [arXiv:1905.09768](https://arxiv.org/abs/1905.09768).
16. Mirzadeh, S. I., Farajtabar, M., Li, A., Levine, N., Matsukawa, A., & Ghasemzadeh, H. (2020). Improved Knowledge Distillation via Teacher Assistant. AAAI 2020 / [arXiv:1902.03393](https://arxiv.org/abs/1902.03393).
17. Mitra, A., Del Corro, L., Mahajan, S., Codas, A., Simoes, C., Agarwal, S., Chen, X., Razdaibiedina, A., Jones, E., Aggarwal, K., Palangi, H., Zheng, G., Rosset, C., Khanpour, H., & Awadallah, A. (2023). Orca 2: Teaching Small Language Models How to Reason. [arXiv:2311.11045](https://arxiv.org/abs/2311.11045).
18. Muennighoff, N., Yang, Z., Shi, W., Li, X. L., Fei-Fei, L., Hajishirzi, H., Zettlemoyer, L., Liang, P., Candès, E., & Hashimoto, T. (2025). s1: Simple test-time scaling. [arXiv:2501.19393](https://arxiv.org/abs/2501.19393).
19. Park, W., Kim, D., Lu, Y., & Cho, M. (2019). Relational Knowledge Distillation. CVPR 2019 / [arXiv:1904.05068](https://arxiv.org/abs/1904.05068).
20. Romero, A., Ballas, N., Kahou, S. E., Chassang, A., Gatta, C., & Bengio, Y. (2015). FitNets: Hints for Thin Deep Nets. ICLR 2015 / [arXiv:1412.6550](https://arxiv.org/abs/1412.6550).
21. Sanh, V., Debut, L., Chaumond, J., & Wolf, T. (2019). DistilBERT, a distilled version of BERT: smaller, faster, cheaper and lighter. [arXiv:1910.01108](https://arxiv.org/abs/1910.01108).
22. Sun, S., Cheng, Y., Gan, Z., & Liu, J. (2019). Patient Knowledge Distillation for BERT Model Compression. EMNLP-IJCNLP 2019 / [arXiv:1908.09355](https://arxiv.org/abs/1908.09355).
23. Tian, Y., Krishnan, D., & Isola, P. (2020). Contrastive Representation Distillation. ICLR 2020 / [arXiv:1910.10699](https://arxiv.org/abs/1910.10699).
24. Wang, W., Wei, F., Dong, L., Bao, H., Yang, N., & Zhou, M. (2020). MiniLM: Deep Self-Attention Distillation for Task-Agnostic Compression of Pre-Trained Transformers. NeurIPS 2020 / [arXiv:2002.10957](https://arxiv.org/abs/2002.10957).
25. Ye, Y., Huang, Z., Xiao, Y., Chern, E., Xia, S., & Liu, P. (2025). LIMO: Less is More for Reasoning. [arXiv:2502.03387](https://arxiv.org/abs/2502.03387).
26. Yim, J., Joo, D., Bae, J., & Kim, J. (2017). A Gift from Knowledge Distillation: Fast Optimization, Network Minimization and Transfer Learning. CVPR 2017.
27. Yin, D., Brahman, F., Ravichander, A., Chandu, K., Chang, K.-W., Choi, Y., & Lin, B. Y. (2024). Agent Lumos: Unified and Modular Training for Open-Source Language Agents. ACL 2024 / [arXiv:2311.05657](https://arxiv.org/abs/2311.05657).
28. Yin, H., Molchanov, P., Alvarez, J. M., Li, Z., Mallya, A., Hoiem, D., Jha, N. K., & Kautz, J. (2020). Dreaming to Distill: Data-Free Knowledge Transfer via DeepInversion. CVPR 2020 / [arXiv:1912.08795](https://arxiv.org/abs/1912.08795).
29. Yuan, L., Tay, F. E. H., Li, G., Wang, T., & Feng, J. (2020). Revisiting Knowledge Distillation via Label Smoothing Regularization. CVPR 2020.
30. Zagoruyko, S., & Komodakis, N. (2017). Paying More Attention to Attention: Improving the Performance of Convolutional Neural Networks via Attention Transfer. ICLR 2017 / [arXiv:1612.03928](https://arxiv.org/abs/1612.03928).
31. Zeng, A., Liu, M., Lu, R., Wang, B., Liu, X., Dong, Y., & Tang, J. (2024). AgentTuning: Enabling Generalized Agent Abilities for LLMs. Findings of ACL 2024 / [arXiv:2310.12823](https://arxiv.org/abs/2310.12823).
32. Zhang, Y., Xiang, T., Hospedales, T. M., & Lu, H. (2018). Deep Mutual Learning. CVPR 2018 / [arXiv:1706.00384](https://arxiv.org/abs/1706.00384).
33. Zhao, B., Cui, Q., Song, R., Qiu, Y., & Liang, J. (2022). Decoupled Knowledge Distillation. CVPR 2022 / [arXiv:2203.08679](https://arxiv.org/abs/2203.08679).
