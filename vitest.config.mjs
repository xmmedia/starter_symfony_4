import { fileURLToPath, URL } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';
import vuePlugin from '@vitejs/plugin-vue';
import graphqlPlugin from '@rollup/plugin-graphql';

// the same time zone everywhere, so dates format the same locally & in CI.
// Set here so the test workers inherit it: it can't be changed once a process has read it
process.env.TZ = 'America/Edmonton';

// the specs that replace window.location (vi.stubGlobal): under vmThreads the global is jsdom's own window, where
// location can't be redefined, so these run in the default pool
const stubsLocation = [
    'public/js/tests/common/router_helpers.spec.js',
];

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
            // the tests' helpers, so a spec imports them the same way however deep it is
            '@tests': fileURLToPath(new URL('./public/js/tests', import.meta.url)),
        },
    },
    test: {
        environment: 'jsdom',
        // Claude Code's git worktrees are a whole second copy of the project
        exclude: [ ...configDefaults.exclude, '.claude/**' ],
        setupFiles: [ 'public/js/tests/setup.js' ],
        clearMocks: true,
        restoreMocks: true,
        unstubGlobals: true,
        projects: [
            {
                extends: true,
                test: {
                    name: 'vm',
                    include: [ 'public/js/tests/**/*.spec.js' ],
                    exclude: [ ...configDefaults.exclude, '.claude/**', ...stubsLocation ],
                    // creates jsdom once per worker, instead of once per file, & still isolates each file
                    pool: 'vmThreads',
                },
            },
            {
                extends: true,
                test: {
                    name: 'location',
                    include: stubsLocation,
                },
            },
        ],
    },
});
