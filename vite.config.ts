import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// GitHub Pages sirve el sitio bajo /World-Sandbox/ (ver S08 y WS-04).
// Desarrollo, preview y compilación usan la misma base para que las rutas no difieran.
export default defineConfig({
  base: '/World-Sandbox/',
  plugins: [react()],
  test: {
    // La simulación se prueba en Node, sin React ni Three.js (BLUEPRINT).
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
