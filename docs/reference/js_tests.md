# JS tests

Vitest, with `@vue/test-utils` & `@pinia/testing`.

## Running

- Run them: `ddev yarn test:unit`; watch mode: `ddev yarn test:unit:watch`
- One file: `ddev yarn vitest run public/js/tests/common/lib.spec.js`
- They run in `bin/check` & both CI pipelines

## Setup & conventions

- `vitest.config.mjs` is standalone, not merged with `vite.config.mjs`: it only has the Vue &
  GraphQL plugins & the `@` alias. It runs in jsdom, in the `America/Edmonton` time zone
- It has two projects: `vm` runs the specs in the `vmThreads` pool, which creates jsdom once per worker instead of
  once per file (still isolating each file), & `location` runs the specs listed in `stubsLocation` in the default
  pool (see below)
- Specs are `public/js/tests/**/*.spec.js`, mirroring `public/js/src/` (eg
  `public/js/tests/admin/stores/root.spec.js`). Helpers are in `public/js/tests/helpers/`, imported
  through the `@tests` alias (`@tests/helpers/wrapper`), like `@` for `public/js/src`
- `public/js/tests/` is excluded from the deploy's rsync (`.gitlab-ci.yml`): it's under the
  web root, so it would otherwise be publicly accessible
- `public/js/tests/setup.js` registers globals that `common/start_app.js` registers (`v-focus`,
  `FieldError`), stubs `IntersectionObserver` & unmounts components after each test
- Import `describe`/`it`/`expect`/`vi` from `vitest` (no globals). Mocks & stubbed globals are
  reset after each test
- Mount components with `@vue/test-utils`. Anything that uses the router gets a real memory
  router from `createTestRouter()`. Give a route its path (`{ name, path: '/user/:userId/view' }`) when a link
  passes it params, or they're dropped with a warning. Route leave guards (`addLeaveConfirmation()`) only run for
  a component rendered by a route, through `RouterView`. A component that adds one but isn't what's being tested
  for it mounts with `global: routeGlobals(router)`, which gives it the current route as `RouterView` would
- A test that makes the component log an error (`logError()` or `logUnexpectedError()`) spies on `console.error` (&
  checks it was called), so the run stays free of console output. Keep it that way: a run with none makes a new warning
  stand out. An error with a code isn't logged by `logUnexpectedError()`, so mock the failure without one. Vitest hides
  console output from passing tests when an agent runs it, so check with
  `ddev yarn vitest run --reporter=default --silent=false`
- Stores: `createTestingPinia()` from `@pinia/testing`, with `createSpy: vi.fn`. Pass
  `stubActions: false` to test a store's own actions. Otherwise its actions are stubbed & getters
  can be set directly (eg `rootStore.loggedIn = true`)
- `setup.js` loads `field_error.vue`, which loads `lib.js`, so `lib.js` is already imported before a spec's
  `vi.mock()` applies: to mock one of `lib.js`'s own imports (eg `@sentry/vue`), `vi.resetModules()` & import
  `lib.js` dynamically (see `lib.spec.js`)
- jsdom can't navigate or reload. Swap `location` for a plain object with `vi.stubGlobal('location', …)` (eg
  `{ origin, reload: vi.fn() }`): assigning `window.location` then replaces it, so the test can check where it went
  (see `router_helpers.spec.js`). Under `vmThreads` the global is jsdom's own window, where `location` can't be
  redefined, so add a spec that does this to `stubsLocation` in `vitest.config.mjs`. Don't silence jsdom's "Not implemented" with a `console.error` spy: it doesn't reach it
- jsdom has no `<dialog>` methods, `checkVisibility()` or popover methods, & no `URL.createObjectURL()`:
  `helpers/components_dom.js` stubs the first three, & `field_file.spec.js` stubs the object URLs
- Mock `@/common/apollo` with `vi.mock()` rather than making requests. To test an Apollo link,
  use `run()` & `flush()` from `helpers/apollo_link.js`: Apollo delivers results asynchronously
- Components using `@vue/apollo-composable`: mock it with `helpers/apollo_composable.js`
  (`vi.mock('@vue/apollo-composable', async () => await import('@tests/helpers/apollo_composable'))`). Fakes are keyed
  by document: `resolveQuery()` sends a result (clearing `error`) & `rejectQuery()` an error (sets `error`, calls
  `onError`), to every call or to the nth with `{ call: n }`. A result sent before the component calls `useQuery()`
  is what its calls start with. `variablesOf()` & `optionsOf()` read the first (or nth) call's getters,
  `queryCallCount()` counts the calls, `refetchOf()` is the document's `refetch` spy & `mutationOf()` a mutation's
  `mutate`. Call `resetApollo()` in `beforeEach`
- Modals: `mountModal()` from `helpers/modal.js` mounts one attached to the document, with the global components &
  the active Pinia store, & waits for it to open
- Google address suggestions: mock the loader with `helpers/places.js`
  (`vi.mock('@googlemaps/js-api-loader', async () => await import('@tests/helpers/places'))`), answer a search through
  its `fetchAutocompleteSuggestions` spy & make the suggestions with `placeSuggestion()`
- Validation rules: run a rule with `validate()` from `helpers/validation.js` (mock `hibp` for
  the password rules). To test them through `useVuelidate()`, call it in a component's `setup`
  (`setUpForm()` from `helpers/form.js`, eg `admin/user/form.spec.js`). Lazy rules (`$lazy`) don't run until the
  field's `$touch()`ed
- Find things the way a user would, with `helpers/wrapper.js`, rather than writing the lookup out in a spec:
  `fieldByLabel()`, `hasLabel()`, `buttonByText()`, `normalizedText()`, `submitForm()`, `confirmDialog()` &
  `confirmButtons()` (a `ConfirmModal`'s), & `graphQlError()` for a rejected mutation, or `userGraphQlError()` for one
  with text for the user (but write the error out in a spec of the code that reads it, so its shape's visible)
- Use `@faker-js/faker` for test data
