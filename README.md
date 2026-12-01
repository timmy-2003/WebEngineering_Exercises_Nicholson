# Web Engineering Coding Playground Template

This repository is designed as the foundation for coding playgrounds in the Web Engineering course. It offers a
structured space for experimenting with and mastering various web development technologies and practices. The project is
based on [this](https://developer.mozilla.org/en-US/docs/Learn/Accessibility/Accessibility_troubleshooting) repository
from MDN.

The project introduces a lot of code smells for you to tackle. **Let's get coding!**

## Submission Details and Deadlines

- Coding playgrounds are **individual** work
- Use this base template to create your project repository.
- Submit your repository link once.
- Each playground must be submitted via a new branch in that repository (last commit within deadline will be graded).
  - Naming conventions of branch: <code>playground-1</code>, <code>playground-2</code>, ...
- Each playground consists of 5 tasks, 1 point each. A task is complete only when both its implementation work and its
  theory question have been answered.

### Submission Deadlines

- [1st Playground](#1-js-playground): 14.09.2026
- [2nd Playground](#2-dependency--and-build-management-playground): 28.09.2026
- [3rd Playground](#3-migrate-to-a-frontend-framework): 04.10.2026
- [4th Playground](#4-http-api-design-and-the-bff): 12.11.2026
- [6th Playground](#6-authentication-authorisation-and-web-security): 25.11.2026
- other Playgrounds TBA by Thomas Berger

## Features

- Wonderful UI-design :heart_eyes:
- Loads bear data using [Wikipedia API](https://www.mediawiki.org/wiki/API:Main_page) :bear:
  - Original Wikipedia Page can be found [here](https://en.wikipedia.org/wiki/List_of_ursids)
- Worst JS coding practices :cold_sweat:
- No Build and Dependency Management at all :fire:

# Coding Playground Description

## 1. JS Playground

The provided base project template contains bad coding and templating practices and bugs for you to fix. Take a look
into the component files and get a grasp of the inner workings of the provided project. The app should provide the
requirements described below. Some are implemented poorly or do not work at all.

### App Requirements

- On page load the app requests the Wikipedia API to extract bear information from Wikipedia's
  [list of ursids](https://en.wikipedia.org/wiki/List_of_ursids). The page then renders the provided image, the common
  name, the scientific name and it's range.
  - the bears should be ordered in the same order and number (no duplicates) as in the corresponding Wiki page.
  - if there is no image available, the app should show a placeholder image.
- Users are able to toggle the comment section.
- Users are able to leave their name and a comment (both should not be empty).
- Users are able to search the web page contents using a search query, whereby only the html contents with tag
  <code>article</code> should be highlighted.

### Tasks

Fix the application code and support them with short code examples where useful.

#### Task 1: Introduce ES modules

Split the code into separate script files and use ES modules (`import`/`export`). Choose module boundaries that separate
concerns and avoid circular dependencies.

**Theory question:** How does an ES module differ from a classic script with respect to scope, strict mode, loading, and
bindings? Explain why the module boundaries you chose make the application easier to maintain.

> **Answer:**
>
> Classic scripts share one global scope — top-level `var`/`function` declarations land on `window`, so files can clash.
> A module gets its own scope; the only way to share anything is `export`/`import`, and it's automatically strict mode,
> so accidental globals throw instead of silently existing. Classic scripts load and run synchronously in document
> order; a module and its whole `import` graph load together and only run once that graph resolves — and only over
> `http(s)://`, which is why testing this app needed a local server. Imports are also live bindings to the exporter's
> own variable, not a copy, and a module only ever runs once no matter how many files import it.
>
> I split the files by what each piece actually depends on: `search.js` and `comments.js` are self-contained UI
> features, `wikiApi.js` is pure network code with no DOM knowledge, `bears.js` imports from `wikiApi.js` but nothing
> imports back (no cycle), and `main.js` is the only file that knows about all of them. That keeps each feature
> independently readable and replaceable, and a bug in one — say, the comment form — can't leak into another's state,
> since they no longer share scope.

#### Task 2: Correct the application behavior

Fix the semantic and functional issues according to the app requirements. Use appropriate DOM queries and event
handling, and ensure the bear list has the same order and number of entries as the source page.

> **What was fixed:**
>
> - **Bear list order/duplicates (`js/bears.js`)** — bears were pushed into a shared array as async image fetches
>   resolved (order depended on network timing), and the "done yet?" check compared a global count to a per-table count,
>   causing re-renders/duplicates. Fixed by extracting entries in wikitext order first, then fetching images with
>   `Promise.all` (order-preserving) and rendering once.
> - **Comment name/text never captured (`js/comments.js`)** — `.valeu`/`textContnet` typos. Fixed to
>   `.value`/`.textContent`.
> - **Empty comments allowed** — added `required` to the name/comment inputs and a trimmed-value guard in the submit
>   handler.
> - **Search highlighted the whole page (`js/search.js`)** — `walk()` ran on `document.body` instead of `<article>`,
>   leaking highlights into the nav/sidebar. Scoped it to `document.querySelector('article')`.
> - **Comment toggle only expanded once (`js/comments.js`)** — found after the fact, user-reported: the toggle inferred
>   its state by comparing the button's _own displayed text_ against the literal `'Show comment'` (singular), but after
>   the first click the button only ever reads `'Hide comments'`/`'Show comments'` (plural). So the `if` branch matching
>   the singular string could fire once, ever; every click after that fell into the `else` branch, which unconditionally
>   set `display: none` — hiding again instead of re-expanding. Fixed by tracking a real `isVisible` boolean instead of
>   parsing the button's own label back as state. Verified: four consecutive clicks now alternate `block`/`none`
>   correctly, instead of getting stuck hidden after the second click.

**Theory question:** Describe event propagation (capturing, target, and bubbling). Where could event delegation be
useful in this application, and what trade-off would it introduce?

> **Answer:**
>
> An event first **captures** — traveling from `window` down through each ancestor to the target — then hits the
> **target** itself, then **bubbles** back up the same path. `addEventListener` listens on bubbling by default;
> `{ capture: true }` opts into the first phase instead. `event.target` is whatever actually fired the event;
> `event.currentTarget` is whatever element the listener is attached to.
>
> Delegation would help on `.more_bears` and `.comment-container`, since both lists grow after page load — a single
> listener on the stable parent, using `event.target.closest(...)`, could handle clicks on any current _or future_
> card/comment without rewiring each one as it's added. The trade-off: the listener no longer knows what was clicked, so
> it needs that `.closest()` lookup and has to filter out irrelevant descendants; it only works for events that bubble,
> and it breaks if something calls `stopPropagation()` first. For the search form, the toggle button, and the comment
> form — each a single static element already known at load time — that indirection would buy nothing, which is why they
> keep direct listeners.

#### Task 3: Make failures explicit

Add error handling with `try`/`catch` and show useful, user-facing error messages. Check whether each image can be
loaded and render a placeholder when it cannot. Do not represent a failed request as valid empty data.

> **What was fixed:**
>
> - **Wikipedia API failures were unhandled (`js/wikiApi.js`)** — both functions blindly read into the response shape
>   (`data.parse.wikitext['*']`, `page.imageinfo[0].url`), so an API error, a missing page, or a missing image threw an
>   opaque `TypeError` that nothing ever caught. Both now check `res.ok`, check for `data.error`, and validate the
>   expected fields exist, throwing a specific `Error` with a clear message for each distinct failure instead.
> - **A missing image crashed the whole list (`js/bears.js`)** — previously nothing distinguished "this file has no
>   image" from "the network request failed," and either one would silently break the app requirement that missing
>   images fall back to a placeholder. Added `resolveBearImage()`, which fetches the image URL, verifies it actually
>   loads via a real `Image()` object (`onload`/`onerror`), and falls back to an inline SVG placeholder on any failure —
>   logged with `console.warn` so it's still visible for debugging, but never surfaced as a user-facing error since a
>   missing photo isn't fatal.
> - **A failed wikitext fetch rendered nothing, with no explanation** — `initBearData()` is now an `async` function with
>   one `try`/`catch` around the whole pipeline: on failure it renders a styled `.error-message` paragraph into
>   `.more_bears` instead of leaving that section empty (which would look like "zero bears exist" rather than "the
>   request failed"). The same check now throws if parsing the wikitext yields zero entries, for the same reason.
>
> Verified against the live API: a nonexistent file name now throws `No image available for "…"` (a `TypeError` before),
> a nonexistent page title throws `Wikipedia API error: …`, and the top-level catch renders a visible red
> `.error-message` box — while the normal path still renders all 8 bears with no regressions.

**Theory question:** How do synchronous exceptions and rejected promises travel through this application? Explain where
errors should be caught and why catching every error at its source can make failures harder to diagnose.

> **Answer:**
>
> A synchronous throw unwinds the call stack until a `try`/`catch` catches it. A rejected promise instead travels along
> a `.then()` chain until it hits a `.catch()` — or, under `await`, until an enclosing `try`/`catch`, since `await`
> re-throws a rejection as a normal exception. That's why `initBearData()`'s one `try`/`catch` can catch both a
> synchronous throw from `extractBearEntries()` and an awaited rejection from `fetchBearListWikitext()` — a bare
> `try`/`catch` around code that only _starts_ a `.then()` chain would miss that chain's rejections entirely.
>
> I catch at the smallest boundary that still knows what to do about the failure: `resolveBearImage()` catches per-image
> errors because the answer is always "show a placeholder"; `initBearData()` catches everything else, since it's the
> only place that knows what the user should see; `wikiApi.js` itself never catches, only validates and throws more
> specific errors. Catching at the source instead — say, `fetchImageUrl()` swallowing everything into `null` — would
> collapse "no image exists," "the network failed," and "the API changed shape" into the same value, exactly the
> failed-request-as-empty-data problem this task warns against, and it means nothing further up the chain ever gets to
> log or react to what actually went wrong.

#### Task 4: Refactor asynchronous control flow

Replace promise callback chains with `async`/`await` and refactor suitable callbacks to arrow functions. Run independent
asynchronous operations concurrently where doing so is safe.

> **What was fixed:**
>
> - **`js/wikiApi.js`** — both fetch functions were `.then()` chains; rewritten as `async function`s using `await`,
>   which reads top-to-bottom instead of nested callbacks.
> - **`js/bears.js`** — `loadImage`/`resolveBearImage` converted from `.then()`/`.catch()` to `async`/`await` with
>   `try`/`catch`. The per-bear mapping inside `Promise.all(entries.map(...))` is now an `async` arrow function that
>   `await`s `resolveBearImage` directly instead of chaining `.then()`. `Promise.all` was already in place from Task 2/3
>   and is kept — it's what runs every bear's image fetch concurrently, and there's nothing else in this app that's both
>   async and independent enough to parallelize further.
> - **Callbacks → arrow functions**, everywhere `this` wasn't needed: the `forEach`/`map` callbacks in `bears.js` and
>   `search.js`, `walk()` in `search.js`, and the `onclick`/`onsubmit` handlers in `comments.js`.
> - **One callback deliberately kept as a regular function**: the search form's `submit` listener in `search.js` reads
>   `this.q.value`, where `this` is the `<form>` (`addEventListener` binds `this` to the element the listener is on). An
>   arrow function has no `this` of its own — it would've inherited `this` from the enclosing module scope
>   (`undefined`), breaking `this.q`. This is the concrete case the theory question asks about.
>
> Re-verified after the refactor: the bear list still renders all 8 entries in order, the search highlighter still
> confines matches to `<article>`, and the comment form still validates and appends correctly — no behavioral changes,
> only control-flow style.

**Theory question:** Explain the relationship between `async`/`await`, promises, the microtask queue, and the browser
event loop. Also explain why an arrow function is not always an interchangeable replacement for a regular function,
particularly regarding `this`.

> **Answer:**
>
> `async`/`await` is sugar over promises: an `async` function always returns one, and `await` pauses its body until that
> promise settles, without blocking anything else. The continuation after an `await` (like a `.then()` callback) doesn't
> run immediately — it's queued as a **microtask**, and the event loop always drains the whole microtask queue before
> moving on to the next macrotask (timers, UI events, etc.). That's why `main.js` calling `initBearData()` without
> `await` doesn't block the other `init*` calls: `initBearData` runs synchronously up to its first `await`, yields, and
> the rest of `main.js` continues right away — `initBearData`'s continuation only resumes later, once the network
> response arrives.
>
> Arrow functions don't have their own `this` (or `arguments`) — they capture it from the scope they were _defined_ in,
> not from how they're called. Most callbacks here didn't care, so converting them was safe. But `search.js`'s submit
> handler needs `this` to be the `<form>`, which only works because `addEventListener` calls a regular function with
> `this` bound to the listener's element; as an arrow function it would've inherited `this` from the module scope
> (`undefined`) and thrown. That's why it's the one callback left as `function(e) { ... }`.

#### Task 5: Remove remaining code smells

Find and eliminate the remaining bad coding practices. Consider scope, accidental globals, mutation and shared
references, function responsibilities, naming, duplication, and DOM update patterns. Document each relevant finding, why
it is problematic, and how you fixed it below.

**Theory question:** Select one of your refactorings and explain how JavaScript scope, closures, references, or
prototypes caused the original risk. State how you verified that your refactoring preserved behavior.

> **Answer:**
>
> I'm picking the `renderBears`/`renderBearError` fix. Both used to call `document.querySelector('.more_bears')`
> independently — but a selector doesn't guarantee the same reference every time, only that something currently matches
> it. If that element were ever replaced elsewhere in the app, the two functions could silently end up pointing at two
> different nodes, since neither call would error. The risk was entirely about **references**: "same selector" isn't
> "same object identity" in JS. The fix queries once in `initBearData` and passes that one reference into whichever
> function runs, so there's no window for them to disagree.
>
> To verify behavior held, I re-ran the same checks as after every earlier task, against the live API: all 8 bears still
> render in order with the new DOM-based markup, the toggle still alternates over repeated clicks, a submitted comment
> still appends and clears the form, and search still highlights only within `<article>` — no console errors, no
> behavior changes, just internal structure.

> **What bad coding practices did you find? Why is it a bad practice and how did you fix it?**
>
> - **Duplication — `js/wikiApi.js`**: `fetchBearListWikitext` and `fetchImageUrl` each repeated the same four-step
>   boilerplate (build the URL from `params`, `fetch` it, check `res.ok` and throw, parse `.json()`) with only the
>   params differing. Two copies of the same logic means two places to keep in sync and two places a fix can be
>   forgotten. Extracted a private `fetchJson(params)` helper that both functions now call, then apply their own
>   response-shape validation on top.
>
>   ```js
>   async function fetchJson(params) {
>     const url = baseUrl + '?' + new URLSearchParams(params).toString();
>     const res = await fetch(url);
>     if (!res.ok) {
>       throw new Error('Wikipedia API request failed with status ' + res.status);
>     }
>     return res.json();
>   }
>   ```
>
> - **DOM update anti-pattern + unescaped string-built HTML — `js/bears.js`**: `renderBears` built the entire bear list
>   as one string via `.map().join('')` and injected it with `moreBears.innerHTML += html`. `innerHTML +=` reads the
>   element's _current_ serialized HTML, concatenates the new markup, and reparses the whole thing back into DOM nodes —
>   so every existing node in `.more_bears` (including the "More Bears" heading) gets destroyed and rebuilt on every
>   call, not just the new part. It also interpolated `bear.name`/`bear.binomial` directly into an HTML string with no
>   escaping. Rewrote it to build real DOM nodes with `createElement`/`textContent` (safe by construction — text always
>   lands as text, never as parsed markup) and insert them once via a `DocumentFragment`, matching the pattern
>   `renderBearError` already used correctly.
> - **Duplication + function responsibilities — `js/bears.js`**: `renderBears` and `renderBearError` each independently
>   called `document.querySelector('.more_bears')` instead of receiving the container as a parameter. Besides
>   duplicating the lookup, this couples two supposedly-reusable rendering functions to one hardcoded selector and to
>   _whatever element matches it at the moment each one happens to run_ — see the theory answer below for why that's a
>   real (if currently latent) risk. Both functions now take `container` as their first argument; `initBearData` queries
>   `.more_bears` once and passes the same reference to whichever one runs.
> - **Duplicated/inlined styling — `js/bears.js`**: every generated `<img>` repeated the literal string
>   `style="width:200px; height:auto;"`. Moved it to a `.bear img { width: 200px; height: auto; }` rule in `style.css` —
>   one place to change the size instead of one per card.
> - **Function responsibilities + DOM update pattern — `js/comments.js`**: `initCommentForm`'s submit handler appended
>   the empty `<li>` to the live list _before_ appending its children into it (works, but builds the node partially in
>   front of the user instead of fully off-DOM first), and mixed validation, node construction, and form-reset into one
>   handler. Extracted `createCommentItem(name, comment)`, which builds the complete node and returns it; the handler
>   now does one `commentList.appendChild(createCommentItem(...))`.
> - **Naming — `js/comments.js`**: the `.comment-container` element was stored as `list`, a generic name in a file that
>   also deals with a `.comment-form` and a toggleable wrapper. Renamed to `commentList`.

## 2. Dependency- and Build Management Playground

Build the application with `npm` and a build and a dependency management tool of your choice (e.g.
[Vite](https://vitejs.dev/), [Webpack](https://webpack.js.org/), or others).

### Tasks

#### Task 1: Establish the build

Set up the project with `npm` and a build tool of your choice (for example, Vite or Webpack). Keep source files separate
from generated distribution files and commit the package-manager lockfile.

> **What was set up:**
>
> - Ran `npm init -y` to create `package.json`, then installed [Vite](https://vitejs.dev/) as the only `devDependency`.
>   No framework plugin is needed yet since the app is still plain HTML/CSS/JS — Vite handles that out of the box.
> - Added three `npm scripts`: `dev` (starts the Vite dev server with hot module reloading), `build` (produces an
>   optimized production bundle in `dist/`), and `preview` (serves that `dist/` build locally to sanity-check it).
> - No source files moved: `index.html` stays at the project root (Vite's convention — it's treated as the entry point),
>   and `style.css`/`js/*.js`/`media/*` stay exactly where they were. Vite discovers the module graph starting from the
>   `<script type="module" src="js/main.js">` tag already in `index.html`, so Task 1's ES-module split from Playground 1
>   is what makes this migration possible with zero code changes.
> - `.gitignore` already excluded `dist`, `dist-ssr`, and `node_modules` from the project template, so generated output
>   was never at risk of being committed; `package-lock.json` is committed alongside `package.json`.
>
> Verified `npm run build`: 10 modules were transformed into one hashed JS bundle and one hashed CSS file in
> `dist/assets/`, all four `media/` files (2 images, 2 audio) were copied with hashed filenames and their references in
> `index.html` rewritten to match, and the page's inline `<style>` block was minified in place. Verified `npm run dev`:
> the dev server serves `index.html` and `js/main.js` directly (HTTP 200 on both) with no build step, confirming the app
> still runs unmodified.

**Theory question:** Distinguish source, build, distribution, and deployment. What does your build tool do in
development and in a production build, and why is the lockfile important for reproducibility?

> **Answer:**
>
> **Source** is what's committed and hand-written — `index.html`, `style.css`, `js/*.js` — meant for humans and tools to
> read and edit, not for a browser to necessarily consume as-is. **Build** is the process of transforming that source
> into something more optimized: bundling modules together, minifying, hashing filenames for cache-busting.
> **Distribution** is the concrete output of that process — the `dist/` folder: self-contained, browser-ready files,
> never hand-edited, always regenerable from source (which is exactly why it's gitignored). **Deployment** is the
> separate step of taking that distribution artifact and making it reachable at a URL — uploading `dist/` to a static
> host, a CDN, or a server.
>
> In development (`npm run dev`), Vite doesn't bundle at all: it serves source files over native ES module imports and
> only transforms what the browser actually requests, which is why the server starts instantly regardless of project
> size, and why edits show up via hot module reloading without a full page reload. In a production build
> (`npm run build`), Vite instead bundles the whole module graph with Rollup: it merges the 5 JS files into one chunk,
> minifies JS/CSS, hashes every output filename (so browsers can cache it forever until the content actually changes),
> and rewrites every reference to those files (in `index.html`, in `url()`/`<img src>` for `media/`) to point at the
> hashed names.
>
> The lockfile (`package-lock.json`) records the exact resolved version — and for transitive dependencies, exact
> versions all the way down — of every package that was installed, not just the version ranges declared in
> `package.json`. Without it, `npm install` could resolve a dependency's dependency to a newer version between two
> installs (even with identical `package.json` files) and silently change the build tool's behavior for someone else on
> the team, in CI, or on a future machine. Committing it means `npm ci` reproduces the exact same `node_modules` tree
> every time.

#### Task 2: Migrate to TypeScript

Use TypeScript as the primary development language and adapt the source files and configuration accordingly. Enable
strict checking, model the application's domain data, and validate data received from external APIs before treating it
as a typed value.

> **What was migrated:**
>
> - Renamed `js/*.js` to `src/*.ts` (`git mv`, so history tracks them as renames) and updated `index.html`'s entry
>   script to `<script type="module" src="/src/main.ts">`. Installed `typescript` as a devDependency and added a
>   `tsconfig.json` modeled on Vite's own `vanilla-ts` template: `strict: true` plus
>   `noUnusedLocals`/`noUnusedParameters`/ `noFallthroughCasesInSwitch`, `moduleResolution: "bundler"` with
>   `allowImportingTsExtensions` (so imports can say `./wikiApi.ts` directly), and `noEmit: true` since Vite/esbuild
>   does the actual transpilation — `tsc` here only type-checks.
> - Wired that in: `npm run build` is now `tsc && vite build` (fails the build on a type error before bundling even
>   starts), and added a standalone `npm run typecheck` (`tsc --noEmit`) for quick checks during development. This
>   matters because **Vite's dev server does not type-check** — it uses esbuild to strip types on the fly for speed, so
>   a type error is invisible in `npm run dev` and only surfaces via `tsc`/`npm run build`. That's the type-erasure
>   theory question, made concrete: the dev server only ever sees erased output.
> - **Domain data modeled** in `bears.ts`: `BearEntry` (`name`, `binomial`, `fileName` — what wikitext parsing produces)
>   and `Bear` (`name`, `binomial`, `image`, `range` — what actually gets rendered, once an image URL is resolved) are
>   now two distinct `interface`s instead of anonymous object literals, so a mistake like passing a `BearEntry` where a
>   `Bear` is expected is a compile error, not a `bear.image` runtime `undefined`.
> - **External data validated before being treated as typed** in `wikiApi.ts`: `fetchJson()` now returns
>   `Promise<unknown>` — deliberately not a specific interface — because nothing about a successful HTTP status
>   guarantees the response body matches what this app expects. `fetchBearListWikitext`/`fetchImageUrl` each run the
>   `unknown` value through a type-guard function (`isWikiApiError`, `isParseWikitextResponse`, `isImageInfoResponse`)
>   that inspects the actual value at runtime and only then narrows it to a typed interface; this is the same
>   `res.ok`/`data.error`/shape checks from Task 3, now expressed as `unknown` → validate → narrow instead of implicit
>   `any`.
> - **A new shared file, `dom.ts`**: strict null checks mean `querySelector()` returns `T | null`, so every call site
>   would otherwise need a `!` assertion or a null check. Added one `requireElement<T>(selector)` helper that throws a
>   clear error if nothing matches, used by `search.ts`, `comments.ts`, and `bears.ts` — a horizontal concern like
>   `wikiApi.ts` was in Task 1, not tied to any one feature.
> - **A real type error strict mode caught**: `search.ts`'s `walk()` used
>   `node.replaceWith.apply(node, span.childNodes)`. TypeScript's `Function.prototype.apply` types check the argument
>   array against `replaceWith`'s actual parameter type (`(Node | string)[]`), and `NodeListOf<ChildNode>` doesn't
>   structurally satisfy `Array` (no `push`/`concat`/etc.), so this line failed to compile. It ran fine as plain JS —
>   `.apply()` is untyped there — but strict TypeScript flagged a genuine latent mismatch. Fixed with a spread instead:
>   `node.replaceWith(...span.childNodes)`, which is both type-safe and clearer.
> - **A legacy DOM feature strict typing doesn't model**: the search form's submit handler used to read `this.q.value`,
>   relying on the (real, working) browser behavior that named form controls are exposed as properties on `<form>`.
>   TypeScript's `HTMLFormElement` type has no index signature for that, so `this.q` doesn't compile. Replaced with
>   `this.elements.namedItem('q')` plus an `instanceof HTMLInputElement` check — the typed equivalent, and also more
>   defensive (it fails with a clear message if the form's markup ever changes instead of silently reading `undefined`).
>
> Verified: `npm run typecheck` passes with zero errors, `npm run build` produces the same bundle shape as Task 1 (one
> hashed JS chunk, one hashed CSS file, four hashed media files) with no `tsc` failures, and `npm run dev` still serves
> `/src/main.ts` directly (confirmed via a raw request, HTTP 200) with the app behaving identically to before the
> migration — same 8 bears rendered in order, same search/comment/toggle behavior.

**Theory question:** TypeScript uses structural typing and erases types during compilation. Explain both concepts and
why a compile-time type alone cannot guarantee the shape of a Wikipedia API response at runtime.

> **Answer:**
>
> **Structural typing** means TypeScript decides whether a value satisfies a type by comparing shape — does it have the
> right properties with the right types — not by whether it was explicitly declared as that type (nominal typing, as in
> Java/C#). Two independently-declared interfaces with identical members are interchangeable; a plain object literal is
> assignable to an interface it never mentions, as long as its shape matches. That's exactly how
> `isParseWikitextResponse` can narrow a bare `unknown` value into `ParseWikitextResponse` — there's no runtime "is this
> class" check possible, only a shape check, which is why the guard has to manually inspect properties instead of
> relying on `instanceof`.
>
> **Type erasure** means none of this exists after compilation: `interface`, `type`, generic parameters, and type
> annotations are compile-time-only information the compiler uses to check code, then deletes. The emitted JavaScript
> (or, in this project, what esbuild produces when Vite serves/bundles `.ts` files, since `tsc` itself never emits here
> — `noEmit: true`) contains no trace of `ParseWikitextResponse` or `Bear` at runtime; a `console.log(typeof someBear)`
> would just say `"object"`. There is no `Bear.class` to check against, because the type was erased before the code ever
> ran.
>
> Put together: writing `const data: ParseWikitextResponse = await fetchJson(...)` would type-check, but it wouldn't
> make the response _be_ that shape — it would just tell the compiler to stop checking, and then vanish, leaving nothing
> behind to verify the claim at runtime. If Wikipedia changed its API response format, returned a rate-limit error body,
> or the network returned malformed JSON, the annotation wouldn't catch any of it; the code would run exactly as if the
> assumption were true, right up until it read a property that doesn't exist and crashed with a runtime error the type
> system had no way to prevent. That's why `fetchJson()` returns `unknown` instead of a typed interface: `unknown`
> forces every caller to actually check the value's shape (via a type guard) before TypeScript will let it be used as
> anything more specific — turning an assumption enforced only at compile time into a check enforced at the one time it
> actually matters, runtime.

#### Task 3: Add static analysis and formatting

Configure ESLint and Prettier using the rulesets below. Resolve all reported errors in the application code and avoid
disabling rules without a written justification.

> **A note on the ruleset below before setting this up:** the assignment names `eslint-config-standard-with-typescript`
> and a `.eslintrc` config file. I checked both against the npm registry before installing anything:
> `eslint-config-standard-with-typescript` is deprecated (npm prints "Please use eslint-config-love, instead" — same
> author, direct successor, same "Standard style + strict TypeScript" philosophy). On top of that, current ESLint (v9+,
> now v10) defaults to flat config (`eslint.config.js`) instead of `.eslintrc`, and `eslint-config-love` only ships a
> flat-config export — it doesn't support `.eslintrc extends` at all. So the literal recipe in the assignment can't be
> followed as written; I used `eslint-config-love` + flat config instead, which is the closest match to the assignment's
> actual intent, just updated for current tooling.
>
> **What was set up:**
>
> - Installed `eslint`, `eslint-config-love`, `eslint-plugin-prettier`, `eslint-config-prettier`, and `prettier` as
>   devDependencies, and added `eslint.config.js` (flat config): `love`'s ruleset scoped to `src/**/*.ts`, plus
>   `eslint-plugin-prettier/recommended` (which also pulls in `eslint-config-prettier` to disable any ESLint formatting
>   rule that would conflict with Prettier) as the last entry so it can override earlier rules.
> - **A real, unrelated compatibility problem turned up during install**: this project's `typescript` devDependency
>   (installed in Task 2) was already on version 7, but `eslint-config-love`'s bundled `@typescript-eslint` tooling caps
>   out below TypeScript 6.1 (`npm ls` reported it as `invalid`). Rather than fight that, I pinned `typescript` down to
>   `~6.0.3` — the newest release the linter's toolchain actually supports, and still a fully current, strict-capable
>   compiler; nothing in this project uses anything TypeScript 7-specific.
> - Extended the existing `.prettierrc.json` (from Playground 1's markdown-formatting setup) rather than replacing it:
>   the assignment's ruleset (`semi`, `singleQuote`, `trailingComma: "es5"`, `tabWidth: 2`, `printWidth: 80`) is now the
>   base config, with an `overrides` entry keeping `proseWrap: "always"` and `printWidth: 120` for `*.md` files only, so
>   the two configs coexist instead of one overwriting the other.
> - Added `npm run lint` (`eslint src`) and `npm run format` (`prettier --write src`) scripts.
>
> **Errors resolved, not disabled** (love is intentionally strict — "safety at the cost of verbosity" — so most of the
> ~110 initial errors were genuine, if pedantic; a sample of the non-mechanical fixes):
>
> - **A real bug-shaped strictness catch**: `loadImage()` in `bears.ts` used a manual
>   `new Promise((resolve, reject) => {...})` around `Image.onload`/`onerror`, which `promise/avoid-new` flagged.
>   Rewrote it around `HTMLImageElement.prototype.decode()`, a native promise-returning API that resolves once the image
>   is decoded and rejects on failure — removing the manual wrapper entirely instead of just suppressing the rule.
>   `search.ts`'s `walk()` used `node.nodeType === 1` plus an unchecked `node as Element` cast, which
>   `@typescript-eslint/no-unsafe-type-assertion` flagged as unsound; switched to `node instanceof Element` (and
>   `instanceof Text` for the other branch), which TypeScript can actually narrow on, removing the cast.
> - **`@typescript-eslint/strict-boolean-expressions`** (the most frequent finding) disallows using a nullable value
>   directly as a condition (`if (!parent)`, `if (!searchKey)`) and requires an explicit comparison
>   (`if (parent === null)`, `if (searchKey === '')`) — this is exactly the distinction between "falsy" and "actually
>   absent" that caused the Task 2 comment-toggle bug category in spirit, just enforced at compile time now instead of
>   by manual review.
> - **`require-unicode-regexp`** required the regex literals in `bears.ts` (wikitext field extraction) and `search.ts`
>   (character-escaping) to declare a Unicode mode. It specifically wants the newer `v` flag over `u`, which has a
>   stricter character-class grammar — e.g. `[.*+?^${}()|[\]\\]` (a well-known "escape all regex metacharacters"
>   pattern) had to become `[.*+?^$\{\}\(\)\|\[\]\\]`, since `v` reserves `{`, `}`, `(`, `)`, `|`, and `[` inside a
>   class for future set-notation syntax. This also required bumping `tsconfig.json`'s `target`/`lib` to `ES2024`, since
>   TypeScript itself only recognizes the `v` flag at that target.
> - **Two disables, both with an inline justification comment** (the only ones in the codebase): `no-console` on the two
>   intentional `console.warn`/`console.error` calls from Task 3's error-handling design — those exist specifically to
>   stay visible for debugging while the user only sees a generic message, so silencing them would undo that decision.
>   And `@typescript-eslint/no-unnecessary-type-parameters` on `dom.ts`'s `requireElement<T>` — the rule's heuristic is
>   that a type parameter used only once should just be inlined, but here it's a deliberate explicit-override generic
>   (the same shape as the DOM's own `querySelector<T>`), which the heuristic can't tell apart from an accidental one.
> - **One config-level tuning, not a disable**: `@typescript-eslint/no-magic-numbers` was set to ignore `0` and `1`
>   project-wide (`eslint.config.js`), since they recur constantly as array-first-element and empty-check literals
>   (`entries.length === 0`, `imageinfo?.[0]`) with no meaning a named constant would add. Every other numeric literal —
>   including the Wikipedia section index — still gets flagged; that one was extracted into
>   `const BEAR_LIST_SECTION = 3`.
>
> Verified: `npm run lint` and `npm run format -- --check` both pass with zero issues, and `npm run build` still
> produces the same bundle shape with no new type errors — confirming the stricter regex flags, `instanceof` narrowing,
> and `decode()`-based image loading didn't change behavior.

**Theory question:** What different problems do a linter, a formatter, and the TypeScript compiler detect? Give one
concrete example for each from this project.

> **Answer:**
>
> A **formatter** (Prettier) only cares about _appearance_ — whitespace, quote style, line-wrapping, trailing commas —
> and rewrites code to a single consistent style without ever asking whether the code is correct. Example: Prettier
> reformatted `search.ts`'s `addEventListener` call from a wide single line into a multi-line call once it exceeded 80
> characters; the code's behavior was identical before and after.
>
> A **linter** (ESLint) checks for _patterns_ that are syntactically valid and often behaviorally correct today, but are
> risky, unclear, or against a team's conventions — things a compiler has no opinion on because they don't affect
> whether the types check out. Example: `@typescript-eslint/strict-boolean-expressions` flagged `if (!parent)` in
> `search.ts`, where `parent: (Node & ParentNode) | null` — the code would have run fine, but a nullable value used as a
> plain boolean silently treats `null` and other falsy-but-different values the same way, which is exactly the kind of
> implicit-coercion bug this project's Task 2 comment-toggle regression grew from.
>
> The **TypeScript compiler** checks something neither tool does: whether the _types_ of values are consistent with how
> they're used, independent of formatting or style. Example: `tsc` is what makes
> `node.replaceWith.apply(node, span.childNodes)` (from Task 2's migration) a compile error — `NodeListOf<ChildNode>`
> doesn't structurally satisfy the array type `Function.prototype.apply` expects for `replaceWith`'s parameters — even
> though ESLint has no rule about `.apply()` and Prettier has no opinion on it at all. Only the compiler reasons about
> the actual shape of the values flowing through the code.
>
> Concretely in this project: Prettier decides how a line of code _looks_, ESLint decides whether a _pattern_ in
> otherwise-valid code is a latent risk, and `tsc` decides whether the code is _type-consistent_ in the first place —
> three independent, non-overlapping checks, which is why all three run in `npm run build` (`tsc && vite build`) and
> `npm run lint`/`npm run format` rather than any one of them replacing the others.

#### Task 4: Provide a consistent command interface

Define the following tasks within `npm scripts`:

- `dev`: starts the development server.
- `build`: runs the typescript compiler and bundles your application - bundling depends on your chosen build tool (e.g.
  Vite, Webpack) but typically bundles multiple files into one, applies optimizations like minification and obfuscation
  and outputs final results to a `dist` or `build` directory.
- `lint`: runs ESLint on all `.js` and `.ts` files in your projects `/src` directory.
- `lint:fix`: runs and also fixes all issues found by ESLint.
- `format`: formats all `.js` and `.ts` files in your projects `/src` directory.
- `format:check`: checks if the files in the `/src` directory are formatted according to Prettier's rules.

The `build`, `lint`, and `format:check` commands must exit with a non-zero status when their checks fail.

> **What was set up:** the `dev`, `build`, and `lint` scripts already existed from Tasks 1–3 (`vite`,
> `tsc && vite build`, `eslint src`); this task added the two missing ones and widened the lint scope slightly:
>
> - `lint:fix`: `eslint src --fix`
> - `format`: `prettier --write src` (already existed from Task 3)
> - `format:check`: `prettier --check src`
> - Widened `eslint.config.js`'s `files` pattern from `src/**/*.ts` to `['src/**/*.ts', 'src/**/*.js']`, matching the
>   assignment's "all `.js` and `.ts` files" wording exactly (there are currently no `.js` files under `src/`, so this
>   has no effect today, but it means one wouldn't silently go unlinted if added later).

**Theory question:** Why are stable, composable commands such as these useful as an interface for developers and CI?
Explain idempotence and identify which of your scripts should be idempotent.

> **Answer:**
>
> A fixed set of command _names_ — `dev`, `build`, `lint`, `lint:fix`, `format`, `format:check` — is a stable interface
> in front of tools that can change underneath it: today `build` means `tsc && vite build`, but if this project ever
> swapped Vite for Webpack, or added a second linter, nobody invoking `npm run build` in a teammate's terminal or in a
> CI YAML file would need to change anything, because the interface didn't change, only its implementation. That's what
> "composable" adds on top: since every script is a small, single-purpose unit with a predictable exit code, a CI
> pipeline (or a pre-commit hook) can chain them — `npm run lint && npm run format:check && npm run build` — and reason
> about failure at the level of "which stage failed" without knowing anything about ESLint's or Prettier's internals.
>
> **Idempotence** means applying an operation more than once has the same effect as applying it once — `f(f(x)) = f(x)`.
> It's a spectrum here, not a single yes/no:
>
> - `lint` and `format:check` are idempotent in the strongest sense: they're read-only, so running either any number of
>   times against unchanged source always produces the same verdict and never alters anything themselves.
> - `build` is idempotent in the sense that matters for CI and deployment: given the same source and dependencies,
>   running it again produces the same output, because Vite/Rollup content-hashes every output filename
>   (`index-DcPurWg7.js`, from the hash of that file's contents) — so an unchanged input always regenerates the exact
>   same `dist/`, which is what makes build caching and reproducible deploys possible at all.
> - `lint:fix` and `format` are the interesting case: they _do_ mutate files, so they're not side-effect-free — but
>   they're still idempotent in the classical sense, because once the code is fixed/formatted, running the command again
>   is a no-op (there's nothing left to change, so nothing changes). This convergence is exactly what makes them safe to
>   wire into an editor's "format on save" or a pre-commit hook: they can run on every save or every commit without ever
>   fighting themselves or producing an ever-growing diff.
>
> `dev` doesn't fit this framing at all — it's a long-running dev server, not an operation that transforms a fixed input
> into an output, so "idempotent" isn't really a meaningful question to ask of it.

#### Task 5: Enforce quality before integration

Configure a pre-commit hook that checks staged code using [husky](https://typicode.github.io/husky/) and
[lint-staged](https://github.com/lint-staged/lint-staged). Configure a continuous-integration workflow that installs
dependencies from the lockfile and runs the non-mutating build, type, lint, and formatting checks for every push or pull
request.

> **What was set up — CI (`.github/workflows/ci.yml`):**
>
> - Triggers on every `push` and `pull_request`, matching the assignment's wording exactly (no branch filter).
> - Four independent jobs (`typecheck`, `lint`, `format`, `build`) rather than one job with four sequential steps: each
>   runs on its own fresh runner, so none block or depend on another passing first. A push shows all four results at
>   once — e.g. a lint failure doesn't hide a separately-broken build behind it — and each job shows up as its own named
>   status check on a pull request (`Type check`, `Lint`, `Check formatting`, `Build`) instead of one combined check.
> - Each job repeats the same `checkout` → `setup-node` → `npm ci` → one check pattern. `setup-node`'s `cache: npm` keys
>   its cache to `package-lock.json`, so the four parallel `npm ci` runs mostly hit that cache instead of re-downloading
>   everything four times — the trade-off for independent, non-blocking jobs on a project this small.
> - `npm ci` (not `npm install`) installs dependencies strictly from `package-lock.json`, per the assignment's
>   requirement and the reasoning from Task 1's theory answer: reproducible builds need the exact resolved dependency
>   tree, not whatever a fresh `npm install` might re-resolve.
> - Each job runs exactly one non-mutating script (`npm run typecheck`/`lint`/`format:check`/`build`) — deliberately the
>   `:check`/read-only scripts from Task 4, never `lint:fix`/`format`, for the reason covered in the theory answer
>   below.
> - Verified by running the exact same four commands locally (each is literally the single command its job runs) — all
>   pass — and separately confirmed (via a scratch file, then deleted) that `lint`, `format:check`, and `build` each
>   exit non-zero on a real violation, so a genuinely broken commit would fail its corresponding job.
>
> **What was set up — pre-commit hook (husky + lint-staged):**
>
> - Installed `husky` and `lint-staged`; `npx husky init` scaffolded `.husky/pre-commit` (its default `npm test` content
>   was replaced with `npx lint-staged`) and added a `"prepare": "husky"` script to `package.json`. That `prepare`
>   script is what matters for anyone else who clones this repo: `git`'s hook path (`core.hooksPath`) is _local_ machine
>   configuration, never committed, so the hook has to reinstall itself automatically whenever someone runs
>   `npm install` — nobody needs to remember a separate manual setup step.
> - `lint-staged` config (in `package.json`): `"src/**/*.{js,ts}": ["eslint --fix", "prettier --write"]` — the same
>   src-only, `.js`/`.ts`-only scope as the `lint`/`format` scripts from Task 4, just applied to the staged subset
>   instead of the whole tree, and allowed to auto-fix (unlike CI) since a human reviews the result before committing.
> - Added `.husky/_` to `.gitignore`: that subdirectory holds husky's auto-generated shim scripts, recreated by
>   `npm install`'s `prepare` step, so it doesn't belong in version control.
> - **Deliberately left type-checking out of the pre-commit hook.** `tsc` reasons about the whole project's type graph
>   at once — there's no meaningful way to "type-check only the staged files" the way `eslint --fix`/`prettier --write`
>   can operate file-by-file, since a change to one file's types can break another file that wasn't even touched. That
>   check stays exclusively in CI, where it always runs against the complete, real state of the branch.
> - **Verified by running `npx lint-staged` directly** — exactly what `.husky/pre-commit` invokes — against the staged
>   `src/*.ts` files: it found all 6, ran `eslint --fix` then `prettier --write`, and re-staged the results (everything
>   was already clean, so nothing actually changed). Also confirmed `git config core.hooksPath` resolves to `.husky/_`,
>   proving the hook is wired up locally, not just present as a file.
>
> **To confirm the hook actually rejects a bad commit** rather than just taking that on faith, revert one of the
> non-auto-fixable findings from Task 3 — for example, change `search.ts`'s `if (parent === null) return;` back to
> `if (!parent) return;` — stage it, and run `git commit`. `eslint --fix` cannot silently repair a
> `@typescript-eslint/strict-boolean-expressions` violation (deciding the _correct_ null check is a human judgment call,
> not a mechanical rewrite), so `lint-staged` will fail and husky will abort the commit before it's created. A
> magic-number or `no-console` violation would behave the same way; anything Prettier-only (spacing, quotes) would
> instead get silently fixed and staged, which is the intended, non-blocking case.

**Theory question:** Compare a local pre-commit hook with a CI quality gate. Why is CI still necessary when hooks are
configured, and why should CI use non-mutating checks rather than automatically rewriting source files?

> **Answer:**
>
> A pre-commit hook runs on _one developer's machine_, against only the files _they staged_, using whatever tool
> versions happen to be installed locally — and it's optional in a way CI isn't: it can be skipped outright
> (`git commit --no-verify`), it was never installed if someone forgets to run `npm install` after cloning, and
> `core.hooksPath` is local git configuration that was never part of the repository to begin with (only the
> `.husky/pre-commit` file and the `prepare` script that reinstalls it are committed). A CI quality gate runs on a
> clean, neutral machine for _every_ push and pull request, against the _complete_ state of the branch rather than a
> staged subset, installing dependencies from the exact resolved lockfile via `npm ci`. That's why CI is still necessary
> even with the hook configured: the hook is a fast, convenient, and skippable first line of defense; CI is the one
> check that cannot be bypassed, forgotten, or drift out of sync with what the repository actually declares.
>
> The hook is allowed to mutate files (`eslint --fix`, `prettier --write`) because a human is sitting right there to
> review the diff before committing it. CI must not do the equivalent, for two reasons this project's own scripts make
> concrete. First, a CI job that "fixed" code and pushed the result back would need write access to the branch and would
> create commits nobody authored or reviewed — the opposite of what a quality gate is for. Second, and more
> fundamentally: CI's job is to answer _"does this branch already meet the bar?"_, not _"can I make it meet the bar?"_.
> That's exactly why `format:check` exists as a separate script from `format`, and why CI runs `lint`/`format:check`
> instead of `lint:fix`/`format` — a mutating check would silently paper over the fact that a contributor's local hook
> either didn't run or was skipped, and a genuinely non-compliant commit would still end up merged. The non-mutating
> version is what actually verifies the work was done, rather than doing it on the gate's behalf.

**ESLint Configurations**

Use ESLint configs [standard-with-typescript](https://www.npmjs.com/package/eslint-config-standard-with-typescript) and
[TypeScript ESLint Plugin](https://www.npmjs.com/package/@typescript-eslint/eslint-plugin). Your `.eslintrc` file should
have the following extensions:

```.eslintrc.yml
...
extends:
  - standard-with-typescript
  - plugin:@typescript-eslint/recommended
  - plugin:prettier/recommended
  - prettier
...
```

**Prettier Configurations**

Apply the following ruleset for Prettier:

```.prettierrc
{
  "semi": true,
  "singleQuote": true,
  "trailingComma": "es5",
  "tabWidth": 2,
  "printWidth": 80
}
```

## 3. Migrate to a Frontend Framework

In this playground you will migrate your application to React with TypeScript while retaining the build and quality
pipeline from Playground 2.

### Tasks

#### Task 1: Establish the React application

Add React (or another framework of your choice) to the existing Vite and TypeScript project and migrate the page entry
point to a React root. Preserve the build, linting, formatting, and CI setup from Playground 2, adapting scripts and
configuration where necessary.

> **What was set up (Angular instead of React):**
>
> - Added Angular 22 (`@angular/core`, `common`, `compiler`, `platform-browser`, `router`, `forms`) plus the Angular CLI
>   builder `@angular/build`. Its dev server _is_ Vite (and production builds use esbuild), so the direct `vite`
>   devDependency was removed rather than run side by side. Angular 22 supports TypeScript 6.0, so the `~6.0.3` pin from
>   Playground 2 stays.
> - Angular file conventions: `index.html` → `src/index.html` (now only contains `<app-root>`), `style.css` →
>   `src/styles.css` (the old inline `<style>` rules moved there too), `media/` → `public/media/`. Build config lives in
>   `angular.json`. `src/main.ts` calls `bootstrapApplication(App, appConfig)`, and from then on Angular owns everything
>   inside `<app-root>`. The app is zoneless (Angular's default) and every component uses `OnPush` with signals.
> - `tsconfig.json` keeps the strict options and adds Angular's `strictTemplates`, so templates are type-checked as
>   well.
> - Same script names as before: `dev` = `ng serve`, `build` = `ng build`, `typecheck` = `ngc -p tsconfig.json` (unlike
>   plain `tsc`, this also type-checks templates), and `lint`/`lint:fix`/`format`/`format:check` are unchanged.
> - ESLint keeps `eslint-config-love` for TypeScript and adds `angular-eslint` (component rules plus template and
>   template-accessibility rules for `.html` files and inline templates). Prettier formats `src/**/*.html` with its
>   `angular` parser, because the plain HTML parser doesn't understand `@if`/`@for`. lint-staged now covers `.html` too.
>   The CI workflow needed no changes, since it only calls the script names.

**Theory question:** Contrast imperative DOM updates with React's declarative model. What happens during React's render,
reconciliation, and commit phases, and why should code outside React not modify DOM nodes owned by the React root? If
you chose not to use React, answer the same questions in the context of your chosen framework.

#### Task 2: Design the component tree

Decompose the interface into components organised by feature. Use props where appropriate, keep rendering pure, and
render bear collections with stable keys.

> **Component tree** (`src/app/`, by feature, standalone components with signal `input()`/`output()`):
>
> ```text
> App (shell: header, nav + SearchForm, <router-outlet>, sidebar, footer)
> ├── article/ArticlePage            route "/"
> │   ├── comments/CommentSection
> │   │   ├── CommentForm
> │   │   └── CommentList
> │   └── bears/BearList → BearCard (track bear.id)
> ├── bears/BearDetailPage           route "/bears/:id" → BearCard
> └── not-found/NotFoundPage         route "**"
> search/Highlight is used throughout for highlightable text
> ```
>
> Domain and API code (`bears/bear.ts`, `bears/wiki-api.ts`) has no Angular dependency. Rendering is pure: templates
> only read inputs, signals, and `computed` values. Bears are tracked by `id`, a slug of the Wikipedia article title
> (for example `giant-panda`), and comments by an id assigned when they are created. List position is never used as a
> key.

**Theory question:** Explain how component boundaries and typed props act as contracts. What makes a key stable, why
does React need keys during reconciliation, and why is an array index unsuitable when list entries can change order?

#### Task 3: Model state and interaction

Implement the comment toggle, comment form, and search behavior with React events and state. Use controlled inputs,
immutable updates, and derived values rather than duplicate state. Lift state only to the closest common owner that
needs it.

> **State and interaction:**
>
> - **Comment toggle:** `CommentSection` holds a `visible` signal. The button label and `aria-expanded` are both derived
>   from it.
> - **Comment form:** `CommentForm` owns only the draft, as controlled inputs (`[(ngModel)]` bound to signals).
>   `canSubmit` is a `computed` that requires both fields to be non-empty after trimming. A valid comment is passed up
>   with an `output()`. The comment list itself is lifted to `CommentSection`, the closest common owner of the form and
>   the list, and is updated immutably (`update(list => [...list, comment])`).
> - **Search:** the submitted query is stored in the URL as `?q=`, which is the single source of truth. `SearchForm`
>   keeps an editable draft (`linkedSignal`) that resets when the URL changes, for example on back/forward navigation.
>   The old DOM-walking highlighter is gone. Text inside `<article>` is rendered through `<app-highlight>`, which
>   derives matched and unmatched segments from the text and the query. Nothing outside `<article>` is highlighted, and
>   no code modifies DOM that Angular owns.

**Theory question:** Distinguish props, stored state, and derived values. Explain why direct mutation can produce
incorrect React behavior and when lifting state is preferable to introducing context.

#### Task 4: Load and represent remote data

Load and validate the bear data within the React application. Represent loading, success, empty, and error states
explicitly; prevent stale requests from overwriting newer results; and retain the image fallback behavior from
Playground 1.

> **Remote data:**
>
> - The root service `BearData` loads bears with Angular's `resource()`. The API layer validates every response from
>   `unknown` (same approach as Playground 2), and every request takes an `AbortSignal`. `state` is an explicit union:
>   `loading | error | empty | success`. `BearList` renders each case and offers a retry button on `error`.
> - Stale results: `resource()` aborts the in-flight request when it is reloaded, when its parameters change, or when
>   its owner is destroyed, and it discards superseded results. `BearDetailPage` loads the Wikipedia introduction with a
>   resource keyed by the bear. Leaving the page, or switching to another bear, cancels the old request. A cancelled
>   image lookup is passed on as a cancellation instead of being turned into a placeholder.
> - Image fallback: if the API has no image, the placeholder SVG is used. If the browser fails to load the image URL,
>   `BearCard`'s `(error)` handler switches to the placeholder.
> - The range is now actually extracted from the wikitext, replacing the old `TODO`.

**Theory question:** Why is fetching data a synchronization with an external system rather than part of pure rendering?
Explain how cleanup or cancellation prevents race conditions when a component unmounts or a request becomes irrelevant.

#### Task 5: Add client-side routing and verify the migration

Add at least a list route and a bear-detail route using a stable bear identifier as a route parameter. Use query
parameters for optional search/filter view state where appropriate. Verify that every requirement from Playground 1
still works and that all Playground 2 quality commands pass.

> **Routing** (`app.routes.ts`, `provideRouter(routes, withComponentInputBinding())`):
>
> - `/`: the article with the bear list. `/bears/:id` (lazy-loaded): the bear card plus its Wikipedia introduction.
>   `**`: not-found page. Unknown bear ids show a message.
> - `?q=` is optional view state. It is bound straight into the page's `q` input and kept when moving between list and
>   detail (`queryParamsHandling="preserve"`).
>
> **Verified:** `npm run typecheck`, `lint`, `format:check`, and `build` all pass. A headless-Chrome run against
> `npm run dev` confirmed:
>
> - all 8 bears appear in Wikipedia order with no duplicates, each with name, scientific name, range, and image
> - the image falls back to the placeholder when it fails to load
> - the comment toggle works, and empty or whitespace-only comments are rejected
> - comments append, and the form clears afterwards
> - search highlights case-insensitively and only inside `<article>`
> - links to the detail page work and keep `?q=`
> - leaving a detail page cancels its pending request
> - back navigation restores the search box
> - there are no console errors

**Theory question:** Distinguish client-side rendering, a single-page application, and client-side routing. Compare
route parameters with query parameters, and describe one benefit and one cost of the SPA architecture used here.

## 4. HTTP, API Design and the BFF

The bear app gets its own backend: a Fastify API (`apps/api`) acts as a Backend for Frontend for the Angular app
(`apps/web`). It owns all Wikipedia access, stores comments, and speaks one error format.

**Run it**

| Command                                                          | What it does                                                                                     |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `npm ci`                                                         | install both workspaces from the single root lockfile                                            |
| `npm run dev`                                                    | API on `:3000` (`tsx watch`) + web on `:4200` (`ng serve`), both with hot reload; `/api` proxied |
| `docker compose up --build`                                      | API on `:3000`, web (nginx) on `:8080`                                                           |
| `npm run lint` / `typecheck` / `format:check` / `test` / `build` | the quality commands, run for every workspace                                                    |

Optional: copy `.env.example` to `.env` (gitignored) and put your contact details into `USER_AGENT`.

### Tasks

#### Task 1: Set up the API workspace

npm workspaces `apps/web` and `apps/api` (Fastify, TypeScript strict, ESM); `GET /health` returns JSON with status,
version and uptime; Dockerfile for both apps and `compose.yaml`; `npm run dev` with hot reload and an `/api` proxy;
ESLint, Prettier, Husky and CI extended to both workspaces.

**Theory question:** Node's event loop: why does one slow synchronous operation delay every request? What is a health
endpoint for, and who calls it?

> **Answer:**
>
> Node runs all JavaScript on one thread. The event loop takes the next callback only when the current one is finished.
> While I/O (sockets, files, `fetch`) waits in the background, a synchronous operation (a large `JSON.parse`, a
> CPU-heavy loop, `readFileSync`) blocks the thread. No other request is handled during that time, not even `/health`.
> Slow work therefore has to stay asynchronous or move to a worker thread.
>
> A health endpoint tells a machine whether the process is alive and able to answer. It is called by orchestrators and
> load balancers (Docker or Kubernetes probes, which restart the container or take it out of rotation) and by uptime
> monitors. It is kept cheap and does not call Wikipedia, so a slow upstream does not mark the API as dead.

#### Task 2: Move the Wikipedia call behind a BFF

`GET /api/bears` and `GET /api/bears/:id`, fetched and parsed server-side; descriptive `User-Agent` and a timeout on the
upstream call; normalised, typed `Bear` (id = stable slug of the binomial name), validated with zod; upstream failure
gives 502 or 504, never an empty list; the browser no longer talks to Wikipedia.

**Theory question:** What is a BFF, and what moves from the browser to the server? Why is an empty 200 on upstream
failure worse than a 502?

> **Answer:**
>
> A Backend for Frontend is a small server that belongs to one frontend and gives it exactly the API it needs. Here, the
> Wikipedia URL, the `User-Agent`, the timeout, parsing the HTML table into `Bear` objects and validating it with zod
> all moved from the browser to `apps/api`. The browser only calls `/api/bears`. It is smaller, cannot break when
> Wikipedia changes its markup, and does not need CORS for a third party.
>
> An empty `200` is a lie. It says "there are no bears", so the UI shows an empty list, a cache may store it, and
> monitoring sees success. A `502` says "the data source failed". The UI can show an error with "Try again", clients and
> caches know not to trust it, and the error rate shows up in the logs.

#### Task 3: Design the comments API

`GET` and `POST /api/bears/:id/comments`, `DELETE /api/comments/:commentId`; POST answers 201 Created with `Location`,
DELETE answers 204 No Content; zod validation (400 for invalid input, 404 for unknown bears or comments); in-memory
storage (a `Map`); the comment section of the web app is connected.

**Theory question:** Safe, idempotent, cacheable methods. Why POST for creating, why must DELETE be idempotent, what
happens when a client retries a POST?

> **Answer:**
>
> - **Safe** methods (`GET`, `HEAD`, `OPTIONS`) do not change server state.
> - **Idempotent** methods (the safe ones plus `PUT` and `DELETE`) leave the same state whether they are sent once or
>   several times.
> - **Cacheable** responses are mainly those to `GET` and `HEAD`.
>
> `POST` creates because the server decides the new resource's id and URI, which it returns in `Location`, and each call
> is meant to create something new. `DELETE` must be idempotent so that a client or proxy can safely retry it after a
> timeout. A second `DELETE` returns `404` here, but the state is the same: the comment is gone. A retried `POST`
> creates a duplicate comment, because the server cannot tell a retry from a new request. Avoiding that needs an
> `Idempotency-Key` header that the server remembers.

#### Task 4: One error format for everything

Typed error classes and one Fastify error handler rendering RFC 9457 `application/problem+json`; 400 with an `errors`
array, 404, 502 or 504, and 500 without stack trace or internals; request id `x-request-id` (generated or taken over) in
the response, the log line and `instance`; the frontend parses problem responses and shows `detail`.

**Theory question:** Why exactly one error contract? Which information must never leave the server, and how do request
ids connect a complaint to a log line?

> **Answer:**
>
> With one contract, a client needs exactly one error parser. The web app's `ApiError` handles a 400, a 404 and a 502
> the same way, whether the error came from a route, from Fastify or from the not-found handler. The `type` URI says
> what happened and `detail` says it in words.
>
> Stack traces, exception messages, file paths, upstream URLs and hostnames, SQL and configuration must never leave the
> server. They help attackers and mean nothing to users. A 5xx therefore has fixed text, and the details stay in the
> log.
>
> Every request gets an id, which goes out in `x-request-id` and in `instance`, and into every log line as `reqId`. The
> UI shows it as "(reference: …)". When someone reports an error with that reference, searching the log for it finds the
> exact request and its stack trace.

#### Task 5: CORS and the API contract

CORS with an exact origin allow-list for a cross-origin frontend; an OpenAPI 3.1 document generated from the zod route
schemas, including the Problem Details responses, served with Swagger UI.

**Theory question:** Who enforces CORS? Simple vs preflighted requests? Why no `*` with credentials, and why does a BFF
make most CORS problems disappear?

> **Answer:**
>
> The browser enforces CORS, not the server. The server only sends `Access-Control-*` headers. curl ignores them, and
> the server answers an unknown origin anyway, as the demo above shows. The browser then decides whether page JavaScript
> may read the response. CORS protects users' browsers; it is not access control for the API.
>
> A **simple** request (`GET`, `HEAD` or `POST`, only safelisted headers, and a body type such as `text/plain` or form
> data) is sent directly; only reading the response is checked. Anything else, such as `DELETE`, a JSON `POST` or a
> custom header, first needs a **preflight**: an `OPTIONS` request asking whether the method and headers are allowed.
> `maxAge` caches that answer.
>
> With credentials (cookies), a `*` would let any website send requests in the user's name and read the answers.
> Browsers therefore reject `*` together with credentials, and the server must name the exact origin.
>
> A BFF is normally served from the same origin as the frontend (nginx or the dev proxy sends `/api` to it). Same origin
> means no CORS at all, and the call to the third party (Wikipedia) happens server to server, where CORS does not apply.

## 5. Persistence and Data Modelling

The API stores bears and comments in PostgreSQL 18 (compose service `db`), accessed with Drizzle ORM. Bears are seeded
once from Wikipedia; requests never call Wikipedia anymore.

**Run it**

| Command                                                          | What it does                                                                   |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `docker compose up --build`                                      | db, api (applies migrations on start), one-shot `seed` service, web on `:8080` |
| `docker compose up -d db` then `npm run db:migrate`              | apply the migrations in `apps/api/drizzle/` to the local database              |
| `npm run db:seed`                                                | upsert the bears from Wikipedia (run again to refresh)                         |
| `npm run dev`                                                    | API + web with hot reload against the compose database                         |
| `npm run db:generate -- --name <name>`                           | generate a new SQL migration from `src/db/schema.ts`                           |
| `npm run db:seed:comments`                                       | insert 100,000 comments (Task 4)                                               |
| `npm run db:explain`                                             | print the comment query plan with and without the index (Task 4)               |
| `REPORT_MODE=naive docker compose up -d api`, `npm run db:storm` | lost-update demo; without `REPORT_MODE` the fixed version runs (Task 5)        |

`npm test` needs no database (in-memory repositories). With
`TEST_DATABASE_URL=postgres://bears:bears@localhost:5432/bears_test` (after `CREATE DATABASE bears_test`) the repository
contract tests also run against PostgreSQL.

### Tasks

#### Task 1: Add PostgreSQL to the stack

`db` service in `compose.yaml` (PostgreSQL 18, named volume, healthcheck), the API starts only when `db` is healthy;
`DATABASE_URL` from the environment, validated with zod; one `pg.Pool`; `GET /health/ready` returns 200 only if
`SELECT 1` succeeds, otherwise a 503 Problem; `/health` stays a pure liveness check.

**Theory question:** Liveness versus readiness: who uses each, and what goes wrong if the readiness check includes too
many dependencies? Why is a pool necessary, and what limits its size?

> **Answer:**
>
> Liveness (`/health`) answers "is the process alive?"; the orchestrator restarts the container when it fails. Readiness
> (`/health/ready`) answers "can it serve requests now?"; load balancers stop sending traffic until it passes. If
> readiness checks too much (Wikipedia, other services), one slow dependency takes every instance out of rotation at
> once, although most endpoints would still work. Ours checks only the database, which every request needs.
>
> Opening a connection costs a TCP and TLS handshake, authentication and a server process. A pool keeps a few
> connections open and lends them out. Its size is limited by the database's `max_connections`, shared by all API
> instances, and by the database's CPU and memory; more connections than cores mostly add waiting. We use 10.

#### Task 2: Model bears and comments, first migration

Drizzle schema for `bears` (slug id, name, binomial, image_url, range, fetched_at, plus `intro` so the detail page needs
no Wikipedia call) and `comments` (uuid id, bear_id FK `ON DELETE CASCADE`, author, text, created_at, CHECK constraints
for the lengths); SQL migration generated with drizzle-kit; `npm run db:seed` fetches the bears through the Playground 4
Wikipedia code and upserts them; `GET /api/bears` reads from the database.

**Theory question:** Why migrations instead of creating tables from code at startup? What does forward-only mean, and
what goes wrong when two branches both create migration 0003? Natural versus surrogate key: when is which appropriate?

> **Answer:**
>
> Migrations are versioned SQL files in the repository, applied in order and recorded in `drizzle.__drizzle_migrations`.
> Every database goes through the same reviewed steps, and existing data is changed deliberately. "Create tables at
> startup" cannot alter a table that already holds data.
>
> Forward-only: an applied migration is never edited or undone; a mistake is fixed with a new migration. If two branches
> both add `0003`, the files and journal entries collide on merge, and a database that already ran one branch's `0003`
> will not run the other. One branch has to regenerate its migration as `0004`.
>
> A natural key comes from the data and is stable and meaningful, like the bear slug from the binomial name. A surrogate
> key (the comment's `uuidv7()`) is used when nothing in the data is unique and stable, as with comments.

#### Task 3: Introduce a repository layer

`BearRepository` and `CommentRepository` as TypeScript interfaces with a Drizzle and an in-memory implementation;
services receive the repositories through `buildApp` options and are registered as Fastify decorators; routes contain no
SQL or ORM calls; comments survive an API restart; the tests use the in-memory repositories.

**Theory question:** What does the repository hide, and what does it cost? Explain the N+1 problem using "comments for
all bears" and show how your repository avoids it.

> **Answer:**
>
> The repository hides how data is stored: SQL, Drizzle, Postgres error codes (a foreign-key violation becomes a 404)
> and row-to-object mapping. Services and tests only see methods like `listByBear`. The cost is another layer, and
> database features (row locks, transactions) have to be added to the interface explicitly.
>
> N+1: load all bears (1 query), then call `listByBear` for each bear (N queries). With 8 bears that is 9 round trips,
> growing with the data. Our API never loops over bears; one page of comments is one query. If "comments for all bears"
> were needed, it would be one method doing one query (`WHERE bear_id IN (…)` or a join) instead of a loop.

#### Task 4: Pagination, filtering and one measured index

`GET /api/bears/:id/comments` is cursor-paginated (`limit`, `cursor` from `created_at` and `id`, response contains
`nextCursor`), newest first; `?q=` on `GET /api/bears` filters by name; a script seeds 100,000 comments; the index on
`(bear_id, created_at, id)` lives in migration `0001`; the web app loads more comments with a button.

Query (first page for one bear, as the repository runs it):
`SELECT * FROM comments WHERE bear_id = 'ursus-arctos' ORDER BY created_at DESC, id DESC LIMIT 21` (100,000 comments,
12,501 for this bear; `npm run db:explain`)

With the index `comments_bear_created_idx`: **0.101 ms**

```
Limit  (cost=0.42..10.33 rows=21 width=67) (actual time=0.051..0.062 rows=21.00 loops=1)
  Buffers: shared hit=6
  ->  Index Scan Backward using comments_bear_created_idx on comments  (cost=0.42..5821.12 rows=12333 width=67) (actual time=0.050..0.059 rows=21.00 loops=1)
        Index Cond: (bear_id = 'ursus-arctos'::text)
        Index Searches: 1
        Buffers: shared hit=6
Planning:
  Buffers: shared hit=133 read=1
Planning Time: 0.526 ms
Execution Time: 0.101 ms
```

Without the index (dropped in a transaction that is rolled back): **13.037 ms**

```
Limit  (cost=2817.53..2817.58 rows=21 width=67) (actual time=13.012..13.016 rows=21.00 loops=1)
  Buffers: shared hit=1241
  ->  Sort  (cost=2817.53..2848.36 rows=12333 width=67) (actual time=13.010..13.012 rows=21.00 loops=1)
        Sort Key: created_at DESC, id DESC
        Sort Method: top-N heapsort  Memory: 27kB
        Buffers: shared hit=1241
        ->  Seq Scan on comments  (cost=0.00..2485.01 rows=12333 width=67) (actual time=0.011..11.674 rows=12501.00 loops=1)
              Filter: (bear_id = 'ursus-arctos'::text)
              Rows Removed by Filter: 87500
              Buffers: shared hit=1235
Planning:
  Buffers: shared hit=4
Planning Time: 0.099 ms
Execution Time: 13.037 ms
```

With the index, PostgreSQL walks the index backwards from the newest entry of this bear and stops after 21 rows (6 pages
read). Without it, it reads the whole table, throws away 87,500 rows and sorts 12,501 to keep 21 (1,241 pages): about
130 times slower.

**Theory question:** Why does offset pagination get slower and skip or repeat rows, and how does a cursor avoid that?
What is a B-tree index, why does the column order in a composite index matter, and why may PostgreSQL ignore an index on
a small table?

> **Answer:**
>
> `OFFSET 10000` still reads and throws away 10,000 rows, so later pages get slower. And if a comment is added or
> deleted between two requests, everything shifts by one: a row repeats or is skipped. A cursor says "continue after
> `(created_at, id)` of the last row I saw". The index jumps straight there, and new rows do not move it. `id` breaks
> ties when two comments share a millisecond.
>
> A B-tree is a balanced, sorted tree; finding a key or a start point is a few page reads, and the leaves can be read in
> order in both directions. A composite index is sorted by the first column, then the second within it.
> `(bear_id, created_at, id)` serves "one bear, newest first"; `(created_at, bear_id)` could not jump to one bear.
>
> On a small table, all rows fit in a few pages. Reading them in one go is cheaper than going through the index and then
> to the table, so the planner chooses a sequential scan.

#### Task 5: Transactions and the lost update

`POST /api/comments/:id/report` increments `report_count`; at three reports the comment is hidden (`hidden_at`) and
disappears from lists. First the naive version (read, increment in TypeScript, write), then the fix: the service opens a
transaction and reads the row with `SELECT … FOR UPDATE`. `npm run db:storm` sends 50 concurrent reports and prints the
final count. `REPORT_MODE=naive` switches back to the naive version.

| 50 concurrent reports | Run 1 | Run 2 | Run 3 |
| --------------------- | ----- | ----- | ----- |
| naive                 | 2     | 4     | 3     |
| `SELECT … FOR UPDATE` | 50    | 50    | 50    |

Lost update: many requests read `report_count = 0` before any of them writes. Each computes `0 + 1` and writes `1`, so
the increments overwrite each other. In run 1 only 2 of 50 reports survived and the comment was never hidden. With
`FOR UPDATE`, the second request waits at the read until the first one commits, then reads the new value. The
transaction boundary is in `comment-service.ts`; the repository only offers `transaction`, the row lock and `update`.

**Theory question:** Explain ACID and the lost-update anomaly. What does PostgreSQL's default isolation level (read
committed) guarantee, and what not? Compare pessimistic locking, atomic updates and optimistic concurrency with a
version column.

> **Answer:**
>
> ACID: **atomic** (all statements of a transaction or none), **consistent** (constraints hold afterwards), **isolated**
> (concurrent transactions do not see each other's unfinished work), **durable** (committed data survives a crash). A
> lost update happens when two transactions read the same value and both write a result based on it; the second write
> silently overwrites the first.
>
> Read committed guarantees that every statement only sees committed data. It does not keep a read stable until your
> write, so read-then-write in two statements still loses updates, as the naive version shows.
>
> - **Pessimistic locking** (`SELECT … FOR UPDATE`): others wait; simple and correct, but concurrent writers queue.
> - **Atomic update** (`UPDATE … SET report_count = report_count + 1 … RETURNING`): one statement, no lost update, the
>   fastest, but only for logic that fits into SQL.
> - **Optimistic** (`version` column, `UPDATE … WHERE version = $read`): no locks; on conflict 0 rows change and the
>   client retries. Good when conflicts are rare, bad under a storm like this.

---

## 6. Authentication, Authorisation and Web Security

Users register and log in; the API keeps a server-side session in PostgreSQL and sends only a random id in an HttpOnly
cookie (`sid`). Only logged-in users comment; only the author or a moderator deletes. The API sends security headers,
rate-limits login and register, and reads its secrets only from the environment.

**Run it**

| Command                                                       | What it does                                                            |
| ------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `cp .env.example .env`, then set `SESSION_SECRET` (32+ chars) | required first: compose refuses to start without `SESSION_SECRET`       |
| and `SEED_MODERATOR_PASSWORD` (12+ chars)                     | the `seed` service creates `moderator@bears.example` with this password |
| `docker compose up --build`                                   | db, api (migrations on start), seed (bears + moderator), web on `:8080` |
| `npm run dev`                                                 | API + web with hot reload against the compose database (reads `.env`)   |
| `npm run demo:matrix` (bash, `SEED_MODERATOR_PASSWORD` set)   | curl matrix for `DELETE /api/comments/:id` (Task 3)                     |
| `npm run attack:login`                                        | 15 wrong logins against `:3000`: 401 ten times, then 429 (Task 4)       |
| `npm test -w apps/api -- attacks`                             | the attack test (Task 5)                                                |

New endpoints: `POST /api/auth/register` (201), `POST /api/auth/login` (200 + cookie), `POST /api/auth/logout` (204),
`GET /api/auth/me` (200 or 401). `POST /api/bears/:id/comments` now needs a login and takes only `{ "text": … }`.

### Tasks

#### Task 1: Users and password storage

`users` table via migration (`id` uuid, `email` UNIQUE, `password_hash`, `role` `'user' | 'moderator'` with a CHECK,
`created_at`). `POST /api/auth/register` validates with zod: e-mail trimmed and lower-cased, then `z.email()`; password
`min(12).max(128)`, no composition rules; `.strict()`, so a `role` in the body is a 400. The password is hashed with
argon2id (`m=64 MiB, t=3, p=4`, RFC 9106) and only the PHC string is stored. A duplicate e-mail is a 409 Problem, raised
from the UNIQUE constraint (no SELECT before the INSERT, so no race).

```
$ psql -c "SELECT email, password_hash FROM users"
 ada@example.org | $argon2id$v=19$m=65536,t=3,p=4$93bE0fVjQ…
```

**Theory question:** Why hash instead of encrypt, what do salt and work factor do, and why is a deliberately slow hash a
feature? Why does NIST SP 800-63B prefer length over composition rules? What is the trade-off between a clear 409 and
user enumeration?

> **Answer:**
>
> Encryption can be reversed by anyone who has the key, and the key sits on the same server as the database. A hash is
> one-way: the server only needs to check a password again, never to read it back, so a stolen database contains no
> passwords. The **salt** is random per password and stored with the hash: the same password gives different hashes, so
> precomputed (rainbow) tables are useless and every hash has to be attacked on its own. The **work factor** (time and,
> for argon2id, memory) makes each guess expensive. Slow is a feature because of the asymmetry: a login costs us one
> hash per login, about 100 ms; an attacker with a dump needs billions of guesses. With SHA-256 a GPU does billions per
> second, with argon2id at 64 MiB a few dozen, and memory-hardness takes away most of the GPU advantage.
>
> NIST prefers length because composition rules make people predictable (`Password1!`) without adding much entropy,
> while a long passphrase is both strong and memorable. Rules also block password managers and lead to written-down
> passwords. So: at least 12 here (15 is NIST's minimum for single-factor), no composition rules, a blocklist in a real
> system.
>
> A clear 409 tells a legitimate user what is wrong ("already registered, log in instead"), but it also lets anyone test
> whether an e-mail address has an account (enumeration). The alternative is a neutral "check your inbox" and an e-mail
> in both cases, which needs e-mail sending. We accept the 409 and limit the damage with the register rate limit (Task
> 4); login itself does not leak (same 401 and same timing for unknown e-mail and wrong password).

#### Task 2: Login and session, with a written decision

`POST /api/auth/login` verifies the password, calls `session.regenerate()` (a new session generation, so an old or
planted cookie no longer matches: no session fixation) and stores `userId` in the session. `@fastify/session` keeps the
session in the `sessions` table (`PgSessionStore`: `sid`, `sess` jsonb, `expire`). Cookie: `sid`, `HttpOnly`,
`SameSite=Lax`, `Path=/`, 8 h idle timeout (rolling: every request with the cookie extends it), `Secure` when
`NODE_ENV=production`. `requireAuth` (preHandler) turns the cookie into `req.user`, otherwise 401. Logout destroys the
session row and clears the cookie. The web app shows "Logged in as …" and a logout button.

```
login          → 200, set-cookie: sid=…; Path=/; Expires=…; HttpOnly; SameSite=Lax
GET /me        → 200 {"email":"ada@example.org","role":"user",…}      (sessions: 1 row)
logout         → 204                                                   (sessions: 0 rows)
GET /me (same) → 401 Problem …/unauthenticated
```

**ADR 1: Server-side sessions instead of JWT**

- **Context:** The browser app talks only to its own API (BFF, same origin through the proxy). Logout must work at once,
  and the browser must not hold a readable credential.
- **Options:** (1) session id in an HttpOnly cookie, session in PostgreSQL; (2) JWT in an HttpOnly cookie with short
  expiry, refresh and a blocklist; (3) JWT in `localStorage`.
- **Decision:** Option 1, with `@fastify/session` and a small PostgreSQL store.
- **Consequences:** Logout, "log out everywhere" and a role change take effect immediately (a DELETE). Every request
  with the cookie costs a few indexed queries (session, user, and the rolling expiry update). The cookie is small
  (random id, signed). We need a cleanup job for expired rows (later playground). `Secure` needs TLS: over plain http
  `@fastify/session` does not save the session at all, so compose runs with `NODE_ENV=development`. Production needs a
  TLS proxy **and** Fastify's `trustProxy` set to that proxy, otherwise the API still sees http (and every user gets the
  proxy's IP). Option 3 is ruled out: any XSS could read and exfiltrate the token.

**Theory question:** Compare session cookies and JWTs regarding revocation, statelessness, size and storage in the
browser. What does an XSS attacker get in each case, and how does SameSite relate to CSRF?

> **Answer:**
>
> |                 | Session cookie                      | JWT                                                                                                         |
> | --------------- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------- |
> | Revocation      | delete the row, effective at once   | valid until `exp`; needs a blocklist (state again) or short lifetimes + refresh                             |
> | Statelessness   | server needs a store                | verify with the key only; but rate limits, revocation and audit still need state                            |
> | Size            | ~100 bytes (an id)                  | 600 bytes to several KB on every request, cookies max 4 KB                                                  |
> | Browser storage | HttpOnly cookie, not readable by JS | `localStorage` (readable by JS), memory (lost on reload) or an HttpOnly cookie (then it is a session again) |
>
> XSS with a token in `localStorage`: the script reads it and sends it away; the attacker uses it from anywhere until it
> expires. XSS with an HttpOnly cookie: the script cannot read the cookie, but it can send requests as the user while
> the tab is open. Neither is XSS-proof; the HttpOnly cookie limits the damage to the session and the open tab.
>
> CSRF is the other side of cookies: a foreign page makes the browser send a request, and the browser attaches the
> cookie by itself. `SameSite=Lax` stops the cookie on cross-site POST/DELETE (only top-level GET navigations carry it),
> so a forged form post arrives without a session and gets 401. It is the baseline, not the whole answer: we also never
> change state on GET, accept only JSON bodies (a form cannot send `application/json`, and a cross-site `fetch` with it
> needs a preflight that our CORS allow-list rejects), and a form-encoded body is a 415.

#### Task 3: Authorisation for comments

Migration `0004`: `comments.author_id` (FK to `users`, `ON DELETE SET NULL`). Comments from before login keep
`author_id = NULL`; only moderators can delete them. Creating requires a login (401); the server takes the author from
the session (`author` = e-mail before the `@`), never from the body. The rule lives in one pure function,
`src/auth/policy.ts` (`can(actor, action, subject)`), applied by one preHandler factory, `authorize(action, load)`,
after `requireAuth`. The repository repeats the ownership rule inside the statement:
`DELETE FROM comments WHERE id = $1 AND author_id = $2` (no author condition for moderators). The seed creates
`moderator@bears.example`. The UI shows the delete button only for the author or a moderator.

```
$ npm run demo:matrix
anonymous  → 401
author     → 204
other user → 403
moderator  → 204
```

**Theory question:** Authentication versus authorisation, 401 versus 403. Explain RBAC and ownership checks, what an
IDOR vulnerability is (OWASP A01 Broken Access Control) and why hiding a button in the client is not a security control.

> **Answer:**
>
> Authentication answers "who are you?" (the session gives us `req.user`); authorisation answers "may you do this?" (the
> policy). **401** means not authenticated: no or an expired session, so the client should log in and retry. **403**
> means authenticated but not allowed: retrying with the same identity will not help. The order of the preHandlers
> matters: `requireAuth` first, otherwise an anonymous caller would get 403.
>
> **RBAC** decides by role: a moderator may delete any comment. An **ownership check** decides by the relation between
> user and resource: you may delete your own comment. We combine both in `can()`, deny by default (unknown action,
> missing subject, comment without author → 403), and repeat ownership in the `WHERE` so the database answers "not found
> or not yours" in one statement.
>
> **IDOR** (insecure direct object reference): the id in `DELETE /api/comments/<id>` points directly at a row. If the
> server only checks "is logged in" and not "is it yours", any user deletes anyone's comment by changing the id. UUIDs
> make guessing harder but are no access control; ids leak through lists and URLs.
>
> The hidden button is UX, not security: the server cannot see it. Anyone can send the request with curl and their own
> cookie, replay it from the network tab, or set `role` to `moderator` in the app state in DevTools. The matrix above
> holds because the check runs on the server; the UI only hides the button where the call would fail.

#### Task 4: Harden the API

`src/plugins/security.ts`: `@fastify/helmet` (CSP from the slides plus helmet's defaults), `@fastify/cors` with the
allow-list from `CORS_ORIGINS` and `credentials: true`, `@fastify/rate-limit` on login (10 per minute per IP and e-mail,
in `preHandler` so the key sees the body) and register (10 per minute per IP), answered with a 429 Problem and
`Retry-After`. `bodyLimit` 16 KiB (413 before any schema runs). zod on params, query, body (`.strict()`) and the
environment. Swagger UI only outside production. Secrets only from the environment: `.env` is ignored, `.env.example`
has `change-me` placeholders, compose refuses to start without `SESSION_SECRET`, and a CI job runs gitleaks over the
full history.

```
$ npm run attack:login
attempt 1 → 401
…
attempt 10 → 401
attempt 11 → 429 (retry-after: 59 s)
…
attempt 15 → 429 (retry-after: 59 s)

$ curl -sI localhost:3000/api/bears
Content-Security-Policy: default-src 'self';base-uri 'self';…;frame-ancestors 'none';img-src 'self' https://upload.wikimedia.org;object-src 'none';script-src 'self';…;connect-src 'self'
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Resource-Policy: same-origin
Referrer-Policy: no-referrer
Strict-Transport-Security: max-age=31536000; includeSubDomains
X-Content-Type-Options: nosniff
X-Frame-Options: SAMEORIGIN
X-XSS-Protection: 0
```

**Theory question:** Map your measures to the OWASP Top 10: which items do they address? Explain token bucket versus
fixed window rate limiting, and what "defence in depth" means for this API.

> **Answer:**
>
> | Measure                                                                                  | OWASP Top 10:2025                                |
> | ---------------------------------------------------------------------------------------- | ------------------------------------------------ |
> | policy + `WHERE author_id`, `.strict()` schemas (no `role` in the body), CORS allow-list | A01 Broken Access Control                        |
> | helmet headers, no Swagger UI in production, no stack traces in 500s, no default secret  | A02 Security Misconfiguration                    |
> | lockfile + `npm ci` in CI and Docker                                                     | A03 Software Supply Chain Failures               |
> | argon2id, random session ids, secrets from env, gitleaks in CI                           | A04 Cryptographic Failures                       |
> | parameterised queries (Drizzle), zod allow-lists, CSP                                    | A05 Injection                                    |
> | rate limit on login/register, same 401 for unknown e-mail and wrong password             | A06 Insecure Design, A07 Authentication Failures |
> | HttpOnly/SameSite cookie, `regenerate()` on login, logout deletes the session            | A07 Authentication Failures                      |
>
> **Fixed window:** a counter per key that resets every window. Simple and constant memory (what `@fastify/rate-limit`
> does), but at the boundary an attacker gets 10 at the end of one minute and 10 at the start of the next: 20 in two
> seconds. **Token bucket:** a bucket of size b refills at rate r; each request takes a token, an empty bucket
> means 429. It allows bursts up to b but keeps the average at r, without the boundary effect.
>
> **Defence in depth** means several independent layers, so one mistake does not open the system: the parser limit (16
> KiB), zod (shape and size), the policy (401/403), the ownership condition in SQL (still holds if the policy is
> skipped, see Task 5), SameSite + JSON-only + CORS against CSRF, Angular's escaping plus CSP against XSS, HttpOnly so a
> successful XSS cannot steal the cookie, and the rate limit against brute force.

#### Task 5: Security review and one attack test

**Security review** (three risks from the OWASP Top 10:2025):

**A01 Broken Access Control.** _How it applies:_ comments are addressed by id (`DELETE /api/comments/:id`), so IDOR is
the obvious attack; mass assignment (`role` in the register body) and a missing check on a new route are the others.
_Mitigation:_ `src/auth/policy.ts` + `authorize()` on every protected route, ownership again in the repository's
`WHERE`, `.strict()` schemas, the role only set by the server. _Residual risk:_ every new route has to remember the
preHandler (nothing enforces it for the whole prefix); legacy comments without author can only be removed by moderators;
the report endpoint is open to anonymous users and can be abused to hide comments (three reports).

**A07 Authentication Failures.** _How it applies:_ the login is reachable by anyone; brute force, credential stuffing,
session fixation and stolen cookies are the threats. _Mitigation:_ argon2id, rate limit per IP and e-mail, the same 401
and timing for unknown e-mail and wrong password, `regenerate()` on login, HttpOnly + SameSite=Lax cookie, server-side
logout. _Residual risk:_ the rate-limit counter lives in memory per instance (several instances need Redis) and behind
nginx all users share the proxy's IP (`trustProxy` is not set, so it is not spoofable on `:3000` either): the register
limit is shared, and on `:8080` the login key becomes the e-mail alone, so anyone can lock a chosen account out for one
minute; no breach-list check of passwords and no MFA; without TLS (compose) the cookie is not `Secure`; expired session
rows are not cleaned up yet.

**A05 Injection (SQL and stored XSS).** _How it applies:_ `?q=` goes into a LIKE query, and comment text is stored and
shown to every reader. _Mitigation:_ Drizzle sends values as parameters (`ILIKE $1`), LIKE wildcards are escaped, the
sort/cursor inputs are allow-listed; comment text is stored as text and rendered with Angular's `{{ }}` interpolation,
which escapes HTML (no `innerHTML` or `bypassSecurityTrust…` in `apps/web`); the API sends a CSP and `nosniff`.
_Residual risk:_ a future `sql.raw` or `innerHTML` reintroduces the bug; the CSP is set on the API, but nginx does not
send one for `index.html` yet, so in the browser the second layer is missing for the SPA itself.

**Attack test:** `apps/api/test/attacks/idor.test.ts` (vitest + `fastify.inject()`, runs in CI with `npm test`): Ada
writes a comment, Bob (logged in, well-formed UUID, valid request) sends `DELETE` with Ada's id → 403, and the comment
is still there. A second case calls the repository directly as Bob (as if the policy had been forgotten) → `false`, the
row survives. A third case runs the whole matrix (401, 204, 403, 204). Run it with `npm test -w apps/api -- attacks`.
With the policy deliberately broken (`can()` returns `allow`), the HTTP cases fail, and the comment still survives
because the `WHERE author_id` turns the delete into a 404: defence in depth.

**Theory question:** Why do parameterised queries stop SQL injection while input validation alone does not? Where is
stored XSS mitigated (output encoding in React, Content Security Policy) and what is the server's share of the
responsibility?

> **Answer:**
>
> With a parameterised query the SQL text and the values travel separately: the database parses `… WHERE name ILIKE $1`
> once, and the value is only ever data, never code, whatever it contains. Validation only shrinks the input. In the
> slide's handler, `q` is validated (`max(50)`) and then concatenated with `sql.raw`: `' OR 1=1 --` is 11 characters and
> passes, and so does a `UNION SELECT` on the users table. An allow-list regex without `'` helps, but breaks legitimate
> names (`O'Neil`) and must be repeated on every path into the database. The one change that makes it safe regardless of
> `q` is the `sql` tag (a parameter) instead of `sql.raw`.
>
> Stored XSS is mitigated where the text is rendered: our frontend is Angular, and `{{ comment.text }}` is escaped like
> React's `{comment.text}` (`<img onerror=…>` shows as text). The dangerous paths are `[innerHTML]`,
> `bypassSecurityTrustHtml` and `href` with `javascript:`. The second layer is the Content Security Policy
> (`script-src 'self'`: no inline scripts, no foreign `connect-src` to send data to). The server's share: store text as
> text (do not "sanitise" into HTML, that breaks `<3` and misses the next context), enforce size limits, answer with
> `application/json` and `nosniff` so a response is never interpreted as HTML, send the CSP, and keep the session cookie
> HttpOnly so a successful XSS cannot steal it.

---

## 7. Caching, Realtime and Background Jobs

The API answers repeated reads with `304`, keeps the bear list in an in-process cache with request coalescing, and
pushes new and deleted comments to every open bear page over Server-Sent Events.

**Run it**

| Command                                                         | What it does                                       |
| --------------------------------------------------------------- | -------------------------------------------------- |
| `docker compose up --build`                                     | db, api, seed, web on `:8080` (as in Playground 6) |
| `npm run dev`                                                   | API + web with hot reload against the compose db   |
| `curl -i localhost:3000/api/bears`                              | `cache-control` and `etag` (Task 1)                |
| `npx autocannon -c 50 -d 20 http://localhost:3000/api/bears`    | load test (Task 2)                                 |
| `curl localhost:3000/metrics`                                   | cache hits, misses and loads (Task 2)              |
| `curl -N localhost:3000/api/bears/ursus-arctos/comments/stream` | live comment events (Task 3)                       |

### Tasks

#### Task 1: HTTP caching with ETags

`src/plugins/http-cache.ts` sets `private, no-store` on every response in `onRequest`. A route opts in with
`config: { httpCache: … }`; for those, an `onSend` hook hashes the serialised body (SHA-1, base64url) into an `ETag`,
sets the route's `Cache-Control`, and answers a matching `If-None-Match` (also in a list or as `W/"…"`) with `304` and
an empty body. Only `200` responses get the route's policy: a `404` for an unknown bear stays `no-store`. For a
logged-in user a public route answers `private, no-cache`: the session plugin re-sends the `sid` cookie on every
response, and a shared cache must never store (and hand out) that cookie.

| Route                                                  | `Cache-Control`                                         |
| ------------------------------------------------------ | ------------------------------------------------------- |
| `GET /api/bears`, `GET /api/bears/:id`                 | `public, max-age=60, stale-while-revalidate=300` + ETag |
| `GET /api/bears/:id/comments`, `GET /api/comments/:id` | `private, no-cache` + ETag                              |
| `GET /api/auth/me`, every POST and DELETE, errors      | `private, no-store`                                     |
| `GET /api/bears/:id/comments/stream`                   | `no-cache, no-transform`                                |

```
$ curl -i localhost:3000/api/bears
HTTP/1.1 200 OK
cache-control: public, max-age=60, stale-while-revalidate=300
etag: "BzUW93n6H0Wqf0bt99BRYPfhK3I"

$ curl -i -H 'If-None-Match: "BzUW93n6H0Wqf0bt99BRYPfhK3I"' localhost:3000/api/bears
HTTP/1.1 304 Not Modified
etag: "BzUW93n6H0Wqf0bt99BRYPfhK3I"
content-length: 0
```

A new comment changes the body of the comment list and therefore its ETag. The hash saves bytes, not work: the query and
the serialisation still run (Task 2 saves the work).

**Theory question:** Freshness versus validation, private versus public caches, no-store versus no-cache, and what Vary
is for. Map the client-side strategies from the PWA unit to server headers.

> **Answer:**
>
> **Freshness** (`max-age`) lets a cache answer without asking the server at all, until the copy is stale.
> **Validation** asks the server "is my copy still current?" with `If-None-Match` (or `If-Modified-Since`); the server
> answers `304` without a body. Freshness saves the round trip, validation only saves the bytes.
>
> A **private** cache (the browser) belongs to one user; a **public/shared** cache (proxy, CDN) serves many users.
> `public` allows shared caches to store the response, `private` restricts it to the browser. Anything that depends on
> the cookie must be `private`, otherwise a CDN could hand Ada's `/api/auth/me` to Bob.
>
> `no-store` means never write it down anywhere (our auth and write responses). `no-cache` means store it, but
> revalidate before every use; with an ETag that is a cheap `304` (our comment list: it changes often, but a client that
> already has it does not need the body again).
>
> `Vary` names request headers that change the response, so a cache keys its entries by them (`Vary: Accept-Encoding`
> keeps gzip and plain apart; `Vary: Cookie` would mean one entry per user). Our public bear routes do not depend on the
> cookie, so they need no `Vary: Cookie`; per-user responses are `private` or `no-store` instead.
>
> PWA strategies as headers: _cache first_ → long `max-age` plus `immutable` on fingerprinted assets (new URL on
> change); _stale-while-revalidate_ → `max-age=60, stale-while-revalidate=300` (our bear list); _network first, fall
> back to cache_ → `no-cache` with an ETag, optionally `stale-if-error`; _network only_ → `no-store` (auth, writes).

#### Task 2: Server-side cache for the upstream

`src/cache/cache.ts` is a cache-aside helper around `lru-cache`: `getOrLoad(key, load)` returns a hit, or starts the
load. Concurrent misses for the same key join the load already in flight (request coalescing), so 50 parallel cold
requests make one query. A failed load is not cached; a `clear()` during a load keeps that (possibly outdated) result
out of the cache.

- **Bear list** (`bearService.list`): key `bears:list:q=<lower-cased q>`, `max 500`, `ttl 60 s`.
- **Wikipedia** (`POST /api/bears/refresh`, moderators only): the fetched bears are cached for 10 minutes, so repeated
  refreshes do not hit Wikipedia again. A refresh upserts the bears and clears the list cache (event-based
  invalidation).
- **Seed**: `npm run db:seed` runs in its own process and cannot reach the API's memory; its changes show up when the
  list entry expires, after at most 60 s (TTL).
- `GET /metrics` returns the counters: `hits`, `misses`, and `loads` (misses that actually ran the query).

Test: `50 parallel cold GET /api/bears hit the repository once` (the repository is slowed down by 50 ms so that all
requests are in flight together).

**Measurement:** built API (`node dist/server.js`, JSON logs to a file), compose database with the 8 seeded bears, same
machine; each run done twice, the first one discarded as warm-up.
`npx autocannon -c 50 -d 20 http://localhost:3000/api/bears`

|                        | Req/Sec (avg) | p50 latency | p97.5 latency | p99 latency |
| ---------------------- | ------------: | ----------: | ------------: | ----------: |
| before (query per GET) |           925 |       52 ms |         76 ms |       93 ms |
| after (LRU cache)      |         2,985 |       15 ms |         30 ms |       34 ms |

`/metrics` after both runs. The 50 misses with 1 load are the 50 connections starting cold at the same time:

```json
{
  "cache": {
    "bears": { "hits": 106325, "misses": 50, "loads": 1 },
    "wikipedia": { "hits": 0, "misses": 0, "loads": 0 }
  }
}
```

**Theory question:** Cache-aside versus read-through, TTL versus event-based invalidation, and the cache stampede
problem. When would you move the cache to Redis, and what changes with several API instances?

> **Answer:**
>
> **Cache-aside:** the service asks the cache, and on a miss loads from the database itself and puts the value in. The
> cache is a plain key-value store; the service decides what and when (our `getOrLoad`). **Read-through:** the cache
> knows the loader and loads on a miss by itself; the service only ever talks to the cache. Same effect, but the loading
> logic moves into the cache layer.
>
> **TTL** bounds staleness by time and needs no coordination (the seed case: at most 60 s). **Event-based invalidation**
> removes the entry when the data changes (refresh calls `clear()`), so staleness is near zero, but every writer has to
> know every key; a forgotten writer leaves stale data until the TTL saves you. We use both.
>
> **Stampede:** a popular entry expires, many requests miss at the same moment, and all of them run the same expensive
> load (the database or Wikipedia gets N identical calls exactly when it is busiest). Request coalescing fixes it: the
> first miss starts the load, the others await the same promise.
>
> **Redis** when there is more than one API instance, or the cache should survive a deploy. With N in-process caches
> there are N cold starts and N loads, and an invalidation reaches only the instance that ran the refresh; the others
> serve stale data until their TTL. A shared Redis gives one copy and one invalidation, at the cost of a network hop,
> serialisation and one more service to run; coalescing then needs a lock across instances as well.

#### Task 3: Live comments with Server-Sent Events

`GET /api/bears/:id/comments/stream` (`src/routes/comment-stream.ts`) answers with `text/event-stream` and never ends.
Every create and delete writes the comment change and an event row in **one transaction**: migration `0005` adds
`comment_events (bear_id, seq, type, payload, created_at)` with primary key `(bear_id, seq)`, and `bears.event_seq`.
`UPDATE bears SET event_seq = event_seq + 1 … RETURNING` gives the next id per bear and locks the bear row until the
commit, so the events of one bear commit in order. After the commit the service emits the event on an in-process
`EventEmitter` (`src/realtime/comment-bus.ts`); each open stream writes it to its client.

```
$ curl -N localhost:3000/api/bears/ursus-arctos/comments/stream
retry: 3000

id: 0

id: 1
event: comment.created
data: {"id":"01a233bd-…","bearId":"ursus-arctos","author":"sse-demo","text":"live from curl",…}

id: 2
event: comment.deleted
data: {"id":"01a233bd-…"}
```

- **Connect:** subscribe to the bus first (events that arrive meanwhile are held back), then catch up, then go live.
  Without `Last-Event-ID` the server sends `id: <latest seq>` with no data: that sets the browser's last event id
  without firing an event, so a reconnect before the first comment still catches up.
- **Reconnect:** `retry: 3000`; EventSource sends `Last-Event-ID: 42`, the server sends the rows with `seq > 42` from
  the table, then live events. The events are in PostgreSQL, so an API restart loses nothing.
- **Heartbeat:** `: ping` every 15 s, so proxies do not close an idle stream. nginx gets `proxy_buffering off` and a 1 h
  read timeout (the API also sends `X-Accel-Buffering: no`).
- **Slow consumer:** if `res.write()` reports a full buffer and more than 1 MiB is queued for the client, the stream is
  destroyed; EventSource reconnects and catches up from its last id.
- **Web:** `subscribeComments()` (`apps/web/src/app/comments/comment-stream.ts`) opens an `EventSource` for the bear;
  `CommentSection` adds or removes comments without reloading. The author's own tab receives its comment twice (POST
  response and stream), so comments are matched by id.

Checked: a comment posted with curl through nginx (`:8080`) arrived on an open stream and on the open bear page in the
browser within a second. After stopping and restarting the API, `curl -N -H 'Last-Event-ID: 1' …/comments/stream`
replayed event 2.

**Theory question:** Compare polling, long polling, SSE and WebSockets and justify SSE for this case. What does ordering
per entity mean, how does the server deal with a slow consumer, and why does the in-process bus stop working with two
API instances?

> **Answer:**
>
> **Polling** asks every N seconds: simple, but a delay of up to N and mostly empty requests. **Long polling** keeps the
> request open until there is data, then the client asks again: near realtime, but a new request after every message and
> the client has to handle resyncing itself. **SSE** is one HTTP response that never ends, server to client only, with
> automatic reconnect and `Last-Event-ID` built into the browser; it is plain HTTP, so cookies, CORS, proxies and HTTP/2
> work as usual. **WebSockets** are a full-duplex channel after an `Upgrade`: needed for chat, presence or games, but a
> separate protocol without built-in reconnect or resync. Live comments only flow from server to client, and writes stay
> normal POSTs with validation, auth and (later) idempotency. So SSE gives exactly what we need, with the least extra
> code.
>
> **Ordering per entity:** all events of one bear arrive in the order they happened and without gaps (seq 41 before 42).
> If ids were only unique, 42 could commit before 41, and a client that has seen 42 would never get 41. The row lock
> from `UPDATE bears SET event_seq = event_seq + 1` orders the transactions of one bear; different bears do not wait for
> each other. A total order across all bears would make every comment wait on one row, and nobody needs it.
>
> **Slow consumer:** `res.write()` buffers in memory when the client reads slowly. One slow client must not grow the
> memory forever or hold up the others, so above 1 MiB queued we close its stream. It reconnects with its last id and
> catches up from the table. Alternatives would be to drop events (then the client has to reload) or to send only ids.
>
> **Two instances:** the `EventEmitter` lives in one process. A POST handled by instance A emits on A's bus; clients
> connected to instance B never hear about it until they reconnect. The fix is a shared channel after the commit
> (PostgreSQL `LISTEN/NOTIFY`, Redis pub/sub): every instance subscribes and fans out to its own clients. The catch-up
> from `comment_events` already works across instances, because it reads from the database.

---

## In-Class Accessibility Workshop

You might have noticed that the base project has a number of accessibility issues - your task is to explore the existing
site and fix them. Use the tools presented in our accessibility workshop to test the accessibility of your app and write
a summary of your reports below.

### Tasks

- Accessibility Checks:
  - **Color**: Test the current color contrast (text/background), report the results of the test, and then fix them by
    changing the assigned colors.
  - **Semantic HTML**: Report on what happens when you try to navigate the page using a screen reader. Fix those
    navigation issues.
  - **Audio**: The `<audio>` player isn't accessible to hearing impaired people — can you add some kind of accessible
    alternative for these users?
  - **Forms**:
    - The `<input>` element in the search form at the top could do with a label, but we don't want to add a visible text
      label that would potentially spoil the design and isn't really needed by sighted users. Fix this issue by adding a
      label that is only accessible to screen readers.
    - The two `<input>` elements in the comment form have visible text labels, but they are not unambiguously associated
      with their labels — how do you achieve this? Note that you'll need to update some of the CSS rule as well.
  - **Comment Section**: The show/hide comment control button is not currently keyboard-accessible. Can you make it
    keyboard accessible, both in terms of focusing it using the tab key, and activating it using the return key?
  - **The table**: The data table is not currently very accessible — it is hard for screen reader users to associate
    data rows and columns together, and the table also has no kind of summary to make it clear what it shows. Can you
    add some features to your HTML to fix this problem?

> _Note your findings here..._

<p>© 2026 Leon Freudenthaler (Hochschule Campus Wien). All rights reversed.</p>
