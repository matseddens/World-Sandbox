import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Base relativa: la compilación funciona en cualquier carpeta. La demo se
// publica en el repositorio LiveDemos, bajo /LiveDemos/world-sandbox/ (S08, WS-04).
export default defineConfig({
  base: './',
  plugins: [react()],
  test: {
    // La simulación se prueba en Node, sin React ni Three.js (BLUEPRINT).
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
