---
title: "循环深度语言模型（LoopLM）的残差架空与不动点坍缩：Huginn/Ouro 机制与停滞反转实测"
description: "深度解析循环深度/权重共享语言模型（Recurrent-Depth / LoopLM）如何以潜空间迭代替代显式 CoT：系统梳理从 Universal Transformers、DEQ、Coconut 到 Huginn-0125、Ouro、STARS 与 Towards Looped Models Done Right (Part I/II) 的路线之争，并基于真实 Huginn-0125 零训练审计揭示停滞反转（0.966）、~200× KL 坍缩与 ~50% 残差架空，同时诚实记录 REW-OST 在冻结读出单 epoch 下的证伪边界。"
date: "2026-12-27"
authorship: "human"
tags: ["每日调研", "LoopLM", "循环深度", "潜空间推理", "不动点坍缩", "Huginn", "Ouro", "LLM"]
pageClass: native-html-page
contentFormat: html
---

<!--@include: ./2026-12-27-looped-lm-fixed-point-collapse.html-->
