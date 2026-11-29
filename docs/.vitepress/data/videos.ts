export interface ScienceVideo {
  bvid: string
  title: string
  description: string
  tags: string[]
  cover: string
  publishedAt: string
  duration: string
  source: 'Bilibili'
}

export const bilibiliSpaceUrl = 'https://space.bilibili.com/1210982145/upload/video'

// Keep newest uploads first; covers live in docs/public/videos.
export const scienceVideos: ScienceVideo[] = [
  {
    bvid: 'BV18K1KzaEN1',
    title: '大语言模型分词-BPE编码动画演示',
    description: '用动画演示 BPE 分词，展示如何反复合并出现频率最高的相邻符号对，逐步构建词表。',
    tags: ['分词', 'BPE'],
    cover: '/videos/BV18K1KzaEN1.webp',
    publishedAt: '2026-11-28',
    duration: '00:51',
    source: 'Bilibili'
  },
  {
    bvid: 'BV1VTaZ6iE6Q',
    title: 'RLHF中的广义优势估计(GAE)',
    description: '用可视化介绍 RLHF 中的广义优势估计（GAE），从 TD 残差到优势估计，梳理反向递推的过程。',
    tags: ['强化学习', 'RLHF', 'GAE'],
    cover: '/videos/BV1VTaZ6iE6Q.webp',
    publishedAt: '2026-09-30',
    duration: '03:34',
    source: 'Bilibili'
  },
  {
    bvid: 'BV1Meap6cEfd',
    title: '尺度变换下的梯度下降',
    description: '通过可视化演绎，观察尺度变换下不同梯度方法的表现。',
    tags: ['梯度下降'],
    cover: '/videos/BV1Meap6cEfd.webp',
    publishedAt: '2026-09-30',
    duration: '03:18',
    source: 'Bilibili'
  }
]
