import { defineConfig } from 'vite';

// https://vitejs.dev/config
export default defineConfig({
    base: './', // CRITICAL: Ensures asset paths in the built index.html load relative to current directory in production
    assetsInclude: ['**/*.mp4', '**/*.wav', '**/*.png', '**/*.gif', '**/*.mp3', '**/*.ico'],
});
