import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Konfigurasi build Vite teroptimasi dengan manualChunks untuk mempercepat initial load
// dan memaksimalkan browser caching jangka panjang (vendor jarang berubah).
export default defineConfig({
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('firebase') || id.includes('@firebase')) return 'vendor-firebase';
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('papaparse')) return 'vendor-csv';
            if (id.includes('react-dom') || id.includes('react/') || id.includes('scheduler')) return 'vendor-react';
            return 'vendor-misc';
          }
          if (id.includes('/src/utils/realisasiSingleExporter') || id.includes('/src/utils/realisasiExcelExporter') || id.includes('/src/utils/xlsxZipBuilder')) {
            return 'chunk-exporters';
          }
          if (id.includes('/src/data/realisasiBaseline2026')) {
            return 'chunk-realisasi-data';
          }
        }
      }
    }
  }
});
