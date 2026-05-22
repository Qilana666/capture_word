/**
 * 将 Base64 编码的音频数据转换为可用于播放的 Blob URL
 */
function createBlobURL(base64AudioData: string, mimeType = 'audio/wav'): string {
  const byteCharacters = atob(base64AudioData);
  const byteArrays = new Uint8Array(byteCharacters.length);
  for (let i = 0; i < byteCharacters.length; i++) {
    byteArrays[i] = byteCharacters.charCodeAt(i);
  }
  const blob = new Blob([byteArrays], { type: mimeType });
  return URL.createObjectURL(blob);
}

/**
 * 使用 MiMo TTS 生成语音
 * 接口文档：https://platform.xiaomimimo.com/docs/usage-guide/speech-synthesis-v2.5
 */
export const generateAudio = async (text: string): Promise<string> => {
  const apiKey = import.meta.env.VITE_MIMO_API_KEY;
  const model = import.meta.env.VITE_MIMO_TTS_MODEL || 'mimo-v2.5-tts';
  const voice = import.meta.env.VITE_MIMO_TTS_VOICE || 'Chloe';
  const format = import.meta.env.VITE_MIMO_TTS_FORMAT || 'wav';

  const res = await fetch((import.meta.env.VITE_MIMO_API_ENDPOINT || 'https://api.xiaomimimo.com/v1') + '/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'user', content: 'Read the following text in a clear and natural tone.' },
        { role: 'assistant', content: text },
      ],
      audio: { format, voice },
    }),
  });

  const data = await res.json();

  if (!data.choices?.[0]?.message?.audio?.data) {
    throw new Error(JSON.stringify(data));
  }

  const mimeType = format === 'wav' ? 'audio/wav' : format === 'mp3' ? 'audio/mpeg' : 'audio/wav';
  return createBlobURL(data.choices[0].message.audio.data, mimeType);
};
