<script setup lang="ts">
import { ref, onMounted, watch } from 'vue';
import { getRecords, deleteRecord, clearRecords, type WordRecord } from '../lib/storage';
import { generateAudio } from '../lib/audio';

const props = defineProps<{ show: boolean }>();
const emit = defineEmits(['close', 'records-changed']);

const records = ref<WordRecord[]>([]);
const expandedId = ref('');
const playingId = ref('');

const refresh = () => {
  records.value = getRecords();
};

onMounted(refresh);

watch(() => props.show, (val) => {
  if (val) refresh();
});

const onToggleExpand = (id: string) => {
  expandedId.value = expandedId.value === id ? '' : id;
};

const onDelete = (id: string) => {
  deleteRecord(id);
  if (expandedId.value === id) expandedId.value = '';
  refresh();
  emit('records-changed');
};

const onClearAll = () => {
  if (!confirm('确定要清空所有记录吗？')) return;
  clearRecords();
  expandedId.value = '';
  refresh();
  emit('records-changed');
};

const onPlay = async (text: string, id: string) => {
  if (playingId.value === id) return;
  playingId.value = id;
  try {
    const url = await generateAudio(text);
    const audio = new Audio(url);
    audio.onended = () => { playingId.value = ''; };
    audio.onerror = () => { playingId.value = ''; };
    audio.play();
  } catch {
    playingId.value = '';
  }
};

const formatTime = (ts: number) => {
  const d = new Date(ts);
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const onClose = () => {
  playingId.value = '';
  emit('close');
};
</script>

<template>
  <transition name="slide-panel">
    <div class="panel-overlay" v-if="show" @click.self="onClose">
      <div class="panel">
        <!-- 顶部 -->
        <div class="panel-header">
          <button class="back-btn" @click="onClose">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
              <path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/>
            </svg>
          </button>
          <span class="title">学习记录</span>
          <button class="clear-btn" @click="onClearAll" v-if="records.length">清空</button>
        </div>

        <!-- 空状态 -->
        <div class="empty" v-if="!records.length">
          <svg viewBox="0 0 24 24" width="48" height="48" fill="currentColor" opacity="0.3">
            <path d="M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6zm4 18H6V4h7v5h5v11z"/>
          </svg>
          <p>还没有保存的记录</p>
        </div>

        <!-- 记录列表 -->
        <div class="record-list" v-else>
          <div
            class="record-card"
            v-for="r in records"
            :key="r.id"
            :class="{ expanded: expandedId === r.id }"
          >
            <div class="card-top" @click="onToggleExpand(r.id)">
              <img v-if="r.imageThumbnail" class="thumb" :src="r.imageThumbnail" />
              <div class="card-info">
                <span class="card-word">{{ r.word }}</span>
                <span class="card-time">{{ formatTime(r.createdAt) }}</span>
              </div>
              <svg class="expand-icon" :class="{ rotated: expandedId === r.id }" viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
                <path d="M7 10l5 5 5-5z"/>
              </svg>
            </div>

            <transition name="expand">
              <div class="card-detail" v-if="expandedId === r.id">
                <div class="detail-sentence" v-if="r.sentence">
                  <span>{{ r.sentence }}</span>
                  <button class="mini-play" @click.stop="onPlay(r.sentence, r.id)" :disabled="playingId === r.id">
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor">
                      <path d="M8 5v14l11-7z"/>
                    </svg>
                  </button>
                </div>
                <div class="detail-exps" v-if="r.explanations.length">
                  <p v-for="(line, i) in r.explanations" :key="i" class="exp-line">{{ line }}</p>
                </div>
                <div class="detail-actions">
                  <button class="del-btn" @click.stop="onDelete(r.id)">删除</button>
                </div>
              </div>
            </transition>
          </div>
        </div>
      </div>
    </div>
  </transition>
</template>

<style scoped>
.panel-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0,0,0,0.6);
  z-index: 9000;
  display: flex;
  justify-content: flex-end;
}

.panel {
  width: 100%;
  max-width: 420px;
  background: #faf8f5;
  display: flex;
  flex-direction: column;
  height: 100vh;
  overflow: hidden;
}

.panel-header {
  display: flex;
  align-items: center;
  padding: 12px 16px;
  background: rgba(105, 78, 62, 0.95);
  color: #fff;
  flex-shrink: 0;
}
.back-btn {
  background: none;
  border: none;
  color: #fff;
  cursor: pointer;
  padding: 4px;
  display: flex;
}
.title {
  flex: 1;
  text-align: center;
  font-size: 16px;
  font-weight: 600;
}
.clear-btn {
  background: rgba(255,255,255,0.15);
  border: none;
  color: #fff;
  padding: 4px 12px;
  border-radius: 12px;
  font-size: 12px;
  cursor: pointer;
}
.clear-btn:hover { background: rgba(255,255,255,0.25); }

.empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: #aaa;
  gap: 12px;
}
.empty p { font-size: 14px; margin: 0; }

.record-list {
  flex: 1;
  overflow-y: auto;
  padding: 12px 16px;
}

.record-card {
  background: #fff;
  border-radius: 12px;
  margin-bottom: 10px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
  overflow: hidden;
}

.card-top {
  display: flex;
  align-items: center;
  padding: 12px;
  cursor: pointer;
  transition: background 0.2s;
}
.card-top:hover { background: #faf5f0; }

.thumb {
  width: 40px;
  height: 40px;
  border-radius: 8px;
  object-fit: cover;
  flex-shrink: 0;
}
.card-info {
  flex: 1;
  margin-left: 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.card-word {
  font-size: 16px;
  font-weight: 600;
  color: #333;
}
.card-time {
  font-size: 11px;
  color: #aaa;
}
.expand-icon {
  color: #bbb;
  transition: transform 0.25s;
  flex-shrink: 0;
}
.expand-icon.rotated { transform: rotate(180deg); }

.card-detail {
  padding: 0 12px 12px;
  border-top: 1px solid #f0ebe5;
}

.detail-sentence {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
  font-size: 13px;
  color: #666;
  font-style: italic;
}
.mini-play {
  flex-shrink: 0;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  border: none;
  background: rgba(105,78,62,0.12);
  color: #694e3e;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  padding: 0;
}
.mini-play:disabled { opacity: 0.4; }

.detail-exps {
  margin-top: 10px;
}
.exp-line {
  font-size: 13px;
  color: #444;
  line-height: 1.7;
  margin: 0 0 4px;
}

.detail-actions {
  margin-top: 12px;
  display: flex;
  justify-content: flex-end;
}
.del-btn {
  background: none;
  border: none;
  color: #e57373;
  font-size: 12px;
  cursor: pointer;
  padding: 4px 8px;
}
.del-btn:hover { color: #f44336; }

/* 面板滑入动画 */
.slide-panel-enter-active, .slide-panel-leave-active {
  transition: opacity 0.25s, transform 0.3s ease;
}
.slide-panel-enter-from, .slide-panel-leave-to {
  opacity: 0;
}
.slide-panel-enter-from .panel,
.slide-panel-leave-to .panel {
  transform: translateX(100%);
}

/* 卡片展开动画 */
.expand-enter-active, .expand-leave-active {
  transition: max-height 0.25s ease, opacity 0.2s;
  max-height: 400px;
  overflow: hidden;
}
.expand-enter-from, .expand-leave-to {
  max-height: 0;
  opacity: 0;
}
</style>
