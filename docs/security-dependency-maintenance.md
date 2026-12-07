# DOMPurify maintenance (2026-12-07)

Dependabot alerts #30 (GHSA-qm7q-q8h9-jg8q) and #31
(GHSA-hrxw-jjj6-2g2j) affect the development dependency graph.
All resolved DOMPurify dependencies are pinned to 3.5.1. The test-only
DOM implementation uses jsdom 31.0.1; the existing undici override moves
from 8.12.2 to 8.12.3 to meet that version's dependency requirement.
These test tools require Node 22.22.2 or a supported newer Node release.
They do not change the published plugin's runtime requirements.

The dependency audit also identified GHSA-w3gc-668g-rf8f in the existing
cross-spawn 7.1.0 override. It is updated to the patched 7.1.1 release;
the cross-platform installation checks cover its process-launching consumers.

`dsh-better-sidebar@0.19.1` also ships two precompiled copies of
DOMPurify 3.4.14, in `lib/client-editor.js` and `lib/client-mermaid.js`.
The override alone cannot update them. The checked-in pnpm patch replaces
both complete sanitizer regions with the upstream 3.5.1 ESM source,
preserves its license, and wraps it in a private scope. The Mermaid lazy
initializer and the editor's immediate initializer are preserved.
Other sidebar code and its host compatibility remain unchanged.

The newer sidebar 0.33.0 inspected on this date still embeds 3.4.14 and
requires DSH >=0.2.2-rc.3. Upgrading it would not remove the embedded
vulnerability and would drop compatibility with our development host.
This patch affects this repository's development installation; it does
not update independently installed sidebar copies in another DSH app.

## Regenerating the patch

After installing the repository dependencies, extract an unmodified copy
into a new temporary directory, then run:

```sh
pnpm patch dsh-better-sidebar@0.19.1 --ignore-existing --edit-dir /tmp/sidebar-patch
node scripts/patch-sidebar-dompurify.mjs /tmp/sidebar-patch
pnpm patch-commit /tmp/sidebar-patch
pnpm install --frozen-lockfile
node --test tests/sidebar-sanitizer.test.mjs
```

The generator reads the exact DOMPurify package pinned in the lockfile;
it does not download source or modify the sanitization algorithm. Remove
or revise the patch when an upstream sidebar release ships fixed bundles,
after checking that release's DSH compatibility.

## Verification

The regression test executes the installed dependency and the sanitizer
extracted from each patched bundle in a DOM implementation. It checks the
nested-form and orphaned-end-tag variants with harmless template markers,
including repeated reparsing. It also checks ordinary formatting, SVG text,
and removal of scripts and event handlers. A local negative control using
the original 3.4.14 editor bundle reproduced the reassembled template marker.
No template engine or attacker-controlled JavaScript is executed.

Run the full Node/Python suite, sidebar build, package checks and clean
DSH host install tests before merging. The fix initially merged without a version bump or publication (PR #31).
The subsequently authorized v0.6.17 release includes this maintenance; see
[the release acceptance record](release-acceptance-v0.6.17.md).
