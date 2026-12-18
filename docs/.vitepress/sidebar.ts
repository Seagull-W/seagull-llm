// 侧边栏结构（共享模块）：config.mts 与 ChapterTag.vue 共用，保证标签与分组一致
// 多模块多侧边栏：按路径前缀区分
import { researchSidebar } from './research-sidebar'

// 手工专题和流水线文章统一登记在 docs/research/catalog.json。

// ===== Nathan Lambert RL BOOK 学习笔记侧边栏（/rl-book/）=====
export const rlBookSidebar = [
  {
    text: '学习笔记',
    collapsed: false,
    items: [
      { text: '对话模板与监督微调', link: '/rl-book/cha4对话模板与监督微调' },
      { text: '奖励建模', link: '/rl-book/cha5奖励建模' },
      { text: '奖励模型训练实验与分析', link: '/rl-book/奖励模型训练实验' },
      { text: '强化学习', link: '/rl-book/cha6强化学习' },
      { text: '强化学习训练实验与分析', link: '/rl-book/cha6-experiment' }
    ]
  }
]

// ===== 西湖大学强化学习笔记侧边栏（/westlake-rl/）=====
export const westlakeRlSidebar = [
  {
    text: '学习笔记',
    collapsed: false,
    items: [
      { text: '第 1–2 讲 强化学习基本概念与贝尔曼方程', link: '/westlake-rl/强化学习基本概念与贝尔曼方程/' },
      { text: '第 3 讲 最优状态价值与贝尔曼最优方程', link: '/westlake-rl/最优状态价值与贝尔曼最优方程/' },
      { text: '第 4 讲 值迭代与策略迭代', link: '/westlake-rl/值迭代与策略迭代/' },
      { text: '第 5 讲 蒙特卡洛方法', link: '/westlake-rl/蒙特卡洛方法/' },
      { text: '第 6 讲 随机近似', link: '/westlake-rl/随机近似/课程讲义' },
      { text: '第 7 讲 时序差分方法', link: '/westlake-rl/时序差分方法/' },
      { text: '第 8 讲 价值函数方法', link: '/westlake-rl/价值函数方法/' },
      { text: '第 9 讲 策略梯度方法', link: '/westlake-rl/策略梯度方法/' }
    ]
  }
]

// ===== 论文与项目随谈侧边栏（/papers/）=====
export const papersSidebar = [
  {
    "text": "论文精读",
    "collapsed": false,
    "items": [
      {
        "text": "大语言模型智能体强化学习全景：综述（中文 PDF）",
        "link": "/papers/agentic-rl-survey/"
      },
      {
        "text": "DeepSeek-R1 技术报告阅读笔记",
        "link": "/papers/deepseek-r1/"
      },
      {
        "text": "GiGPO：面向长程智能体的分层信用分配",
        "link": "/papers/gigpo/"
      },
      {
        "text": "Graph-GPO：基于状态转移图的信用分配",
        "link": "/papers/graph-gpo/"
      },
      {
        "text": "MAI-Gym：GUI 智能体的一体化评测与在线 RL 平台",
        "link": "/papers/mai-gym/"
      },
      {
        "text": "Count Counts：用访问频率引导推理探索",
        "link": "/papers/count-counts/"
      },
      {
        "text": "Echo Chamber：强化学习会放大哪些预训练行为？",
        "link": "/papers/echo-chamber/"
      },
      {
        "text": "RIPO：黎曼等距策略优化（中文译本）",
        "link": "/papers/ripo/"
      },
      {
        "text": "Score Centering：得分函数中心化使离策略强化学习更稳定（中文译本）",
        "link": "/papers/score-centering/"
      },
      {
        "text": "拓展开放语言模型后训练的前沿（中文译本）",
        "link": "/papers/lambert-cornell-2026/"
      },
      {
        "text": "大语言模型中期训练综述（中文译本）",
        "link": "/papers/llm-mid-training-survey/"
      },
      {
        "text": "大语言模型后训练综述（中文译本）",
        "link": "/papers/llm-post-training-survey/"
      },
      {
        "text": "大模型全阶段训练综合框架综述（中文译本）",
        "link": "/papers/llm-all-stages-training-framework/"
      },
      {
        "text": "Mem-α：通过强化学习学习记忆构建（中文译本）",
        "link": "/papers/mem-alpha/"
      },
      {
        "text": "Memory-R1：通过强化学习增强大模型智能体的记忆管理与利用（中文译本）",
        "link": "/papers/memory-r1/"
      },
      {
        "text": "MemAgent：基于多轮对话强化学习的记忆智能体重塑长上下文大模型（中文译本）",
        "link": "/papers/memagent/"
      },
      {
        "text": "MEM1：协同记忆与推理以构建高效长程智能体（中文译本）",
        "link": "/papers/mem1/"
      },
      {
        "text": "MemoryAgentBench：通过增量多轮交互评估大模型智能体记忆（中文译本）",
        "link": "/papers/memory-agent-bench/"
      },
      {
        "text": "LongMemEval：面向长期交互记忆的对话助手基准评测（中文译本）",
        "link": "/papers/longmemeval/"
      },
      {
        "text": "MemRL：通过情景记忆上的运行时强化学习实现自演化智能体（中文译本）",
        "link": "/papers/memrl/"
      },
      {
        "text": "AgeMem：面向大语言模型智能体的统一长短期记忆管理学习（中文译本）",
        "link": "/papers/agemem/"
      },
      {
        "text": "Memory-R2：面向长程记忆增强大模型智能体的公平信用分配（中文译本）",
        "link": "/papers/memory-r2/"
      }
    ]
  },
  {
    "text": "项目导读与全链路对照",
    "collapsed": false,
    "items": [
      {
        "text": "公开后训练项目阅读导引",
        "link": "/papers/post-training-guide"
      },
      {
        "text": "项目目录与全链路覆盖",
        "link": "/papers/projects/coverage"
      }
    ]
  },
  {
    "text": "MiMo-V2.6 · 公开运行与复现",
    "collapsed": true,
    "items": [
      {
        "text": "小米 MiMo-V2.6：从公开训练到上线修复",
        "link": "/papers/projects/mimo-v2-6/"
      },
      {
        "text": "MiMo 训练损失、稳定性与 benchmark",
        "link": "/papers/projects/mimo-v2-6/loss-and-metrics"
      },
      {
        "text": "小米 9B 开源复现：配置核对表",
        "link": "/papers/projects/mimo-v2-6/9b-config"
      },
      {
        "text": "小米公开看板：指标字典与数据阅读指南",
        "link": "/papers/projects/mimo-v2-6/dashboard-guide"
      }
    ]
  },
  {
    "text": "Miles GLM-5.2",
    "collapsed": true,
    "items": [
      {
        "text": "Miles GLM-5.2：终端 Agent 的大型异步 RL 参考运行",
        "link": "/papers/projects/miles-glm-5-2/"
      }
    ]
  },
  {
    "text": "INTELLECT-3",
    "collapsed": true,
    "items": [
      {
        "text": "INTELLECT-3：SFT、异步 RL 与多节点工程",
        "link": "/papers/projects/intellect-3/"
      }
    ]
  },
  {
    "text": "DeepSWE-Preview",
    "collapsed": true,
    "items": [
      {
        "text": "DeepSWE-Preview：软件工程 Agent 的数据、RL 与评测闭环",
        "link": "/papers/projects/deepswe-preview/"
      }
    ]
  },
  {
    "text": "CodeMidas",
    "collapsed": true,
    "items": [
      {
        "text": "CodeMidas：从源码构建环境到 MiMo-V2.5 RL 实验",
        "link": "/papers/projects/codemidas/"
      }
    ]
  },
  {
    "text": "跨项目工程专题与故障",
    "collapsed": true,
    "items": [
      {
        "text": "从数据到上线：后训练的工程闭环",
        "link": "/papers/engineering/workflow"
      },
      {
        "text": "数据、环境与可验证任务",
        "link": "/papers/engineering/data-and-environments"
      },
      {
        "text": "奖励、优势与策略更新",
        "link": "/papers/engineering/rewards-and-algorithms"
      },
      {
        "text": "异步采样与训练推理一致性",
        "link": "/papers/engineering/async-and-consistency"
      },
      {
        "text": "分布式调度、显存与端到端性能",
        "link": "/papers/engineering/distributed-performance"
      },
      {
        "text": "启动、观测与恢复：把训练做成可追溯的运行",
        "link": "/papers/engineering/operations-and-recovery"
      },
      {
        "text": "Benchmark、checkpoint 选择与上线反馈",
        "link": "/papers/engineering/evaluation-and-feedback"
      },
      {
        "text": "实际故障与反馈手册",
        "link": "/papers/engineering/failure-handbook"
      }
    ]
  },
  {
    "text": "证据、指标与阅读边界",
    "collapsed": true,
    "items": [
      {
        "text": "各项目 benchmark、loss 与运行指标证据索引",
        "link": "/papers/evidence/project-metrics"
      },
      {
        "text": "后训练项目来源与版本定位",
        "link": "/papers/evidence/sources"
      },
      {
        "text": "项目证据边界与待核验项",
        "link": "/papers/evidence/gaps"
      }
    ]
  }
]

// ===== Rust 学习笔记侧边栏（/rust-notes/）=====
export const rustNotesSidebar = [
  {
    text: 'Rust 学习笔记',
    collapsed: false,
    items: [
      { text: '笔记目录', link: '/rust-notes/' },
      { text: '多线程并发编程', link: '/rust-notes/多线程并发编程' }
    ]
  }
]

// ===== linux学习笔记侧边栏（/linux-notes/）=====
export const linuxNotesSidebar = [
  {
    text: 'linux学习笔记',
    collapsed: false,
    items: [
      { text: '笔记目录', link: '/linux-notes/' },
      { text: 'Linux 隔离机制：Namespace、cgroups 与 seccomp', link: '/linux-notes/linux-isolation' }
    ]
  }
]

// ===== CUDA C++ 学习笔记侧边栏（/cuda-notes/）=====
export const cudaNotesSidebar = [
  {
    text: '编程指南',
    collapsed: false,
    items: [
      { text: '笔记目录', link: '/cuda-notes/' },
      { text: '1.2 · CUDA 编程模型', link: '/cuda-notes/programming-model' },
      { text: '1.3 · CUDA 平台', link: '/cuda-notes/cuda-platform' },
      { text: '2.1 · CUDA C++ 简介', link: '/cuda-notes/cuda-cpp' },
      { text: '2.2 · CUDA SIMT 内核编写', link: '/cuda-notes/simt-kernels' },
      { text: '2.3 · 异步执行（摘记）', link: '/cuda-notes/async-execution' }
    ]
  }
]

// ===== vLLM 学习笔记侧边栏（/vllm-notes/）=====
export const vllmNotesSidebar = [
  {
    text: '架构总览',
    collapsed: false,
    items: [
      { text: '笔记目录', link: '/vllm-notes/' },
      { text: 'vLLM 源码架构分析', link: '/vllm-notes/architecture' }
    ]
  },
  {
    text: '源码阅读',
    collapsed: false,
    items: [
      { text: '离线推理：LLM 类与调用链', link: '/vllm-notes/offline-inference' },
      { text: 'V1 Engine：文件职责、依赖与 Tensor IPC', link: '/vllm-notes/engine' },
      { text: 'EngineCore：核心循环与初始化', link: '/vllm-notes/core' },
      { text: 'Executor：执行器与 Worker 调用', link: '/vllm-notes/executor' },
      { text: 'KV Cache 配置：逐代码解析', link: '/vllm-notes/kv-cache-config' }
    ]
  }
]

// VitePress 多侧边栏：按路径前缀匹配
export const sidebar = {
  '/datawhale-agentic-rl/': [
    {
      text: 'DataWhale Agentic RL', collapsed: false,
      items: [
        { text: '学习项目介绍', link: '/datawhale-agentic-rl/' },
        { text: 'Task 01 · Loss Function', link: '/datawhale-agentic-rl/task-01' },
        { text: 'Task 02 · 同步 GRPO 训练实验', link: '/datawhale-agentic-rl/task-02' },
        { text: 'Task 03 · Vision GRPO 几何问答实验', link: '/datawhale-agentic-rl/task-03' },
        { text: 'Task 04 · DeepMath 在线策略蒸馏实验', link: '/datawhale-agentic-rl/task-04' },
        { text: 'task05 general opd 实战与 SFT 对照', link: '/datawhale-agentic-rl/task-05' },
        { text: 'Task 06 · Search-R1 多轮搜索强化学习', link: '/datawhale-agentic-rl/task-06' }
      ]
    }
  ],
  '/cs336/': [
    {
      text: '课程讲义', collapsed: false,
      items: [
        { text: '第 1 讲 · 分词与下一词预测', link: '/cs336/lecture-01' },
        { text: '第 2 讲 · 张量、显存与计算量', link: '/cs336/lecture-02' },
        { text: '第 3 讲 · Transformer 架构与超参数', link: '/cs336/lecture-03' },
        { text: '第 4 讲 · 注意力变体与混合专家', link: '/cs336/lecture-04' },
        { text: '第 5 讲 · GPU 执行与显存访问', link: '/cs336/lecture-05' },
        { text: '第 6 讲 · GPU 计时、剖析与 Triton', link: '/cs336/lecture-06' }
      ]
    },
    {
      text: '作业与实现', collapsed: false,
      items: [
        { text: 'A1 · 字节级 BPE 的训练与编码', link: '/cs336/a1-bpe' },
        { text: 'A1 · 从 RoPE 到 Transformer 块', link: '/cs336/a1-transformer' },
        { text: 'A2 · GPU 计时与预热实验', link: '/cs336/a2-benchmark' }
      ]
    },
    {
      text: '课程资料', collapsed: false,
      items: [{ text: 'CS336 课程地图', link: '/cs336/course-map' }]
    }
  ],
  '/research/': researchSidebar,
  '/papers/': papersSidebar,
  '/rl-book/': rlBookSidebar,
  '/westlake-rl/': westlakeRlSidebar,
  '/rust-notes/': rustNotesSidebar,
  '/linux-notes/': linuxNotesSidebar,
  '/cuda-notes/': cudaNotesSidebar,
  '/vllm-notes/': vllmNotesSidebar
}
