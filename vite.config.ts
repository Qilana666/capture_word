import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue()],
  //解决跨域问题
  server: { 
    allowedHosts: true, 
    proxy: { 
      //拦截所有以/tts开头的请求
      '/tts': 
      { 
        target: 'https://openspeech.bytedance.com', 
        changeOrigin: true, 
        rewrite: path => path.replace(/^\/tts/, ''),
      } 
    }, 
  },
})
