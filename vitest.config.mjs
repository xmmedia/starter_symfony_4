import { availableParallelism } from 'node:os';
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
        // a vmThreads worker keeps every file's world until it reaches this, then it's replaced. The default's
        // 1/workers of the memory, so together they can fill the Docker VM, which the other containers share, & the
        // kernel kills the run (exit 137, or 129 through yarn). Only read here, not in a project
        vmMemoryLimit: '512MB',
        // the default's a worker per CPU (less one), which even with the limit above can need more than the Docker VM
        // has free when other projects are running
        maxWorkers: Math.min(4, Math.max(1, availableParallelism() - 1)),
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
