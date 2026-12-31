# Upgrading a project to the starter

What a project built from an older starter has to do, & the traps it hits, when it catches up with a starter change.
`/xm:sync-starter` reads the entries after the project's baseline (`composer.json` → `extra.xm-starter.commit`),
`/xm:update-packages` reads it before a major package upgrade, & `/xm:new-project` deletes this file. Newest first.

Add an entry when a project has to do something the starter's diff & the package's own upgrade guide don't make
obvious, or you find a trap while upgrading a site that the next one will hit too. One line each: the trap & its fix.
Rules that always apply go in `/xm:frontend-guidelines` & `/xm:backend-guidelines`, not here.

## A message is shown when a page fails to load (Dec 2026)

- A field that navigates when it's changed (eg a select that goes to the chosen record's page) keeps the new value when
  the page fails to load, so it no longer matches the page. Search for `router.push(` in `watch()`es & change handlers:
  `watch(failedNavigation)` & put the page's value back. Navigate from `@change`, not a `watch()` on the value, or
  putting it back navigates too
- `trackNavigation(router)` has to be called before the router's `beforeEach()` guards are added

## Queries that get no response are sent again (Dec 2026)

- A project with its own `ApolloLink.from()` order needs `retryLink` before `csrfLink`, or a query that's sent again can
  fail its CSRF check

## `tecnickcom/tc-lib-pdf` replaces `tecnickcom/tcpdf` (Dec 2026)

- TCPDF is deprecated (end of life 31 December 2027, then abandoned on Packagist, which fails `composer audit`) & its
  v7 is only a wrapper around `tc-lib-pdf`. The `TCPDF` class goes with the package, so search the project for `TCPDF`
  first: where it's used, keep `tecnickcom/tcpdf` beside the new package until its PDFs are rewritten for
  `\Com\Tecnick\Pdf\Tcpdf`. It isn't a drop-in: see "For TCPDF Users" in `tc-lib-pdf`'s README
- Both need their fonts generated, or the first page fails with `unable to read file: helvetica.json`. A project that
  makes PDFs adds `@php vendor/tecnickcom/tc-lib-pdf-font/util/build_fonts.php` to its Composer scripts (see
  `doc/FONTS.md` in `tc-lib-pdf`). It downloads the font sources, so `composer install` then needs network access
  wherever it runs (CI, a deploy)

## `.empty-value` replaces `.record_list-empty` (Dec 2026)

- Search the project for `record_list-empty` & rename it: what's left silently loses its styling. The new class has no
  `text-sm`, so add it where the text should stay small (eg a second line under a value)
- Use it for the project's own empty values too: search its lists & views for `'–'`, `<template v-else>–` &
  `italic text-gray-400`

## Login links verify instead of activating (Dec 2026)

- Opening a login link records `UserVerified`, not `UserActivated`, & only for an active user. Search the project for
  `UserActivated`: a process manager or projection that relied on it for login links needs to handle `UserVerified` too
- It's done in `VerifyLoginLinkUserListener`, not `UserChecker::checkPreAuth()`: take both together, or
  `checkPreAuth()` still activates the user first. Keep anything the project added to `checkPreAuth()`, & the
  constructor arguments it needs
- A user who's verified by a login link & then changes their password is now sent the password changed email, the same as
  after a reset

## Session attributes are isolated (Dec 2026)

- A change to an object read from the session is lost without a `set()` after it. Find where the project keeps objects in
  the session (eg a cart, a multi-step form). Arrays, strings & numbers always needed the `set()`, so they're fine
- Without `isolate_attributes`, 8.2 logs a deprecation in debug for each change that relies on it, so click through those
  pages before turning it on

## Symfony 8.2 (Dec 2026)

- `switch_user` only works as a `POST` to `/switch-user` with a CSRF token. Any `?_switch_user=` link the project added
  silently stops switching: search for `_switch_user` & use `switchUser()` (`common/switch_user.js`) instead
- `switch_user.path` has to be the route's name. With the path itself, the firewall also accepts a `GET`
- If every page fails locally with a `FirewallListener::__construct()` type error after the update, PHP-FPM is still
  running the old classes: `ddev restart`
- `TemplateController` & `RedirectController` are deprecated, but PHPUnit's config hides it: search the project's own
  routes for them & use `template:` & `redirect_to_route:`. `context`, `permanent` & the rest stay in `defaults`
- Keep the `when@test` cost of any password hasher that sets its own `cost` (eg `harsh`): Symfony only lowers the hashers
  that don't set one, so without it the tests hash at full cost

## Sentry errors without the request or user (Dec 2026)

- `BufferFlusher` in `sentry.yaml` has to list every `buffer` & `deduplication` handler in the project's `monolog.yaml`
  that leads to Sentry. A wrong name only fails in `prod`/`staging`, so lint both containers
- Errors now send the request body & user, which `data_collection` already allowed but never arrived. Only values with
  sensitive looking names are filtered, so check the project is fine with the rest going to Sentry

## GraphQL error text for users (Dec 2026)

- `getGraphQlErrorMessage()` returns `extensions.userPresentableMessage` or the fallback, never the error's `message`.
  In a project that already uses the helper, or shows `graphQLErrors[0].message` itself, change the PHP first, or its
  messages are all replaced by the fallbacks: with `xm/symfony-bundle` 2.5, throw `UserInputError` instead of
  Overblog's `UserError`, & override `userPresentableMessage()` in the project's own `CodedUserError`s whose messages
  are shown. Then take the helper & add `userPresentableMessage` to the errors mocked in the specs
- The coded errors' constructor is `(message, previous)`, not `UserError`'s `(message, code, previous)`: remove the code
  argument
- An `AccessDeniedException` thrown with its own message is sent without a code, as only Overblog's "Access denied to
  this field." gets one: throw `ForbiddenError` instead. Its message isn't shown to the user
- Check each `new UserInputError($e->getMessage())`: the message is now shown as is, so it can't have an ID, a class name
  or an assertion's default message (eg "Expected a value…") in it
- PHPStan reports each use of `UserError` (`disallowedClasses` in `phpstan.dist.neon`, from
  `spaze/phpstan-disallowed-calls`), incl. in tests, `catch`es & type hints. Add it first to find them all

## Forms without the browser's validation (`754c36560`, Dec 2026)

- The user forms have `novalidate`, so Vuelidate's errors are shown instead of the browser's. Before adding it to the
  project's own forms, check their validators cover what the browser was checking, mostly on number fields: `min`, `max`
  & `step`. `decimal` accepts any number of decimals & `numeric` accepts 2.5, so an amount or a limit may need a rule
  added (eg `integer`), or the form starts sending values it used to refuse

## `#[\NoDiscard]` (`397451d05`, Dec 2026)

- A test that ignores the result on purpose (eg it expects an exception) fails PHPStan (`callable.resultDiscarded`). Cast
  the call to `(void)`, & skip `Rector\DeadCode\Rector\Expression\RemoveDeadStmtRector` for that file in `rector.php`:
  Rector removes the cast

## Event bus bind (Dec 2026)

- `xm/symfony-bundle` 2.4 registers `EventStoreMessengerPlugin` with the event bus, so the `$eventBus` bind in
  `services.yaml` is removed. Keep it if anything in the project's `src/` has an `$eventBus` argument: without the bind
  the container still compiles, but the argument is given the default bus (commands), so its events go to the wrong one

## GraphQL access services (Dec 2026)

- The `App\GraphQl\Access\` block in `services.yaml` is replaced by `#[Autoconfigure(public: true)]` on each class. Add
  it to all the project's own classes in `src/GraphQl/Access/` (& any others used with `service()` in an `access`
  expression) before removing the block: without it, the field fails when it's requested, & `lint:container` still passes

## Passwords when haveibeenpwned is down (Dec 2026)

- Before `xm/symfony-bundle` 2.3.4, no password could be set or changed while haveibeenpwned.com couldn't be reached.
  Update to 2.3.5, which also logs the skipped check as an error, so it reaches Sentry. No code changes are needed
  (2.3.3 doesn't have the fix)

## Shared app startup (Dec 2026)

- `admin.js` & `user.js` now only call `startApp()` (`common/start_app.js`). Don't just take the new files: move the
  project's own global components to the entry point's `components`. A component that isn't registered only warns in the
  console & shows nothing, & lint & the build still pass
- `startApp()` has no option for the project's other startup code, so add it to the function itself: plugins &
  directives beside `app.use(router)` & `app.directive('focus', …)`, & anything loaded before mounting before
  `rootStore.ready()`
- A project with another entry point (its own copy of `admin.js`) can call `startApp()` too, with its name in
  `vite.config.mjs` as the `entrypoint`. Its template's `vite_entry_script_tags()` needs the same name in `data-entry`
  (see `templates/admin.html.twig`), & so does its router's `beforeEach()`, or the app never reloads after a deploy &
  nothing says why

## Auth log limits & longer emails (Dec 2026)

- Without this, one failed sign-in with an email over 150 characters or a user agent over 500 stops the auth log projection
  at that event, & every sign-in after it fails. If that's already happened, it carries on once this is deployed
- Needs `xm/symfony-bundle` 2.3.2, whose `RequestInfoProvider` cuts the user agent. Search the project's own code for
  `headers->get('User-Agent')` & its own `RequestInfoProvider`, & use the bundle's: a public mutation that records the
  user agent has the same problem
- `user.email` & `auth_log.email` are now `varchar(254)`, the longest the bundle's `Email` accepts. Add a non-transactional
  migration to widen them, instead of rebuilding the projections (slow for a big auth log):
  ``ALTER TABLE `user` MODIFY `email` varchar(254) COLLATE utf8mb4_0900_ai_ci NOT NULL`` &
  ``ALTER TABLE `auth_log` MODIFY `email` varchar(254) COLLATE utf8mb4_0900_ai_ci DEFAULT NULL``
- The project's own tables that store an `Email` in a shorter column have the same problem: a longer one is accepted &
  its event saved, then the projection stops at it

## List filters & pagination (Dec 2026)

- `useListFilters()` (`common/list_filters.js`) replaces `admin/stores/filters.js` & each list's own filter, offset &
  URL code. Keep the store until the project's own lists have been moved to it too
- A list's URL with any filter or an offset no longer has the remembered filters added to it, so a link to a list has
  to include every filter it needs that isn't the default

## Deleted users in the auth log (Dec 2026)

- One entry for a deleted user failed the whole auth log page (`EntityNotFoundException`). The project's own types
  with a relation to something that can be deleted (without a foreign key) have the same problem: resolve them like
  `AuthLogUserQuery`, & handle the `null` in the templates

## Deploy runs the auto-scripts with the console (Dec 2026)

- The deploy runs `cache:clear` & `assets:install public` with `bin/console` instead of
  `composer run-script post-update-cmd`. If the project's `auto-scripts` in `composer.json` have more than those two,
  add them to that step in `.gitlab-ci.yml`, or they stop running on deploy

## Sentry Symfony SDK 6 (Dec 2026)

- Delete the local `cache/prod` & `cache/staging` dirs (the cache dir is `cache/`, not `var/cache`): a container
  compiled with 5.x won't boot (`Class "Sentry\Monolog\Handler" not found` / `HubAdapter`), even for `lint:container`
- `Sentry\Monolog\Handler` is gone: take both `sentry` & `sentry_exception` handlers. With only
  `LogToSentryIssueHandler`, logged exceptions (most errors) silently stop reaching Sentry
- Search the project's own code for `HubInterface`, `SentrySdk::getCurrentHub()`, `configureScope()`/`withScope()` &
  `getClient()` null checks, & `enable_logs`/`send_default_pii`/`context_lines` in `sentry.yaml`. The config only fails
  in `prod`/`staging`, so lint both containers

## Private site robots.txt (`4b09b15e2`, Dec 2026)

- A private site that blocks every crawler (`Disallow: /`) also blocks the ones password managers (eg 1Password) use to
  fetch its icon. Add `Allow: /apple-touch-icon.png` & `Allow: /favicon` above the `Disallow: /`

## Current password limit (Dec 2026)

- `xm/symfony-bundle` 2.2.9's `CurrentPasswordChecker` takes a user that implements its `HasUserIdInterface`: add it
  (& `#[\Override]` on `userId()`) to the project's own `User`, & make `App\Model\User\UserIdInterface` extend the
  bundle's `UserIdInterface`, or the checker won't accept the user
- Switch every other check of a signed in user's current password (the project's own mutations, eg deleting an
  account) from the hasher to the checker, so they share the limit
- A form that still checks the current password as it's typed (an async Vuelidate rule on `UserPasswordValid`) uses up
  the limit in a few keystrokes: check it on submit instead, like `useCurrentPasswordCheck()` in
  `user/profile_edit/user.validation.js`

## mbstring & intl polyfills (Dec 2026)

- `symfony/polyfill-mbstring` & the `symfony/polyfill-intl-*` polyfills (grapheme, icu, idn, normalizer) are now in
  `replace`, & `ext-intl` is required, so the extensions are the only implementation. Check
  `php -m | grep -E 'mbstring|intl'` on the staging & prod servers (& any older CI image) first: deploys install with
  `--ignore-platform-reqs`, so the deploy's `check-platform-reqs` is what fails, before the release switch
- After `composer update` removes them, Flex rewrites `config/bundles.php`: restore it

## JS tests (Dec 2026)

- Vitest now has real specs (`public/js/tests/`, see `docs/reference/js_tests.md`) & runs in `bin/check` & CI. Take
  the whole of `vitest.config.mjs` & `public/js/tests/` (delete `vitest.config.js` & `jest.config.js`), plus
  `@pinia/testing` & the `test:unit`/`test:unit:watch` scripts: `test:unit` is now `vitest run`, so CI doesn't hang in
  watch mode
- Take Vitest 5 & jsdom 30 or later too. jsdom needs Node 22.22, 24.15 or 26+, & `@pinia/testing` needs Pinia 4.1+
  (`"pinia": "^4.1.0"`), or the specs won't run
- The specs test the starter's own components & modules, so a spec fails where the project has changed one: update
  the spec to the project's behaviour, & delete the specs for anything the project removed
- `helpers/components_dom.js` imports `common/admin_icon_check.vue`, so every spec that mounts with it fails to load
  in a project without it (eg one with no admin app): keep or restore the component (`CheckToggle` uses it too) rather
  than changing the helper. `sentry.spec.js` & `router_helpers.spec.js` import `@/admin/stores/root`, so without an
  admin app they need the project's own store, or rewriting for a project with none
- `public/js/tests/` is under the web root, so add `--exclude "/public/js/tests/"` to the deploy's rsync

## Alert component (Dec 2026)

- `PublicAlert` is replaced by the global `Alert` (`common/alert.vue`). Swap each `<PublicAlert class="alert-success">`
  for `<Alert type="success" class="max-w-lg my-8">` & drop its import. Move an action into `#action`, & use
  `action-below` where the action sat under the message (`flex-wrap` & `mt-4`). Switch the project's raw `.alert`
  divs in Vue to `Alert` too. Success & info alerts are now `role="status"` (`PublicAlert` was always `alert`), so
  screen readers don't interrupt for them
- `.alert` now centres & spaces its message & action, & wraps the action below on narrow screens: drop `pl-4` from
  actions & `items-center gap-x-4` from alerts. In a raw `.alert` (Twig) with an action, the message has to be in an
  element, not bare text, or the action always wraps below it

## vue-draggable-plus (Dec 2026)

- `vuedraggable` (unmaintained) is replaced by `vue-draggable-plus`. Swap each `<draggable>` for
  `<VueDraggable>` (`import { VueDraggable } from 'vue-draggable-plus'`): drop `item-key` & the `#item="{ element }"`
  slot for a plain `v-for` over the same `v-model` array, keyed on its ID. Sortable options (`handle`, `ghost-class`,
  `animation`…) & events (`@end`, `@update`…) stay as props
- `vuedraggable` brought in `sortablejs`: if the project imports it directly, add it to `package.json` itself
- The `move` callback's event has no `relatedContext` or `draggedContext`: read the target list from the event's `to`
  element

## Menu item gap (`595b8c613`, Dec 2026)

- The gap between menu items is now on the `li` (`mb-1`), not the link, so a plain link's `li` with `lg:mb-0` loses its
  4px gap on desktop. Change those to `mb-2 lg:mb-1`, & drop the classes from a submenu's `li` (`MenuSubnav`)

## Scheduler & worker logs (Dec 2026)

- The scheduler needs its own worker: add the second cron line (README, "Cron Jobs") on each server by hand, as
  `bin/provision_site` only adds it to new sites. Without it nothing scheduled runs. Locally, `ddev messenger` runs both
- A project that already has a Scheduler: keep its state in `var/scheduler`, not `cache.app` (the cache dir is per
  release, so a deploy loses it), & replace its own scheduled job logger & `scheduler` handler with the bundle's
  (`xm/symfony-bundle` 2.2.4+), or each run's logged twice
- Take each job moved to `#[AsCronTask]` out of the servers' crontabs in the same release, or it runs twice

## Logout CSRF (Dec 2026)

- `/logout` now needs `?_csrf_token=csrf-token` (`logoutUrl` in `common/csrf.js`), or it returns a 403. Switch every
  sign out link the project added, in Vue & Twig (`logout_path()` adds it), not just the starter's three

## MySQL `serverVersion` (`0f9a30eb2`, Dec 2026)

- Each server's `DATABASE_URL` in `.env.local` needs `serverVersion=8.4.0`, in full: DBAL compares it with `8.4.0`, so
  `8.4` picks the MySQL 8.0 platform

## PHPStan level 6 (`0d42079b2`, Dec 2026)

- The project's own code (models, mutations, finders) will have its own level 6 errors, mostly arrays without value
  types: type them the way the starter's files are, rather than adding a baseline. Models made with `make:model`
  before `xm/symfony-bundle` 2.2.3 need the same types the templates now add. Update the bundle to 2.2.3+ so new
  models are generated with them
- `#[ArrayShape]` doesn't say a value can be null, so a mutation returning `find()`/`findRefreshed()` in one becomes
  `array{client: Client}`, which level 6 accepts. Add `|null` (`array{client: Client|null}`): a one-off level 8 run
  on `src/GraphQl` lists every one as a `return.type` error
- Entity getters typed `array|Collection` need the array side typed for level 6, but Rector
  (`CompleteReturnDocblockFromToManyRector`) narrows the docblock back to `Collection`. The property's always a
  `Collection`, so make the native return type `Collection` & have test mocks return an `ArrayCollection`
- A test that only asserts a mutation's result has its key (`assertArrayHasKey('client', $result)`) is always true once
  the return's typed (`method.alreadyNarrowedType`). Assert the finder's mock is returned instead of removing it

## Twig form theme (`8525c1668`, Dec 2026)

- `twig.yaml` had `form_themes` under `globals`, so it was a Twig variable & `Form/fields.html.twig` was never used. A
  project with Symfony forms gets the theme once it's moved up a level: check those forms still render as intended

## prooph/event-store-bus-bridge removed (`8791075db`, Dec 2026)

- Nothing has used it since the prooph service bus was removed in 2018. `xm/symfony-bundle` required it until 2.2.2,
  so update the bundle too, or `composer remove` leaves it (& `prooph/service-bus`) installed. Restore
  `config/bundles.php` after: Flex rewrites it

## phpunit-bridge 8.2 recipe (`8585fc22e`, Dec 2026)

- `DebugClassLoaderIssueTriggerResolver` can fail a project's suite on a deprecation in vendor code, when the method's
  from a built-in interface: PHPUnit can't tell it's indirect, eg Postmark's `PostmarkAttachment::jsonSerialize()`
  (`JsonSerializable`) once an email's sent with an attachment. A PHPUnit baseline hides every vendor deprecation, so
  leave the resolver out until there's a way to ignore just that message

## Date fields (`c77b1dc66`, Dec 2026)

- A flatpickr in a modal opens its calendar on the body, behind the dialog, so it can't be seen or clicked. Take
  `field_date.vue`, `common/flatpickr.css` (imported after flatpickr's CSS) & the modal's `.flatpickr-wrapper` rule
  together, & give each `FieldDate` in a modal `in-modal`, including those in form fields only used in modals
- The project's own date fields don't have to switch to `FieldDate`, but one in a modal needs flatpickr's `static`
  (or `inline`) & the two CSS rules: without `flatpickr.css`, Tailwind's `static` utility puts the calendar over the
  input

## Session expiry state machine (`f46bc54bf`, Dec 2026)

- `common/session.js` no longer exports `sessionExpired`, `sessionModalOpen` or `expireSession()`: the state's in
  `common/session_machine.js`. Code that read them listens with `onSignedOut()` instead. Take `session.js`,
  `session_machine.js` & `session_expired.vue` together, along with any changes the project made to the old component

## Filter fields (`7f18535ba`, Dec 2026)

- The starter only switched its own filter forms: switch the text fields in the project's own (each list's
  `filter_form.vue`, & any search in a modal) from `FieldInput` to `FieldFilter`, dropping `autocomplete="off"`

## Deploy SSH connection (`c263cd8b3`, Nov 2026)

- `bin/ci_ssh_connect` replaces `ssh_retry` & `ssh-agent`: the key is now a file, so anything that relied on the agent
  (forwarding, another job using SSH) breaks. Any other job that connects calls the script itself
- Call it after every step that runs package code, the project's own install & build steps included, so they never
  have the key on disk
- `SSH_KNOWN_HOSTS` (`4a2115469`) has to be a CI/CD variable for each environment, or the deploy fails in
  `bin/ci_ssh_connect`

## Modal forms (`e83de8b1f`, Nov 2026)

- `common/modal.vue` now stops a submit at the `<dialog>`, so a form in a modal doesn't also submit the page's form
  it's rendered inside. Take it & remove the `.stop`s on each modal's form. Enter in an input in a modal with no form
  of its own still submits the page's form

## Google Maps logo (`f98d06670`, Nov 2026)

- The "Powered by Google" image is out of date. A project's own components that show address suggestions need the
  Google Maps logo too, now rather than at the next sync

## Test helpers in `Xm\SymfonyBundle\Test\` (`01f7d6a9d`, Nov 2026)

- `xm/symfony-bundle` 2.1 moved its test helpers from `Tests\` to `Test\`. Update the `use` statements in the
  project's own tests: the old names are deprecated, & `failOnDeprecation` fails the run once the bundle triggers it

## Auth log user agents (`907bd4506`, Nov 2026)

- `ua-parser-js` 2.x is AGPL: remove it everywhere, not just the auth log. Parse on the server
  (`AuthLog.parsedUserAgent`)

## Messenger failed queue (`a4cdecb9f`, Nov 2026)

- Every project with the async transport (`63cd58656`, Feb 2024) has this bug: `failed` appended
  `?queue_name=failed` to a DSN that already has a query string, so failed messages went back to the async queue &
  `messenger:failed:show` was always empty. Take the starter's `failed` transport & `failure_transport` in
  `messenger.yaml`, keeping the project's routing
- A `queue_name` in a server's `MESSENGER_TRANSPORT_DSN` overrides the `failed` transport's own, so check each
  server's `.env.local` for one

## ESLint's @stylistic preset (`60bcb13c3`, Nov 2026)

- Run `yarn lint:js:fix` over the project's own JS & Vue after taking it: the formatting rules changed (spaces inside
  array brackets, aligned values, quotes), so expect most files to change
- "Circular fixes detected" in a `.vue` file is `@stylistic/indent-binary-ops` fighting `vue/script-indent` over a string
  continued with `+` inside a call's arguments: take `2795da210`, which turns it off in `.vue` files

## 1Password on form fields (`900d3a494`, Nov 2026)

- 1Password skips a field with `data-1p-ignore` whatever its value, & Vue renders `false` as `"false"`, so it filled
  nothing. Fix the project's own fields the same way: `:data-1p-ignore="… || null"`

## CORS (`853aed5e3`, Nov 2026)

- `nelmio/cors-bundle` is gone: with `origin_regex` on, the empty `CORS_ALLOW_ORIGIN` default allowed every origin.
  Remove it unless another site's browser JS calls the app; if it does, follow `AGENTS.md` (CORS)
- A failed CSRF check is now a 401, not a 403: check the project's own code for anything that reads the status

## MySQL 8 collations (`11a86c30b`, Nov 2026)

- The starter only changed its own read models. Convert the whole database in one migration: its default, every
  table's & every text column (`utf8mb4_bin` & `utf8_bin` → `utf8mb4_0900_bin`, `utf8mb4_unicode_520_ci` →
  `utf8mb4_0900_ai_ci`), & the project's read models & `db_create.sql` to match. Converting only some tables breaks
  joins & comparisons across them ("Illegal mix of collations")
- Build each `MODIFY` from the column's `SHOW CREATE TABLE` line: the event streams' `aggregate_id` &
  `aggregate_type` are generated columns, & the read models' columns have comments & defaults to keep. Turn off
  `FOREIGN_KEY_CHECKS` while it runs (the OAuth tables' foreign keys), & make it non-transactional & irreversible
- It rebuilds every table, so deploy it with `MAINTENANCE=1`. `doctrine:migrations:migrate --write-sql` runs the
  migration as well as writing the file: snapshot the database first (`ddev snapshot`)
- Check the unique indexes for values that are the same under `ai_ci` (eg differing only by case or an accent) before
  the first `MODIFY`: the migration isn't transactional, so a failure leaves the database half converted
- The site's database user may not be allowed to `ALTER DATABASE`: catch that & print the statement for someone who
  can run it

## DDEV (`16c41d157`, Nov 2026)

- Apply as one change with `/xm:lando-to-ddev`, before or after a sync, never piecemeal: a project half on each
  breaks. Keep the Lando versions of the files until then, including in later starter changes to them

## Invokable console commands (`c72843c3f`, Nov 2026)

- PHPStan crashes afterwards ("Call to undefined method …Command::setName()"): its loaders booted the non-debug test
  container, which is never checked for changes, so it still has the old commands. Take the starter's loaders
  (`tests/console-application.php` & `tests/object-manager.php` boot the debug test kernel) & `composer static`/
  `static-strict` (`cache:warmup --env=test` first), then delete the stale `cache/test/App_KernelTestContainer*` files

## Symfony 8.1 (`5e2174d95`, Oct 2026)

- `ext-pcntl` is required (the bundle's projection commands): add it to every PHP image that runs the console, CI's
  included

## Setup scripts in `bin/` (`a503e04dd`, Oct 2026)

- The `setup_*` & provisioning scripts moved from the root to `bin/`, some renamed. Move a project's to match, even
  if it never runs them again, so later changes to them sync cleanly

## GraphQL root field access (`f447dfcab`, Sep 2026)

- `Query` & `Mutation` default to admin only. Add `access: '@=true'` to the project's public root fields first, or
  they break for everyone else, & keep `access` explicit on every root field (`RootFieldAccessTest`)
- Hide a field with `access:`, not `public:`, which also leaves it out of `schema.graphql`, so frontend queries using
  it fail lint

## Passwords in `user_credential` (`042ed827f`, Aug 2026)

- The starter has no migration for it, so write the project's own: create `user_credential`, copy the hashes from
  `user.password`, drop the column, & remove the hashes from the `user` stream's events & `command_log`. Copy them
  before anything rebuilds the user projection: the read model no longer has the column, so a rebuild loses them. It
  can't be undone & no one can sign in until it's run, so back up first & deploy with `MAINTENANCE=1`
- `/xm:sync-starter` has the migration, the code to port with it & what the deploy needs, in
  `user-credential-migration.md` next to the skill: start from that rather than writing one from scratch

## Trusted proxies in every environment (`97ef8eeca`, Aug 2026)

- `TRUSTED_PROXIES` now applies in every environment, not only dev. Set it in the `.env.local` of each server behind
  a proxy (eg Cloudflare), or the proxy's IP is still recorded as the user's, & check any value already there: it was
  ignored outside dev & now applies

## Staging environment (`f17615bdc`, Dec 2025 & `b8bb35195`, Aug 2026)

- Staging runs as `APP_ENV=staging`, not `prod`: set it in the server's shared `.env.local`, which the deploy copies
  over the build's. Give the project's own `when@prod` blocks the `&prod` anchor & a `when@staging: *prod`, & its
  prod-only lines in `bundles.php` `'staging' => true`, or staging runs without them. Staging needs `SENTRY_DSN` too

## Google Maps address suggestions (`c996241db`, Aug 2026)

- Uses the Places API (New): turn it on in each key's Google Cloud project & add it to the key's API restrictions, or
  requests fail with `PERMISSION_DENIED`
- The key is `VITE_GOOGLE_BROWSER_API_KEY`, a CI/CD variable for each deployed environment (see Vite below)
- Remove the old `gmaps_script` Twig include & any code that called the store from it

## `webmozart/assert` 2 (`fe910a092`, Jul 2026)

- `maxLength()` & the other string assertions reject `null`: use the `nullOr…()` form. Tests & PHPStan rarely catch it

## PHPUnit 13 (`41e571f2b`, Jul 2026)

- Doubles with no expectations must be `createStub()` (& `with()` on a stub errors). Where a mock's expectations
  only apply to some tests, add `#[AllowMockObjectsWithoutExpectations]`

## DoctrineBundle 3 (`295aae7e9`, Jul 2026)

- A controller argument typed as an entity is no longer matched to a route parameter with another name (eg
  `{orderId}` for `Order $order`): add `#[MapEntity(id: 'orderId')]`. Only a request to the route fails, so check
  each one (see `/xm:backend-guidelines`)

## Symfony 7.4 & PHP 8.5 (`abad91dd7` & `532430f03`, Jul 2026)

- PHP version: follow `AGENTS.md` (Updating PHP Version), plus any config that names a PHP binary or path on the
  server. In a project, bump PHP on its own first (`composer update --lock`), then update packages separately
  (`/xm:update-packages`): a plain `composer update` straight after can pull new majors of indirect dependencies
  along with the PHP change. If `--lock` fails because a locked version is gone from Packagist, run a normal update
  instead
- Recipes add `default_uri: '%env(DEFAULT_URI)%'` to `routing.yaml`. Keep the starter's, built from
  `REQUEST_CONTEXT_SCHEME` & `REQUEST_CONTEXT_HOST`, or links built on the CLI (emails) point to `localhost`
- `composer recipes:update` needs a clean tree (commit each recipe, squash after), & `composer remove` can delete
  the app's own `config/routes/*.yaml` & rewrite `config/bundles.php`: check `git status` after each

## Emails sent from the queue (`82791cd2a`, Jun 2026)

- Each server needs the Messenger worker's cron job (`README.md`; `bin/provision_site` adds it) or no email is sent

## GraphQL query limits (`e46d23b60`, Mar 2026)

- `query_max_complexity: 100` rejects big real queries. Run every frontend query against the limits in a test & raise
  them for the project if needed

## Auth log (`6222f821e`, Mar 2026)

- The auth log projection's first run replays every sign-in in the `auth` stream: about 40,000 needed about 700M. On
  a project with a long stream, run it with a higher memory limit (`php -d memory_limit=…`)

## Yarn 4 & the age gate (`e2c238ece`, Oct 2025 & `210d77869`, Nov 2025)

- `npmMinimalAgeGate` (7 days) rejects lock entries newer than that (`YN0016 … quarantined`), one round at a time.
  Delete those entries from `yarn.lock` & let Yarn resolve the newest allowed version; don't turn the gate off
- `yarn npm audit` replaces audit-ci: move the project's allowlist to `npmAuditIgnoreAdvisories` in `.yarnrc.yml`

## Final & readonly classes (`acb892f12`, May 2023 & `6a98ed267`, Sep 2025)

- A final class can't be mocked: have the project's tests mock its interface instead (eg `ChecksUniqueUsersEmail`, not
  `ChecksUniqueUsersEmailFromReadModel`), or leave it non-final if it has none. Search for the class in types too
  (`X&MockInterface`), not only in `mock()` & `spy()` calls. PHPStan reports the ones missed as an "unresolvable native
  type"
- Rector & PHPStan then have more to say about each class: typed constants, `static` to `self`, narrower return types, &
  `static::class` checks in `sameValueAs()` that are always false. Use `self::class !== $other::class` for those

## `APP_SECRET` has no default (`d3cd7d8f7`, Jul 2025)

- `.env` no longer sets one. With remember-me on the firewall, a server without its own fails every page ("A
  non-empty secret is required"), & the reset password bundle signs its tokens with an empty key. A server that
  relied on the default needs it in its `.env.local` before the deploy. Then change it, as the default's public: that
  ends remember-me cookies & the invite & reset links already sent

## Tailwind 4 (`2c9447559`, Jun 2025)

- Run `@tailwindcss/upgrade`, then check its output by hand: it misread `!visible` & some `@apply` names
- Unlayered CSS now beats utilities: put the project's own CSS in `@layer base` or `@layer components`, as the
  starter does. Utilities then beat components (see `/xm:frontend-guidelines`)
- An element rule in `components` (eg `ul`) is above the `vendor` layer (`f378d6de4`), so it beats flatpickr's &
  vue-multiselect's rules whatever their specificity. Keep text element rules (`ul`, `p`) in `base`, or send the
  library's elements back with `all: revert-layer`, as `forms.css` does (see `/xm:frontend-guidelines`)
- Most of what breaks is visual & no check catches it: compare before & after screenshots of each page

## Doctrine ORM 3 & DBAL 4 (`2e382b0c6`, Jun 2025)

- `Statement::executeQuery()` no longer takes parameters & PHP ignores the extra argument, so placeholders stay
  unbound: bind them first
- `datetime` rejects immutable values, including in projections' column type maps (see `/xm:backend-guidelines`)
- Tests don't catch either: run the real queries (a console command, a GraphQL request) against a database

## PHPStan 2 & Rector 2 (`f9db45bd3`, Jun 2025)

- Move to both together: Rector 0.18 needs PHPStan 1, & PHPStan 1 can't analyse newer Symfony
- After a Rector pass, check the tests still assert something (`--fail-on-risky`): its rewrites have dropped
  `$result =` & `assertInstanceOf()`, leaving tests that pass & check nothing

## Invite & reset links (`f2e2af29d` & `04d28cdbf`, Feb 2024)

- `symfonycasts/reset-password-bundle` replaces the starter's own tokens & `user_token` has new columns, so the links
  already sent stop working at the deploy: send the ones still needed again. Invites last 14 days & resets 48 hours,
  which the `auth-user_invite` & `auth-password_reset` Postmark templates say in their text: check each server's match

## Pinia (`d4cf08b13`, Apr 2023)

- Twig that called Vuex (`App.$store.commit(…)`) fails silently after the switch: move it to the Pinia store

## Vite (`50577f3c7`, Apr 2023)

- `VITE_` env vars are built into the JS in CI, so they're GitLab CI/CD variables per environment, not values in the
  server's `.env.local`. Without one the deployed site sends `undefined`
- Point `EntrypointIntegrity` at the bundle's Vite query: the Encore one returns `null` with Vite, so the
  changed-build reload never runs

## Vue 3, Vuelidate 2 & vue-router 4 (`a77d26c19`, Apr 2023)

The official migration guides cover the API changes. These pass lint & the build, then fail quietly:

- Vue 3 condenses whitespace between elements on separate lines, so inline elements run together (pills, badges,
  icons beside text): fix the markup (a literal space where text needs one, gap or margin between elements), as the
  starter's templates do. Don't set the compiler's `whitespace: 'preserve'`, & remove it where a site already has it,
  so the config stays the starter's
- vue-router 4 adds the `?` itself: a custom `stringifyQuery` mustn't, or URLs get `??` & filters are lost on reload
- `<option :value="null">` has no `value` attribute in Vue 3, so `$event.target.value` is the option's text, where
  Vue 2 gave an empty string. `v-model` isn't affected. Use `value=""`
- Vuelidate 2 has no `$anyError`, so a check on it is always falsy & the form sends invalid data: use `$error` or
  `$invalid`
- A Vuelidate 2 rule is an object, so a check carried over from 0.x (`v-if="!v.maxLength"`) is always false & its
  message never shows: read the rule's `$invalid`
- `$touch()` & `$invalid` don't wait for async rules: submit with `await v$.value.$validate()` (see
  `/xm:frontend-guidelines` for async rules & browser validation)
- Rules can't read `this`: write rule files as functions that take refs or getters (`requiredIf(() => …)`,
  `sameAs(toRef(…))`), as the starter's user rules do. `between()` given plain values keeps its first limits
- No `$each`: validate each item of a list in its own component, which the parent's `v$` collects
- A child's rules roll up into the parent's `v$`: a modal with its own form needs `{ $stopPropagation: true }`, not
  `$scope: false`, which also stops it collecting its own children
- Reading a rule a field doesn't have throws: see `/xm:frontend-guidelines` (Vuelidate)

## GraphQL default field resolver (`af31c4506`, Apr 2023)

- Without the starter's custom resolver, Overblog's calls `getX()`, `isX()` & `hasX()` before `x()`, so a field on an
  object with both `email()` & `hasEmail()` returns the boolean. Give those fields their own `resolve`
  (`'@=value.email()'`; see `/xm:backend-guidelines`)

## Symfony Mailer (`2d62136ea`, Jan 2023)

- A server with only Swiftmailer's `MAILER_URL` falls back to `.env`'s `MAILER_DSN=null://null`, which drops every
  email without an error: set `MAILER_DSN` in each server's `.env.local`. Remove a `swiftmailer:spool:send` cron job
  too: it fails on every run

## GraphQL enum inputs (`0beff4ee9`, Jan 2023)

- A custom enum type whose `parseValue()` returns an object passes that object to the mutation, so one that still
  builds it from the argument (`Enum::byValue($args[…])`) fails. Mutation tests that pass a string still pass. Accept
  both, as `AdminUserAddMutation` does

## Packages some projects use

- **Stripe PHP SDK**: newer majors always send their own pinned API version (old ones sent none, so the account's
  default applied), so an SDK update is an API upgrade: read Stripe's changelog between the two versions. Webhook
  endpoints stay on the version they were created with until replaced, so their events arrive at the older version:
  read only IDs from them & fetch the objects
- **Stripe webhooks under DDEV**: `stripe listen`'s requests arrive from DDEV's router, so a dev allowance for `172.`
  addresses (Lando's) rejects them. Allow any private address in dev (`IpUtils::isPrivateIp()`)
- **Google Analytics 4**: `window.ga` doesn't exist with `gtag`, so code calling `ga()` sends nothing. Enhanced
  measurement may count route changes itself, so a manual `page_view` can double count
