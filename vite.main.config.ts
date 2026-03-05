import { defineConfig } from 'vite';

// https://vitejs.dev/config
export default defineConfig({
    resolve: {
        // Some plugins require a `main` entrypoint, but the template doesn't use it.
        mainFields: ['module', 'jsnext:main', 'jsnext'],
    },
    build: {
        rollupOptions: {
            external: ['electron'],
        },
    },
});
