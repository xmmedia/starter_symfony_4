import { fileURLToPath, URL } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';
import vuePlugin from '@vitejs/plugin-vue';
import graphqlPlugin from '@rollup/plugin-graphql';

// the same time zone everywhere, so dates format the same locally & in CI.
// Set here so the test workers inherit it: it can't be changed once a process has read it
process.env.TZ = 'America/Edmonton';

// not merged with vite.config.mjs: the tests need none of its dev server, build, Symfony, Sentry
// or Tailwind config, & mkcert would try to install a CA
export default defineConfig({
    plugins: [
        // the same as vite.config.mjs, so a root-relative URL (eg <img src="/images/…">) stays a URL, not an import
        vuePlugin({
            template: { transformAssetUrls: { includeAbsolute: false } },
        }),
        graphqlPlugin(),
    ],
    resolve: {
        alias: {
            '@': fileURLToPath(new URL('./public/js/src', import.meta.url)),
        },
    },
    test: {
        environment: 'jsdom',
        include: [ 'public/js/tests/**/*.spec.js' ],
        // Claude Code's git worktrees are a whole second copy of the project
        exclude: [ ...configDefaults.exclude, '.claude/**' ],
        setupFiles: [ 'public/js/tests/setup.js' ],
        clearMocks: true,
        restoreMocks: true,
        unstubGlobals: true,
    },
});
