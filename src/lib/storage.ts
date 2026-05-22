const STORAGE_KEY = 'word_records';
const MAX_RECORDS = 100;
const THUMB_SIZE = 100;

export interface WordRecord {
  id: string;
  word: string;
  sentence: string;
  explanations: string[];
  expReply: string[];
  imageThumbnail: string;
  createdAt: number;
}

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function createThumbnail(base64: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = THUMB_SIZE;
      canvas.height = THUMB_SIZE;
      const ctx = canvas.getContext('2d')!;
      // 居中裁剪为正方形
      const minSide = Math.min(img.naturalWidth, img.naturalHeight);
      const sx = (img.naturalWidth - minSide) / 2;
      const sy = (img.naturalHeight - minSide) / 2;
      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, THUMB_SIZE, THUMB_SIZE);
      resolve(canvas.toDataURL('image/jpeg', 0.5));
    };
    img.onerror = () => resolve('');
    img.src = base64;
  });
}

function readAll(): WordRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeAll(records: WordRecord[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

export async function saveRecord(data: {
  word: string;
  sentence: string;
  explanations: string[];
  expReply: string[];
  imageData: string;
}): Promise<WordRecord> {
  const thumbnail = await createThumbnail(data.imageData);
  const record: WordRecord = {
    id: generateId(),
    word: data.word,
    sentence: data.sentence,
    explanations: data.explanations,
    expReply: data.expReply,
    imageThumbnail: thumbnail,
    createdAt: Date.now(),
  };
  const records = readAll();
  records.unshift(record);
  // 超出上限时删除最早的
  if (records.length > MAX_RECORDS) {
    records.splice(MAX_RECORDS);
  }
  writeAll(records);
  return record;
}

export function getRecords(): WordRecord[] {
  return readAll();
}

export function findRecord(id: string): WordRecord | undefined {
  return readAll().find((r) => r.id === id);
}

export function deleteRecord(id: string) {
  const records = readAll().filter((r) => r.id !== id);
  writeAll(records);
}

export function clearRecords() {
  localStorage.removeItem(STORAGE_KEY);
}

export function isRecordSaved(id: string): boolean {
  return readAll().some((r) => r.id === id);
}
