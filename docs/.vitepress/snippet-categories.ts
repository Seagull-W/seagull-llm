export interface SnippetItem {
  title: string
  link: string
  description: string
  label?: string
}

export interface SnippetResource {
  label: string
  href: string
  note?: string
  external?: boolean
}

export interface SnippetCategory {
  id: string
  title: string
  shortTitle: string
  description: string
  legacyIndex: string
  items: SnippetItem[]
  resourcesNote?: string
  resources?: SnippetResource[]
}

export const snippetCategories: SnippetCategory[] = [
  {
    id: 'rust-notes',
    title: 'Rust 笔记',
    shortTitle: 'Rust',
    description: '从线程创建、消息传递和共享状态出发，用代码、行为对照与示意图理解 Rust 的并发编程。',
    legacyIndex: '/rust-notes/',
    items: [
      {
        title: '多线程并发编程',
        link: '/rust-notes/多线程并发编程',
        description: '通过线程创建、消息传递与共享状态，理解 Rust 的并发编程。'
      }
    ]
  },
  {
    id: 'linux-notes',
    title: 'Linux 笔记',
    shortTitle: 'Linux',
    description: '记录 Linux 系统概念与实践，从进程、内核与隔离机制开始。',
    legacyIndex: '/linux-notes/',
    items: [
      {
        label: '第 1 篇',
        title: 'Linux 隔离机制：Namespace、cgroups 与 seccomp',
        link: '/linux-notes/linux-isolation',
        description: '从进程、内核与系统调用出发，理解容器和沙箱的资源视图、资源限制与系统调用过滤。'
      }
    ]
  },
  {
    id: 'cuda-notes',
    title: 'CUDA C++ 学习笔记',
    shortTitle: 'CUDA C++',
    description: 'CUDA 编程模型、平台与 SIMT 内核，沿用原始学习笔记。',
    legacyIndex: '/cuda-notes/',
    items: [
      {
        title: '1.2 · CUDA 编程模型',
        link: '/cuda-notes/programming-model',
        description: '异构系统、GPU 硬件模型、线程块与网格、Warp、SIMT 以及 GPU 内存。'
      },
      {
        title: '1.3 · CUDA 平台',
        link: '/cuda-notes/cuda-platform',
        description: '计算能力、驱动与工具包、运行时 API、PTX、Cubin 和 Fatbin。'
      },
      {
        title: '2.1 · CUDA C++ 简介',
        link: '/cuda-notes/cuda-cpp',
        description: 'NVCC、内核启动、线程索引、内存管理、CPU/GPU 同步、错误检查与线程块集群。'
      },
      {
        title: '2.2 · CUDA SIMT 内核编写',
        link: '/cuda-notes/simt-kernels',
        description: 'SIMT、线程层次、GPU 内存空间、合并访存与共享内存矩阵转置。'
      },
      {
        title: '2.3 · 异步执行（摘记）',
        link: '/cuda-notes/async-execution',
        description: '异步接口、主机与设备的并发执行，以及 CUDA 流的原始图解摘记。'
      }
    ],
    resources: [
      {
        label: 'CUDA Programming Guide（原文件 PDF，约 12 MB）',
        href: '/cuda-notes/resources/cuda-programming-guide.pdf'
      },
      {
        label: 'CUDA 编程指南中文参考',
        href: 'https://bearneck.github.io/cuda-programming-guide-zh/',
        external: true
      },
      {
        label: '面向机器学习系统的现代 GPU 编程',
        href: 'https://mlc.ai/modern-gpu-programming-for-mlsys/zh/',
        external: true
      }
    ]
  },
  {
    id: 'vllm-notes',
    title: 'vLLM 学习笔记',
    shortTitle: 'vLLM',
    description: '从源码架构到离线推理、EngineCore、Executor 与 KV Cache，沿用原始阅读笔记。',
    legacyIndex: '/vllm-notes/',
    items: [
      {
        title: 'vLLM 源码架构分析',
        link: '/vllm-notes/architecture',
        description: '保留原稿的项目总览、引擎分层、执行器、底层算子、分布式通信与编译优化架构。'
      },
      {
        title: '离线推理：LLM 类与调用链',
        link: '/vllm-notes/offline-inference',
        description: '从 LLM 类的入口、继承关系和方法出发，阅读离线推理的引擎与 renderer 调用链。'
      },
      {
        title: 'V1 Engine：文件职责、依赖与 Tensor IPC',
        link: '/vllm-notes/engine',
        description: 'V1 Engine 的文件职责、依赖关系图、分层说明，以及跨进程张量传输的发送与接收。'
      },
      {
        title: 'EngineCore：核心循环与初始化',
        link: '/vllm-notes/core',
        description: 'EngineCore、EngineCoreProc、DPEngineCoreProc 的架构，以及执行器、KV Cache 和调度器的初始化。'
      },
      {
        title: 'Executor：执行器与 Worker 调用',
        link: '/vllm-notes/executor',
        description: 'Executor 类型选择、初始化、UniProcExecutor、异步输出、collective_rpc 与外部启动执行器。'
      },
      {
        title: 'KV Cache 配置：逐代码解析',
        link: '/vllm-notes/kv-cache-config',
        description: 'get_kv_cache_configs 的规格合并、缓存分组、配置生成与可用容量计算原始笔记。'
      }
    ],
    resourcesNote: '架构总览原稿标注更新时间为 2026-07-06。各篇沿用原始源码阅读记录，文件位置与 API 应结合对应版本阅读。',
    resources: [
      {
        label: '配套源码仓库快照（ba22152096b2）',
        href: 'https://github.com/Seagull-W/vllm/tree/ba22152096b2484faa3579624a253d54804d876d',
        note: '：导入时本地 checkout，原稿可能对应更早版本。',
        external: true
      }
    ]
  }
]

export function snippetCategoryFor(url: string): SnippetCategory | undefined {
  const path = decodeURIComponent(url.split(/[?#]/)[0])
    .replace(/\.(?:html|md)$/, '').replace(/\/index$/, '').replace(/\/$/, '')
  return snippetCategories.find(cat => path === '/' + cat.id || path.startsWith('/' + cat.id + '/'))
}
