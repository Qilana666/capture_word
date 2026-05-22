<script setup lang="ts">
import { ref, reactive, onMounted, toRefs } from 'vue';
import defaultCameraImg from '../assets/camera.png';

const imgPreview = ref(defaultCameraImg);
const showCamera = ref(false);
const videoRef = ref<HTMLVideoElement | null>(null);
const streamRef = ref<MediaStream | null>(null);

const props = defineProps({
    candidates: {
        type: Array,
        default: () => []
    }
})

const emit = defineEmits(['updateImage', 'selectCandidate']);

const state = reactive({
    selectedIndex: -1,
    naturalWidth: 0,
    naturalHeight: 0,
    displayWidth: 0,
    displayHeight: 0,
})

const updateImageData = async (e: Event): Promise<any> => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => {
            const data = reader.result as string;
            imgPreview.value = data;
            emit('updateImage', data);
            resolve(data);
        }
        reader.onerror = reject;
    })
}

const onImageLoad = (e: Event) => {
    const img = e.target as HTMLImageElement;
    state.naturalWidth = img.naturalWidth || img.width;
    state.naturalHeight = img.naturalHeight || img.height;
    state.displayWidth = img.clientWidth;
    state.displayHeight = img.clientHeight;
}

const toDisplayRect = (bbox: any) => {
    let x = bbox.x, y = bbox.y, w = bbox.width, h = bbox.height;
    if (x <= 1 && y <= 1 && w <= 1 && h <= 1) {
        x = x * state.displayWidth;
        y = y * state.displayHeight;
        w = w * state.displayWidth;
        h = h * state.displayHeight;
    } else if (state.naturalWidth && state.naturalHeight) {
        const sx = state.displayWidth / state.naturalWidth;
        const sy = state.displayHeight / state.naturalHeight;
        x = x * sx; y = y * sy; w = w * sx; h = h * sy;
    }
    return { x, y, w, h };
}

const selectCandidate = (index: number) => {
    state.selectedIndex = index;
    emit('selectCandidate', props.candidates[index]);
}

const onPointSelect = (e: MouseEvent) => {
    const img = (e.currentTarget as HTMLElement).querySelector('img');
    if (!img) return;
    const rect = img.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    let found = -1, bestConf = -1;
    props.candidates.forEach((c: any, i: number) => {
        const r = toDisplayRect(c.bbox);
        if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
            if ((c.confidence ?? 0) > bestConf) {
                bestConf = c.confidence ?? 0;
                found = i;
            }
        }
    });
    if (found >= 0) selectCandidate(found);
}

const startCamera = async () => {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        streamRef.value = stream;
        showCamera.value = true;
        await new Promise((r) => setTimeout(r, 50));
        if (videoRef.value) {
            videoRef.value.srcObject = stream;
            await videoRef.value.play();
        }
    } catch (e) {
        console.error('无法打开摄像头', e);
        showCamera.value = false;
    }
}

const stopCamera = () => {
    showCamera.value = false;
    if (streamRef.value) {
        streamRef.value.getTracks().forEach(t => t.stop());
        streamRef.value = null;
    }
    if (videoRef.value) {
        videoRef.value.pause();
        videoRef.value.srcObject = null;
    }
}

const capturePhoto = () => {
    if (!videoRef.value) return;
    const video = videoRef.value;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    const data = canvas.toDataURL('image/jpeg', 0.92);
    imgPreview.value = data;
    emit('updateImage', data);
    stopCamera();
}
</script>

<template>
    <div class="card">
        <input type="file" id="selectImage" accept="image/*" @change="updateImageData" />
        <label for="selectImage" class="img-label">
            <div class="img-wrap" @click.stop="onPointSelect($event)">
                <img :src="imgPreview" alt="camera" class="img" @load="onImageLoad" />
                <div class="overlay-hint" v-if="candidates.length === 0 && imgPreview === defaultCameraImg">
                    <span>点击上传图片</span>
                </div>
                <template v-for="(c, i) in candidates" :key="i">
                    <div
                        class="overlay"
                        :class="{ selected: i === state.selectedIndex }"
                        :style="(() => { const r = toDisplayRect(c.bbox); return { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' } })()"
                        @click.stop="selectCandidate(i)"
                    >
                        <span class="conf-badge">{{ Math.round((c.confidence ?? 0) * 100) }}%</span>
                    </div>
                </template>
            </div>
        </label>
        <button class="cam-btn" @click="startCamera">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
                <path d="M12 15.2a3.2 3.2 0 100-6.4 3.2 3.2 0 000 6.4z"/>
                <path d="M9 2L7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z"/>
            </svg>
            <span>拍照</span>
        </button>

        <!-- 摄像头弹层 -->
        <transition name="fade">
            <div class="camera-modal" v-if="showCamera">
                <div class="camera-content">
                    <video ref="videoRef" autoplay playsinline muted></video>
                    <div class="camera-actions">
                        <button class="capture-btn" @click="capturePhoto">
                            <div class="capture-ring"></div>
                        </button>
                        <button class="close-btn" @click="stopCamera">取消</button>
                    </div>
                </div>
            </div>
        </transition>
    </div>
</template>

<style scoped>
#selectImage { display: none; }

.card {
    border-radius: 16px;
    padding: 20px;
    margin-top: 32px;
    background: rgba(105, 78, 62, 0.85);
    backdrop-filter: blur(8px);
    box-shadow: 0 4px 20px rgba(0,0,0,0.15);
    display: flex;
    flex-direction: column;
    align-items: center;
}

.img-label {
    cursor: pointer;
}

.img-wrap {
    position: relative;
    width: 200px;
    height: 200px;
    border-radius: 12px;
    overflow: hidden;
    background: rgba(0,0,0,0.15);
}
.img-wrap .img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
}

/* 上传提示 */
.overlay-hint {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    color: rgba(255,255,255,0.5);
    font-size: 14px;
    pointer-events: none;
}

/* OCR 候选覆盖层 */
.overlay {
    position: absolute;
    border: 2px solid rgba(255,255,255,0.5);
    border-radius: 4px;
    cursor: pointer;
    transition: border-color 0.2s, box-shadow 0.2s;
}
.overlay:hover {
    border-color: rgba(255,255,255,0.85);
}
.overlay.selected {
    border-color: #00e676;
    box-shadow: 0 0 10px rgba(0,230,118,0.5);
}
.conf-badge {
    position: absolute;
    right: 0;
    top: -20px;
    background: rgba(0,0,0,0.65);
    color: #fff;
    font-size: 11px;
    padding: 1px 5px;
    border-radius: 4px;
}

/* 拍照按钮 */
.cam-btn {
    margin-top: 12px;
    background: rgba(255,255,255,0.15);
    color: #fff;
    border: 1px solid rgba(255,255,255,0.2);
    padding: 8px 18px;
    border-radius: 20px;
    cursor: pointer;
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    transition: background 0.2s;
}
.cam-btn:hover { background: rgba(255,255,255,0.25); }

/* 摄像头弹层 */
.camera-modal {
    position: fixed;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(0,0,0,0.7);
    z-index: 9999;
}
.camera-content {
    background: #111;
    padding: 12px;
    border-radius: 16px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
}
.camera-content video {
    width: 320px;
    height: 240px;
    background: black;
    border-radius: 10px;
}
.camera-actions {
    display: flex;
    align-items: center;
    gap: 24px;
}
.capture-btn {
    width: 56px;
    height: 56px;
    border-radius: 50%;
    border: 3px solid #fff;
    background: transparent;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: transform 0.15s;
}
.capture-btn:active { transform: scale(0.9); }
.capture-ring {
    width: 42px;
    height: 42px;
    border-radius: 50%;
    background: #fff;
}
.close-btn {
    background: rgba(255,255,255,0.15);
    color: #fff;
    border: none;
    padding: 8px 20px;
    border-radius: 8px;
    cursor: pointer;
    font-size: 14px;
}

/* 弹层淡入动画 */
.fade-enter-active, .fade-leave-active { transition: opacity 0.25s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
</style>
