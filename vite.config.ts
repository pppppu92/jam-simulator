import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// ビルド結果は JS / CSS を埋め込んだ dist/index.html 1ファイル。ダブルクリックで開ける
export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile()],
})
