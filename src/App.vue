<script setup lang="ts">
import PictureCard from './components/PictureCard.vue';
import HistoryPanel from './components/HistoryPanel.vue';
import { ref } from 'vue';
import { generateAudio } from './lib/audio';
import { saveRecord as saveRecordToStorage, deleteRecord, findRecord } from './lib/storage';
import { createWorker } from 'tesseract.js';

const imagePreview = ref('');
const userPrompt = `
  分析图片内容，找出最能描述图片的一个英文单词，尽量选择更简单的A1~A2的词汇。

  返回JSON 数据：
  {
    "image_discription": "图片描述",
    "representative_word": "图片代表的英文单词",
    "example_sentence": "结合英文单词和图片描述，给出一个简单的例句",
    "explaination": "结合图片解释英文单词，段落以Look at ...开头，将段落分句，每一句单独一行，解释的最后给一个日常生活有关的问句",
    "explanation_replys": ["根据explaination给出的回复1", "根据explaination给出的回复2"],
  }
`
const word = ref('');
const audio = ref('');
const sentence = ref('');
const detailExpand = ref(false);
const explainations = ref<string[]>([]);
const expReply = ref<string[]>([]);
const ocrCandidates = ref<any[]>([]);
const saved = ref(false);
const savedRecordId = ref('');
const showHistory = ref(false);

// 加载状态
const loading = ref(false);
const loadingText = ref('');
const hasResult = ref(false);

let tesseractWorker: any = null;

const ensureWorker = async () => {
  if (tesseractWorker) return;
  loadingText.value = '正在初始化 OCR 引擎...';
  tesseractWorker = createWorker({ logger: () => {} });
  await tesseractWorker.load();
  await tesseractWorker.loadLanguage('eng');
  await tesseractWorker.loadLanguage('chi_sim');
  await tesseractWorker.initialize('eng+chi_sim');
}

const update = async (imageData: string) => {
  imagePreview.value = imageData;
  loading.value = true;
  hasResult.value = false;
  detailExpand.value = false;
  ocrCandidates.value = [];
  word.value = '';
  sentence.value = '';
  audio.value = '';
  explainations.value = [];
  expReply.value = [];
  saved.value = false;
  savedRecordId.value = '';

  // 1) 本地 Tesseract OCR
  try {
    await ensureWorker();
    loadingText.value = '正在识别文字...';
    const img = new Image();
    img.src = imageData;
    await img.decode();
    const imgW = img.naturalWidth || img.width || 1;
    const imgH = img.naturalHeight || img.height || 1;

    const { data: ocrData } = await tesseractWorker.recognize(imageData);
    const candidates = (ocrData.words || []).map((w: any) => {
      const b = w.bbox || {};
      const x0 = b.x0 ?? b.x ?? 0;
      const y0 = b.y0 ?? b.y ?? 0;
      const x1 = b.x1 ?? b.x2 ?? (b.x0 != null && b.w != null ? b.x0 + b.w : null) ?? (b.x != null && b.width != null ? b.x + b.width : null) ?? 0;
      const y1 = b.y1 ?? b.y2 ?? (b.y0 != null && b.h != null ? b.y0 + b.h : null) ?? (b.y != null && b.height != null ? b.y + b.height : null) ?? 0;
      const width = Math.max(0, x1 - x0);
      const height = Math.max(0, y1 - y0);
      return {
        text: w.text || w.word || '',
        bbox: { x: x0 / imgW, y: y0 / imgH, width: width / imgW, height: height / imgH },
        confidence: (w.confidence ?? 0) / 100
      }
    }).filter((c: any) => c.text && (c.width > 0 || c.height > 0));
    ocrCandidates.value = candidates;
  } catch (e: any) {
    console.warn('本地 OCR 失败', e);
    ocrCandidates.value = [];
  }

  // 2) MiMo 语义理解 + TTS
  const endpoint = import.meta.env.VITE_MIMO_API_ENDPOINT + '/chat/completions';
  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${import.meta.env.VITE_MIMO_API_KEY}`
  }
  loadingText.value = '正在分析图片...';
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: 'mimo-v2-omni',
        messages: [{
          role: 'user',
          content: [{ type: 'image_url', image_url: { url: imageData } }, { type: 'text', text: userPrompt }]
        }],
        stream: false
      })
    });

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      console.error('API 返回错误', response.status, text);
      word.value = '';
      loadingText.value = `请求失败 (${response.status})`;
      setTimeout(() => { loading.value = false; }, 2000);
      return;
    }

    const data: any = await response.json().catch(() => null);
    if (!data?.choices?.length) {
      loadingText.value = '未收到有效回复';
      setTimeout(() => { loading.value = false; }, 2000);
      return;
    }

    let replyData: any = null;
    try {
      let raw = data.choices[0].message.content.trim();
      if (raw.startsWith('```')) {
        raw = raw.replace(/^```[\w]*\n?/, '').replace(/\n?```$/, '');
      }
      replyData = JSON.parse(raw);
    } catch (e) {
      console.error('解析回复失败', e);
      loadingText.value = '回复解析失败';
      setTimeout(() => { loading.value = false; }, 2000);
      return;
    }

    word.value = replyData.representative_word || '';
    sentence.value = replyData.example_sentence || '';
    explainations.value = (replyData.explaination || '').split('\n').filter((item: string) => item !== '');
    expReply.value = replyData.explanation_replys || [];
    hasResult.value = true;

    // TTS 生成例句语音
    loadingText.value = '正在生成语音...';
    const audioUrl = await generateAudio(replyData.example_sentence || '');
    audio.value = audioUrl;
  } catch (err: any) {
    console.error('请求异常', err);
    loadingText.value = '请求异常';
    setTimeout(() => { loading.value = false; }, 2000);
    return;
  }

  loading.value = false;
}

const onSelectCandidate = async (c: any) => {
  if (!c?.text) return;
  word.value = c.text;
  loadingText.value = '正在生成语音...';
  loading.value = true;
  try {
    const audioUrl = await generateAudio(c.text);
    audio.value = audioUrl;
  } catch (e) {
    console.warn('生成语音失败', e);
  }
  loading.value = false;
}

const onReplyClick = async (text: string) => {
  loadingText.value = '正在生成语音...';
  loading.value = true;
  try {
    const url = await generateAudio(text);
    new Audio(url).play();
  } catch (e) {
    console.warn('生成语音失败', e);
  }
  loading.value = false;
}

const playWord = () => {
  if (!audio.value) return;
  new Audio(audio.value).play();
}

const onSaveRecord = async () => {
  if (!word.value) return;
  try {
    if (saved.value && savedRecordId.value) {
      // 取消保存
      deleteRecord(savedRecordId.value);
      saved.value = false;
      savedRecordId.value = '';
    } else {
      // 保存
      const record = await saveRecordToStorage({
        word: word.value,
        sentence: sentence.value,
        explanations: explainations.value,
        expReply: expReply.value,
        imageData: imagePreview.value,
      });
      saved.value = true;
      savedRecordId.value = record.id;
    }
  } catch (e) {
    console.error('保存失败', e);
  }
}

const onRecordsChanged = () => {
  if (savedRecordId.value && !findRecord(savedRecordId.value)) {
    saved.value = false;
    savedRecordId.value = '';
  }
}
</script>

<template>
  <div class="container">
    <!-- 历史记录入口 -->
    <button class="history-btn" @click="showHistory = true">
      <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
        <path d="M13 3a9 9 0 00-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42A8.954 8.954 0 0013 21a9 9 0 000-18zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z"/>
      </svg>
    </button>

    <!-- 顶部拍照区 -->
    <PictureCard
      :candidates="ocrCandidates"
      @update-image="update"
      @selectCandidate="onSelectCandidate"
    />

    <!-- 加载遮罩 -->
    <div class="loading-overlay" v-if="loading">
      <div class="spinner"></div>
      <div class="loading-text">{{ loadingText }}</div>
    </div>

    <!-- 结果区域 -->
    <div class="result" v-if="hasResult && !loading">
      <!-- 单词展示 -->
      <div class="word-section" v-if="word">
        <div class="word-main">
          <span class="word-text">{{ word }}</span>
          <button class="play-btn" @click="playWord" :disabled="!audio">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
              <path d="M8 5v14l11-7z"/>
            </svg>
          </button>
          <button class="save-btn" :class="{ 'is-saved': saved }" @click="onSaveRecord">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
              <path v-if="!saved" d="M17 3H7c-1.1 0-2 .9-2 2v16l7-3 7 3V5c0-1.1-.9-2-2-2z"/>
              <path v-else d="M17 3H7c-1.1 0-2 .9-2 2v16l7-3 7 3V5c0-1.1-.9-2-2-2zm-1.59 6.59l-4.88 4.88-2.12-2.12 1.41-1.41.71.71 3.47-3.47 1.41 1.41z"/>
            </svg>
          </button>
        </div>
        <div class="sentence" v-if="sentence">{{ sentence }}</div>
      </div>
    </div>

    <!-- 底部展开面板 -->
    <div class="details" v-if="hasResult">
      <button class="details-tab" @click="detailExpand = !detailExpand">
        <span>{{ detailExpand ? '收起' : '查看详解' }}</span>
        <svg :class="{ rotated: detailExpand }" viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
          <path d="M7 10l5 5 5-5z"/>
        </svg>
      </button>
      <transition name="slide">
        <div class="expand-panel" v-if="detailExpand">
          <img class="preview-img" :src="imagePreview" v-if="imagePreview" />
          <div class="explanations">
            <p class="exp-line" v-for="(item, i) in explainations" :key="i">{{ item }}</p>
          </div>
          <div class="replies" v-if="expReply.length">
            <p class="replies-label">你可以这样回答：</p>
            <div class="reply-card" v-for="(item, i) in expReply" :key="i" @click="onReplyClick(item)">
              <span>{{ item }}</span>
              <svg class="reply-play" viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
                <path d="M8 5v14l11-7z"/>
              </svg>
            </div>
          </div>
        </div>
      </transition>
    </div>

    <!-- 历史记录面板 -->
    <HistoryPanel :show="showHistory" @close="showHistory = false" @records-changed="onRecordsChanged" />
  </div>
</template>

<style scoped>
.container {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin: 0;
  padding: 0;
  width: 100vw;
  min-height: 100vh;
  font-size: .85rem;
  background: linear-gradient(180deg, rgb(235, 189, 161) 0%, rgb(71, 49, 32) 100%);
}

/* 加载遮罩 */
.loading-overlay {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-top: 24px;
  gap: 12px;
}
.spinner {
  width: 36px;
  height: 36px;
  border: 3px solid rgba(255,255,255,0.3);
  border-top-color: #fff;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }
.loading-text {
  color: rgba(255,255,255,0.85);
  font-size: 14px;
}

/* 结果区域 */
.result {
  width: 90%;
  max-width: 340px;
  margin-top: 16px;
}

/* 单词展示 */
.word-section {
  text-align: center;
  padding: 16px 0;
}
.word-main {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
}
.word-text {
  font-size: 32px;
  font-weight: 700;
  color: #fff;
  letter-spacing: 1px;
}
.play-btn {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  border: none;
  background: rgba(255,255,255,0.2);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background 0.2s;
  padding: 0;
  margin: 0;
}
.play-btn:hover { background: rgba(255,255,255,0.35); }
.play-btn:disabled { opacity: 0.4; cursor: default; }
.save-btn {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  border: none;
  background: rgba(255,255,255,0.2);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background 0.2s;
  padding: 0;
  margin: 0;
}
.save-btn:hover { background: rgba(255,255,255,0.35); }
.save-btn.is-saved { background: rgba(255,255,255,0.35); color: #a5d6a7; }
.sentence {
  margin-top: 10px;
  color: rgba(255,255,255,0.75);
  font-size: 14px;
  font-style: italic;
  line-height: 1.5;
}

/* 历史记录入口按钮 */
.history-btn {
  position: fixed;
  top: 16px;
  right: 16px;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  border: none;
  background: rgba(0,0,0,0.3);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  z-index: 100;
  transition: background 0.2s;
  padding: 0;
}
.history-btn:hover { background: rgba(0,0,0,0.5); }

/* 底部面板 */
.details {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.details-tab {
  background: rgba(0,0,0,0.85);
  color: #fff;
  border: none;
  border-radius: 12px 12px 0 0;
  padding: 10px 24px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 4px;
  transition: background 0.2s;
  margin: 0;
}
.details-tab:hover { background: rgba(0,0,0,0.95); }
.details-tab svg {
  transition: transform 0.3s;
}
.details-tab svg.rotated {
  transform: rotate(180deg);
}

/* 展开面板动画 */
.slide-enter-active, .slide-leave-active {
  transition: transform 0.3s ease;
}
.slide-enter-from, .slide-leave-to {
  transform: translateY(100%);
}

.expand-panel {
  width: 100%;
  max-width: 420px;
  max-height: 75vh;
  background: #fff;
  border-radius: 16px 16px 0 0;
  overflow-y: auto;
  padding: 20px 16px 32px;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.preview-img {
  width: 55%;
  border-radius: 10px;
  margin-bottom: 16px;
  box-shadow: 0 2px 12px rgba(0,0,0,0.1);
}
.explanations {
  width: 100%;
}
.exp-line {
  color: #333;
  font-size: 14px;
  line-height: 1.7;
  margin: 0 0 8px;
}
.replies {
  width: 100%;
  margin-top: 16px;
}
.replies-label {
  color: #888;
  font-size: 12px;
  margin: 0 0 8px;
}
.reply-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  margin-bottom: 8px;
  background: #f7f5f3;
  border-radius: 10px;
  cursor: pointer;
  transition: background 0.2s;
}
.reply-card:hover { background: #efe9e4; }
.reply-card span {
  font-size: 14px;
  color: #444;
}
.reply-play {
  flex-shrink: 0;
  color: #8b7355;
}
</style>
