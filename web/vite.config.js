import react from '@vitejs/plugin-react';
export default {
  plugins: [react()],
  base: '/static/app/',
  build: { outDir: '../static/app', emptyOutDir: true, chunkSizeWarningLimit: 4000 },
};
