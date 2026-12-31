import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  base: './',
  // The minified code loses the notices that the licenses of React ask to keep
  build: { license: { fileName: 'licenses.md' } },
  server: { port: 5183, strictPort: true },
  test: { include: ['src/**/*.test.ts', 'tests/*.test.ts'] },
})
