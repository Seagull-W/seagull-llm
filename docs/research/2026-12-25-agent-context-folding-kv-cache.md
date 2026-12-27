---
title: "长程智能体的上下文折叠与 KV-Cache 保持：从摘要重写、Context-Folding 到非破坏性 Span 掩码"
description: "当编码与搜索智能体进入 50–100 步长轨迹时，历史冗余引发 Context Rot，而直接重写摘要又会击穿字节级 Prefix KV-Cache、令 TTFT 与账单飙升。本文系统梳理从 OpenHands Condenser、MEM1、FoldGRPO、FoldAct 到可逆分块渲染 ReFold 与 SGLang 掩码协议 PORTAL 的算法—系统双线演进，并界定评测基准、混合架构与延迟归因等开放边界。"
date: "2026-12-25"
authorship: "human"
tags: ["每日调研", "智能体", "上下文管理", "KV-Cache", "Context-Folding", "Agentic RL", "SGLang", "LLM"]
pageClass: native-html-page
contentFormat: html
---

<!--@include: ./2026-12-25-agent-context-folding-kv-cache.html-->
