# CameraWord - 拍照识词

拍照或上传图片，自动识别英文单词，提供释义、例句和语音朗读，帮助日常英语学习。

## 功能

- **拍照 / 上传图片** — 支持相机拍照和相册选图
- **OCR 文字识别** — 基于 Tesseract.js 本地识别图片中的文字
- **AI 语义分析** — 调用 MiMo 多模态模型，给出单词、例句和讲解
- **语音朗读** — TTS 生成例句和单词发音
- **学习记录** — 保存识别过的单词，支持查看、删除和清空

## 快速开始

```bash
# 安装依赖
npm install

# 配置环境变量
cp .env.example .env
# 编辑 .env 填入 MiMo API Key

# 启动开发服务器
npm run dev

# 构建
npm run build
```

## 环境变量

复制 `.env.example` 为 `.env`，填入以下配置：

| 变量 | 说明 | 默认值 |
|------|------|--------|
| `VITE_MIMO_API_ENDPOINT` | MiMo API 地址 | - |
| `VITE_MIMO_API_KEY` | MiMo API 密钥 | - |
| `VITE_MIMO_TTS_MODEL` | TTS 模型 | `mimo-v2.5-tts` |
| `VITE_MIMO_TTS_VOICE` | 语音角色 | `Chloe` |
| `VITE_MIMO_TTS_FORMAT` | 音频格式 | `wav` |

API 密钥获取：https://platform.xiaomimimo.com

## 技术栈

- Vue 3 + TypeScript
- Vite
- Tesseract.js（本地 OCR）
- MiMo API（图像理解 + TTS）
