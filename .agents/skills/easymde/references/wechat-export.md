# WeChat Export

## Contents

- [Source and session owner](#source-and-session-owner)
- [Activation and preparation](#activation-and-preparation)
- [Atlas-backed math vectors](#atlas-backed-math-vectors)
- [Optional PNG conversion](#optional-png-conversion)
- [Portable serialization](#portable-serialization)
- [Layout and special content](#layout-and-special-content)
- [Failure and evidence](#failure-and-evidence)

## Source and session owner

WeChat export is a user-initiated compatibility output, never a persistence,
publication, or second rendering authority. `createWechatExportSession` owns
the ordinary and immersive surfaces; `createBrowserWechatClipboard` owns one
clone-and-serialize pipeline. The session passes the current stable,
sanitized, locally enhanced Preview sink. Never copy Markdown, CodeMirror DOM,
editor chrome, or a separately rendered document.

The modern Clipboard API and legacy `document.execCommand('copy')` path consume
the same normalized HTML and normalized `text/plain` payload. The modern path
derives `text/plain` from a connected plain-text clone of that same serialized
export surface, removes exporter whitespace markers, and normalizes non-breaking
spaces. The legacy path installs a synchronous `copy` listener during
`execCommand`, writes both MIME values from that shared payload, and prevents
the browser from deriving plain text from the HTML. Missing `clipboardData` or
a failed MIME write makes the legacy operation fail explicitly; the listener is
removed in `finally`. After the HTML string is captured, browser layout derives
plain text from the exclusive detached serialization tree. Non-layout DOM
environments may retain the existing line-aware source-text fallback when their
connected tree flattens block boundaries. The temporary layout host is removed
in `finally` on every path.
The plain-text measurement host uses the rendered Preview width, including the
last non-zero visible width while immersive source mode hides Preview.
The optional `rememberPreviewWidth` port hook records only one positive finite
root width; `EditorRoot` calls it when Preview is ready and immediately before
source mode hides that Preview. This width is measurement input only, not a
content, payload, or rectangle cache.

PHP remains authoritative for Preview source provenance and its connected
readonly overlap projection. Clipboard consumes the accepted Safe Preview and
never changes the edit map or Source Editor.

Before touching Clipboard, the session rejects disabled, inactive, empty,
loading, and error Preview states with a distinct unavailable result. It
coalesces concurrent copy requests, maps Adapter rejection to explicit failure,
reports unsupported Clipboard separately, and suppresses late status after
teardown. There is at most one active copy operation per session. Disposal or
session replacement signals cancellation to the adapter and invalidates its
sequence, so a late result cannot publish status or success for the replaced
session.
While Copy is pending, both ordinary and immersive controls remain focusable
and expose `aria-busy="true"` and `aria-disabled="true"` instead of native
`disabled`. The shared pending reference rejects duplicate click and keyboard
activation. The static WeChat glyph retains the control's geometry while Copy
is pending; only an unavailable capability uses native `disabled`.

An article-theme, code-theme, or Custom CSS change owns cancellation of an
active Copy and invalidation of stale Copy feedback. While Copy is in flight,
the session returns `status: cancelled` with `wechat-copy-cancelled`, emits an
info diagnostic for the intentional cancellation, and emits neither a success
nor a failure status. A real Adapter failure or residual upload remains an
explicit diagnostic and side-effect result; cancellation does not erase it. When
an appearance change happens while idle after a previous Copy succeeded or
failed, the editor clears stale `copied` control feedback, dismisses any stale
`wechat-export` status notice, and cancels pending feedback reset timers without
emitting a cancellation diagnostic or racing a subsequent explicit Copy. The
appearance change refreshes Preview only and never starts Copy automatically, so
a new theme requires a new explicit Copy. While the new style is loading, both
Copy controls remain focusable and expose `aria-disabled="true"` without
`aria-busy`.

## Activation and preparation

Stable Preview notifications schedule one debounced background preparation for
the active sink after Preview settles. Configured PNG-disabled preparation is
the default portable path: it discovers eligible outermost KaTeX owners, obtains
the hidden measurement lease, loads and validates the paired local atlas, and
materializes local SVG paths for those owners in the detached serialization
clone. True-inline, non-KaTeX, and non-eligible math remain on the compatible
portable tree. Production Bootstrap rejects a missing atlas pair; only the
lower-level clipboard compatibility factory keeps vector admission disabled
when both runtime fields are absent. A partial pair fails explicitly rather
than degrading to portable output. PNG-enabled preparation is geometry-only;
PNG Copy bypasses atlas loading, glyph capture, SVG scene building, and vector
materialization and uses the existing PNG transaction. Neither mode rasterizes
or uploads in the background. The
environment observes image/video
load, error, metadata, resize, FontFaceSet completion/failure,
ResizeObserver geometry, and inserted/removed descendants; removed nodes are
unobserved immediately. Sink changes and Root teardown remove all observers
and listeners. The active surface may be the immersive visual Preview; a
hidden ordinary surface must not replace it.

EditorRoot's background demands carry a caller-owned `AbortSignal` for their
sink.
EditorRoot cancels that demand when visual unlock begins, Preview status leaves
`ready`, the ordinary or immersive sink is disposed or replaced, the Root tears
down, or the WeChat Port/export owner changes. The Adapter keeps per-sink
waiters and one active background job; cancellation removes the caller and
stops pending or active serialization only when no waiters remain. The job
checks cancellation before final markup, plain-text derivation, and publishing
prepared payload/cache state. Background-demand cancellation does not abort
shared theme-image fetches or their reusable cache work, and explicit Copy has
an independent operation signal and lifecycle.

EditorRoot starts at most one full serialization per sink, retains only the
latest request while it runs, and inserts a quiet turn before replacement.
Background style and geometry walks yield to browser tasks. Appearance or
Custom CSS changes that tear down visual editing wait for the refreshed active
Preview before preparing it.
Each serialization work slice uses the owner-defined measured budget after the
browser task resumes; time spent waiting for that task is excluded and does not
consume the slice.
Async serialization also checks the existing budget after HTML capture and
after connected plain-text measurement. Only an exhausted budget yields a
browser task; check cancellation and PNG currentness before and after each
yield. The real layout-derived text, serialized bytes, final freshness checks,
and cleanup remain unchanged. Synchronous legacy serialization never awaits
these checkpoints.

Approved same-origin theme-image requests use the bounded cache and payload
limits defined by the live serializer. Only `/assets/images/` GIF, JPEG, PNG,
or WebP sources are eligible. Each request has an abortable time bound covering
fetch, response-body reads, and Data URL conversion. A timeout or conversion
failure evicts the cache entry and fails preparation so a later copy may retry.
Theme-image fetches retain their own timeout/abort lifecycle; a background
demand signal does not abort an in-flight shared asset fetch. Read
`frontend/src/integrations/browser/wechat/wechat-background-images.ts`
and `docs/ARCHITECTURE.md` for the current cache, payload, and timeout limits;
do not copy their numeric constants into this reference.

When theme-image preparation is pending, the modern path creates one
`ClipboardItem` with deferred Blob payloads and starts `navigator.clipboard.write`
in the originating click task. The successful modern setup invokes `write()`
before its first browser-task yield and before any computed-style, pseudo-style,
or geometry freshness walk. The path remains asynchronous when no image is
pending; background work must not synchronously serialize a full Preview. If
ClipboardItem construction or the write invocation throws synchronously and no
prepared payload exists, one synchronous serialization attempt may use the
same-click legacy fallback. A pending preparation or a modern write rejection
after an await never crosses into legacy. A fast write followed by a deferred
payload failure is still failure.
For portable modern Copy, the non-windowed source-freshness guard is captured
after the native `write()` starts and before the first browser-task yield. A
pending entry is awaited only after its stored `sourceMarkup` matches the
current full key; an obsolete entry is ignored locally and the existing fresh
preparation path is used. The windowed baseline is captured only after
`resolvePreview` completes legitimate materialization. An older same-source
background promise may trigger one fresh preparation only for the two narrow
internal recoverable errors: `wechat-copy-stale` and an `AbortError` whose
message is `wechat-background-preparation-cancelled`. Before recovery, the
activation-source, session, and signal guards must remain current; a
current/user abort or stale owner propagates cancellation and does not retry.
All other failures propagate unless a completed same-source fallback was
recovered. The stale/cancelled path performs one fresh preparation, preserves
completed same-source fallback reuse, does not retry other failures, and
never starts a second native write. All terminal
paths clean up freshness state; this transaction-local guard adds no global
activation layout lock and changes no limits.

For the ordinary modern path, the deferred HTML and plain-text Blob
preparation has a 60-second bound. Once both Blobs and the serialized payload
are ready, the actual browser Clipboard commit has its separate 10-second
bound. A browser write rejection that arrives before payload readiness fails
immediately; a late payload, stale-source, abort, or teardown failure gates the
deferred Blob values and cannot turn an already-started write into success.

The legacy path calls `execCommand` synchronously in the originating click task
only with a ready payload. A hidden measurement lease that has not reached
readiness fails explicitly before `execCommand` and performs no synchronous
resource work; a ready synchronous path performs no additional image readiness
or loading work. If a transient preparation failed and no prepared entry exists,
that click starts one background retry but still fails; a later click may use it
after success.
Both paths keep a last successful payload only while source markup is unchanged.
A successful replacement supersedes it; a failed replacement restores the
newest same-source success, and monotonic generations prevent an older
completion from downgrading it. Viewport-coordinate-only scroll changes may
reuse a payload; dimensions and computed wrapping styles invalidate it. Full
sink markup, root `class`/`style`, viewport, computed export styles,
pseudo-element styles, and geometry participate in freshness. Only `aria-busy`,
`data-easymde-preview-accepted`, and `data-easymde-preview-refreshing` on
the sink root are refresh bookkeeping excluded from the source key; the same
attributes on descendants and every other root attribute still invalidate it.
The layout-signature read may be narrowed to export-relevant per-node property
sets: context `direction` remains covered for every node, root `position` and
root pseudo `box-sizing` remain covered, and the relevant style/layout sets
remain covered for each node class. Any such optimization must still visit all
nodes, retain source markup, element dimensions, viewport signature,
cancellation, and the initial/current/final comparisons.
For `::before` and `::after`, a non-emitted value (`pseudoContent(rawContent) ===
null`, including `none`, `normal`, and unsupported values) contributes only its
raw `content` sentinel to freshness and skips unused pseudo-style reads,
serialization, and asset fetch. Quoted empty and text pseudos retain full styles
and existing limits; ordinary-node, source, and geometry handling is unchanged.
The PNG conversion path uses that same source key across asynchronous checks.
Each transaction-local freshness guard installs its `MutationObserver` before
the initial snapshot and drains `takeRecords()` at the initial, current, and
final checkpoints. Each checkpoint also scans recognized task inputs' current
`checked` properties, because a property change need not emit a DOM mutation.
An otherwise clean guard reuses its source key only when that state matches;
it avoids full markup, style and geometry recomputation but is not an O(1)
decision. A dirty guard or changed task state recomputes the current complete canonical source key and compares it with the
immutable initial key, so a mutation that returns to the same value remains
reusable while an observed real source change becomes permanently stale. Final
checks still compare the complete source and layout keys and keep
the existing Preview-owner and layout guards. Abort, timeout, stale, and
teardown paths gate the deferred result; `finally` disconnects the observer,
including late cleanup after an earlier failure.

## Atlas-backed math vectors

The production editor Bootstrap supplies `wechatExport.wechatMathAtlasUrl` and
`wechatExport.wechatMathAtlasContentVersion` as a required pair. The URL must be same-origin,
carry exactly one lowercase 16-hex `contentversion` query equal to the paired
field, resolve beneath the approved `previewEnhancement.assetBaseUrl`, and name
only `assets/math/easymde-katex-glyph-atlas.json`. Reject missing or malformed
fields, extra query parameters, fragments, credentials, wrong origins, and a
version mismatch before fetching. The PHP owner computes the version as the
first 16 hex characters of the atlas file's SHA-256. A partial pair fails
explicitly; the lower-level compatibility factory bypasses vector admission only
when both runtime fields are absent.

When PNG conversion is disabled and the Bootstrap atlas pair is configured, the
portable path activates this vector path. It first discovers eligible math
owners in stable Preview order and reads the atlas only when at least one exists.
Eligibility is limited to the outermost rendered KaTeX owner whose effective
display is `inline-block` or `inline-flex`, or whose effective display is
`block` or `flow-root`, whose KaTeX role is the recognized block role, and whose
authored outer width is neutral. Nested math owners stay in the outer owner.
True `display:inline` math, non-KaTeX math, and roots with no eligible owner stay
on the existing portable path and do not fetch the atlas. For an admitted owner,
atlas, font, glyph, paint, clip, matrix, baseline, geometry, scene, or final
installation failure rejects preparation explicitly; it never substitutes the
plain portable root or publishes a partial vector result. PNG-enabled Copy
bypasses atlas loading, glyph capture, SVG scene building, and vector
materialization entirely.

The call-scoped loader accepts only the validated same-origin HTTP(S) response,
rejects non-2xx responses, response bodies outside `1..8 MiB`, JSON parsing
failures, and every graph that is not
`easymde-katex-glyph-atlas/1`. The graph must use the exact
`font-units-y-up`, six-decimal, unflipped, unoptimized serialization contract;
each font must have a positive integer `unitsPerEm`, unique glyph IDs and
code-point mappings, and every mapping must resolve to a listed glyph. A
successful graph is deeply frozen and cached only for the exact URL and content
version; cancellation or a stale owner prevents cache publication. A failed
fetch or validation exposes its stable failure and does not become a valid
cache entry. A later Copy may retry.

Eligible owners use one transferred or transaction-local hidden measurement
lease. The original Safe Preview remains the source, payload-cache key, and
freshness owner. The measure clone preserves Preview width, inherited
typography, CSS custom properties, ancestor context, and original text while
neutralizing unrelated hidden surfaces. The capture consumes paired source,
measurement, and final clone identities; every source text stream must match
its measurement text before useful font or glyph reads. Missing pairs,
ambiguous or unloaded managed KaTeX faces, unknown glyphs, invalid paths or
matrices, unsupported paints, and source text mismatches fail explicitly.

Vector capture records text runs, KaTeX rule paint, safe static SVG path/line
fragments with nested rectangular clip viewports, and the direct visual
viewport. It copies outlines from the deterministic atlas, uses the current
computed face, fill, and size, and omits only the paired KaTeX `vlist-s`
renderer strut; authored zero-width text remains a required glyph and fails if
mapping or paint cannot be proved. Hidden, zero-opacity, and transparent paint
is omitted. Visible internal KaTeX paint that the scene cannot represent,
including unsupported gradients, images, masks, partial effective opacity, alpha
SVG paint, active SVG/Script content, and unresolved clips, fails rather than
becoming an incomplete scene. Non-transparent solid
`colorbox`/`fcolorbox` backgrounds and visible border edges are emitted once as
rectangular scene paint at their measured box geometry.

The final geometry has three separate owners. `A` is the neutral flow
allocation: for an atomic inline owner it records fractional parent line-box
width, height, baseline, vertical margins, paint offsets, and the optional
overflow viewport; an outer inline wrapper owns that allocation without adding
decorative paint. `R` is the measured owner border box: the styled target keeps
its source background, border, and padding once, and the generated scene
replaces only the target's visual descendants. For inline owners, the wrapper
aligns its bottom edge from the captured baseline, with layout containment
keeping the child baseline out of the line. The decorated owner and SVG stay
in normal flow so native paste can disable CSS positioning. Signed margins
place the owner within `A` and the SVG at the captured paint offset from the
owner's content edge after subtracting border and padding. Complementary
horizontal margins preserve the physical offsets in RTL. The decorated owner
retains the captured clipping or scrolling axes and its inherited context.
For block owners, there is no
inline `A`: the styled target remains the responsive, border-box outer scroll
owner rather than retaining its source column's physical pixel width. An
undecorated normal-flow `section` carrier owns the intrinsic visual width, auto
side margins, and exporter-owned `data-ignore-width=""` alongside the outer
block-math scroll owner. Short scenes center in the destination content box; wider scenes
retain a reachable local scroll range without expanding the article. The block
SVG stays in normal flow; CSS absolute positioning and source-column offsets
must not determine its placement after native Save.

`V` is the direct visual union inside the owner; its existing viewBox rebases
captured glyph, rule, and SVG paint without a second horizontal translation.
Capture all effective border and padding edges before replacement. With owner
height `H`, content height is `H - borderTop - borderBottom - paddingTop -
paddingBottom`; the carrier's leading space is `V.y - borderTop - paddingTop`,
and trailing space is the remaining content height after leading space and
`V.height`. Preserve those measured vertical spaces once on the neutral carrier. Create that
carrier in the already-supported `section` form: it is installed after structural
finalization, so a late `div` would bypass the existing portable-tag normalization
and can lose its allocation and centering when native WeChat replaces it.
Missing/unsupported padding, unavailable widths for active borders, non-finite
edges, and incoherent or negative vertical allocation fail explicitly. A
`none`/`hidden` border contributes zero; a visible border requires a measured
width. The margin parser's separate `auto` semantics must not fabricate zero
padding. The outer background, border and padding therefore
remain on the sanitized HTML owner; they are not copied into the scene or baked
into the replacement SVG. A visible descendant with unsupported paint fails explicitly,
while hidden, zero-opacity, and transparent paint may be omitted.
Allocation, viewport, baseline, paint offsets, and raw geometry are frozen
before asynchronous replacement; missing, non-finite, or out-of-bounds values
fail explicitly. The near-wrap and fragmented true-inline line-box cases
remain unverified, so they do not justify a vector admission.

After structural finalization, the detached serialization records the canonical
math plain text from the finalized non-vector tree before materialization. It
then validates all scenes and target bindings and installs the local SVG paths
into the detached final targets. The saved plain text is used for the eventually
captured Clipboard `text/plain`, while the HTML capture observes the SVG scene;
replacing the visible tree does not empty the formula text. The current
implementation materializes into the detached clone before the outer prepared
payload stores its final signatures. The surrounding transaction still runs
final source/signature checks and validates/positions HTML and plain Blobs before
reporting success; a mismatch rejects the preparation rather than copy the
materialized payload. Scene construction and all target validation happen before
the first target mutation; any later installation failure restores every
target's children and style, removes generated ownership marks, and propagates
the original failure. A missing final target fails before mutation.
Source Preview content, Markdown, metadata, revisions, and publication state
remain unchanged.

The atlas loader publishes a cache entry only after a complete successful
validation; cancellation or a stale owner before that point, an HTTP or decode
failure, and an invalid graph leave the cache unchanged so a later Copy may
retry explicitly. An admitted owner's atlas, capture, scene, or installation
failure rejects the current preparation instead of silently producing a
new non-vector payload or reporting a partial success. The measurement lease
and all capture probes are released exactly once on success, failure, abort,
stale-result, timeout, and teardown. The vector atlas renderer is a detached
compatibility projection of the current accepted Preview. It is not a second
Markdown renderer, persistence owner, public-content authority, PNG uploader,
or source mutation. Native WeChat Save and Reader retention for this production
consumer, true-inline projection, near-wrap behavior, and the complete
theme/mode matrix remain unverified until separately executed.

## Optional PNG conversion

`images.wechatPngExportEnabled` is a persisted strict boolean that defaults to
`false`; a missing stored value reads as `false` without writing. Settings
transfer schema 10 requires the field, while schemas 1 through 9 import it as
`false`. Editor bootstrap exposes the effective value as
`wechatExport.pngConversionEnabled`. The separately validated
`wechatExport.wechatMathAtlasUrl` and
`wechatExport.wechatMathAtlasContentVersion` fields belong to the PNG-disabled
vector path; PNG Copy does not consume them. PNG-enabled preparation is
geometry-only. When
enabled, conversion runs only during an explicit ordinary or immersive Copy
from the current stable Preview. The only candidates are the outermost rendered
`.easymde-mermaid` root containing SVG and outermost rendered
`.easymde-math`, `.easymde-math-block`, or `.easymde-math-inline` root
containing KaTeX. Nested candidate descendants are part of their outer root and
are not converted or uploaded separately. Ordinary tables, existing `<img>`,
ordinary SVG, code, other media, and unknown content remain on the existing
portable-HTML path.
When PNG conversion is enabled, background preparation skips portable
serialization, PNG rasterization, and image upload. It may still prewarm a
hidden Preview geometry-only lease through the existing resize/layout schedule.
During Copy, coalesce resize/layout requests for the Preview surface. After
settlement, schedule at most one geometry preparation for the latest connected,
current surface. Another Copy can stop that resumed debounce timer while keeping
the deferred request pending through its own settlement. An ordinary pre-Copy
schedule interrupted by Copy is satisfied by that Copy itself and does not
recreate a hidden measurement lease after settlement. Discard pending requests
on owner disposal and invalidation.
That lease is keyed by the current source markup and measured width; source,
theme, width, Preview disposal, abort, and owner teardown invalidate it. An
explicit Copy may transfer one matching pending lease to its transaction, and
all success, failure, cancellation, stale-result, and teardown paths clean it;
no hidden measurement DOM persists across Copy operations. If no matching
lease is ready, Copy creates a transaction-local lease and cleans it in the
same paths. Geometry-only preparation never creates a portable payload or
uploads an asset.

Rasterization must share the existing 8ms serialization task budget through
its optional typed Port callback, not create another scheduler. Checkpoints
follow complete geometry-host cleanup, SVG serialization, and image-URI
generation. Abort checks apply even when no yield is due; an actual yield
retains the Clipboard owner's currentness checks before and after waiting.
Rejection stops subsequent decode, encoding, and upload without changing the
10-second rasterization or 60-second transaction limits.
PNG encoding consumes only the existing, fully drawn capture Canvas through
the injected encoding Port. It does not render Markdown, SVG, fonts, or article
styles in the worker. A detached 1x1 OffscreenCanvas probe must confirm its
converter and 2D context before selecting the worker capability path; absent
Worker, ImageBitmap, or Offscreen capability selects the existing native
Canvas encoder before the operation starts. Actual worker failures never retry
or switch encoders. Each serial encoding job transfers one ImageBitmap to one
temporary local module worker and accepts only the matching strict protocol
operation ID with a nonempty PNG Blob. Success, error, messageerror, invalid
reply, postMessage failure, abort, and late bitmap creation all release owned
bitmaps and terminate the worker. The existing 10-second rasterization timeout
rejects conversion and aborts the encoding signal; the 60-second transaction
clock is not restarted. Geometry, DPR, PNG limits, digest naming, candidate
order, and the three-upload cap remain with their existing owners.
For a PNG candidate, the outer clone still receives its computed root metadata,
class/transient-attribute sanitization, and visual-root registration before the
conversion short-circuit. Because the native PNG replaces that whole root,
conversion skips descendant, pseudo-element, and theme-background portable
serialization; native capture still reads the current source tree. When the
resolved Safe Preview is hidden or source mode is active, explicit Copy obtains
one ephemeral measurement lease for the current enhanced Preview. The same
lease supplies portable HTML/plain-text serialization and PNG visual-root
capture, including original parent typography, rather than a separate
native-visual-only path.
The original Safe Preview remains the source, prepared-cache key, and freshness
owner. The Root keeps `preview`/`split` presentation separate from source mode;
ordinary entry is `split`, and source-mode entry records the last visible width.
If pending portable preparation started against a mismatched layout owner
(either a visible live Preview that is now hidden, or a hidden measurement
lease while the Preview is now visible), foreground Copy cancels that exact old
producer and acquires the current owner without waiting for obsolete shared
resource or transition promises. Raw dimension semantics always read from a
non-layout `display:none` mirror—even when the measurement root is separate from
the live Preview—and throw stale on structural drift during refresh. Releasing
cached prepared state removes the cache entry without aborting an active
foreground Copy on an unchanged Preview. The old signal still prevents late geometry
reads and cache publication. Repeated background demands share one pending
hidden measurement lease. An explicit Copy transfers one matching lease to its
transaction and cleans it on success, failure, abort, stale result, timeout,
or teardown; it does not leave a cached measurement DOM for a later Copy.
After terminal cleanup, the existing background owner may schedule a new
geometry-only lease for the next Copy. Geometry failures are not cancellation
or retry substitutes.
The lease retains the Preview presentation marker and class context, paper
geometry, canvas media-query presentation, and full Preview wrapping. Temporary
geometry and raw semantic trees exclude runtime sink, acceptance, refresh,
error, and editor-owner identity markers; only the original Preview owns those
identities. Attribute refresh must not restore them. The measurement lease is not
a cached measurement DOM; lease transfer into the active preparation and
cleanup cover success, failure, abort, stale, timeout, and teardown. The
cloned images must settle through load/decode or explicit failure before any
freshness fingerprint, including a warm-cache reuse check, or payload commit.
Lazy clones are temporarily made eager and their loading attributes are
restored. Readiness stays within the existing per-resource and transaction
bounds without resetting the transaction clock; abort cancels immediately,
late events cannot publish or cache work, and cleanup is terminal. The lease
retains the original paper geometry for hidden-surface measurement; it does not
strip editor-paper CSS from that geometry tree or mutate the live Preview or
article content.
Hidden readiness attaches each clone image's load/error/decode listeners before
the temporary host is attached. After attachment it forces one initial layout
on the measurement root, then reads the current owner's `document.fonts.ready`;
initial, current, and final freshness fingerprints and payload work wait for
that font readiness and every clone image's load/decode completion. An absent or
already-loaded FontFaceSet with no clone images and no active eligible finite
CSS effects preserves the synchronous legacy-ready path. The lease does not install a document-wide `loadingerror`
listener; managed font fetch/parse failures remain the visual rasterizer's
explicit failure boundary. Abort, cleanup, and late font resolution are
terminal. The existing 10-second resource deadline, 60-second transaction,
8ms serialization yield budget, and write-first activation remain unchanged.
Initial readiness also waits for finite native CSS transitions and animations
owned by the accepted Preview and its attached measurement tree before capturing
styles, geometry, or cache signatures. JavaScript and infinite effects are
excluded. Running, pending, and paused finite effects share the existing resource
deadline with fonts and images; success clears that deadline. A CSS effect API failure
or rejected `finished` promise is terminal for that lease unless its owned
operation signal aborts. Synchronous legacy and cache gates require successful
initial readiness and cannot bypass a latched failure. Final gates reject new
or changed finite CSS effects as stale without waiting again or rebasing the source.
This never pauses, cancels, or changes source animations and adds no post-ready
timeout to a valid upload transaction.
Portable root styles use the current root-export property mask, including root
background, layout, and pseudo-element styles. Visible serialization reads the
marked temporary raw context clone, whose marker lasts only for the controlled
temporary-host lifetime. Hidden measurement briefly sets
`data-easymde-wechat-export-style-context` on the measurement clone while taking
the root snapshot and restores it in `finally`; the original Safe Preview root
is never marked. Neither temporary context is persisted on the live Preview or
payload, and root-projected styles participate in the prepared freshness
signature.
Dimension semantics use a bounded raw clone-context batch separate from the
serialization tree. Visible layout geometry remains measured from the original
source; hidden/source layout reuses the measurement tree with raw source
semantics. The ordinary preservation path has a bounded seven-field raw tuple:
`box-sizing` plus `width`, `min-width`, `max-width`, `height`, `min-height`, and
`max-height`. It applies only to same-namespace normal-flow elements with
`display:block`, `position:static|relative`, `float:none`, a non-replaced
element, and raw `box-sizing:content-box`; every dimension must be a finite
non-negative `px` or `%` token or its property-specific `auto`/`none` keyword,
and at least one percentage must have positive padding-plus-border edges on
its axis. Root and pseudo-elements, replaced elements, descendants whose raw
formatting owner (including through `display:contents`) is flex/grid/table,
elements under `svg`, `math`, `pre`, `code`, or `table`, visual-rasterization
and KaTeX/Mermaid owners or descendants, and generated clones are excluded.
An eligible tuple preserves its six raw dimensions and `box-sizing`; only
`box-sizing` and `max-width` receive `!important` in this dimension path so
they survive native rules. Ordinary content-box values outside this tuple
retain the existing serializer behavior: finite pixels project to border-box
with CSSOM padding and border widths, while percentage and `calc()` values
retain the CSSOM `calc(semantic + edge pixels)` projection path. SVG, math,
PNG, pseudo-element, and other special geometry stays atomic; ordinary images
retain semantic width growth and `height:auto`. Raw `box-sizing` and dimensions
participate in initial, current, final, and warm freshness signatures, so equal
used geometry does not hide a raw semantic change. Raw context and
serialization clones are separate and bounded, and all temporary display,
attributes, and clones are restored or removed in `finally`; the visible-preview
serialization batch uses at most two deep clones (separate from any hidden-preview
measurement clone). Raw mirror refresh validates full element identity and
parent-child topology atomically before synchronizing attributes.
The ordinary portable, background, legacy, table, and ordinary-SVG mechanics
otherwise retain their existing limits, except for the documented detached
eligible-math SVG scene replacement and its reserved source-tree exclusions.

PNG Copy requires the modern Clipboard path. Construct deferred HTML and plain
text payloads and call `navigator.clipboard.write()` in the originating click
task before beginning serial rasterization and upload. Legacy Clipboard and a
synchronous modern setup failure perform no PNG upload and fail explicitly;
an asynchronous write or deferred-payload failure never falls back to legacy.
Clipboard success requires every conversion, selected-owner upload, deferred
payload, and browser write to succeed.

The visual rasterizer waits for document font readiness before encoding. It
resolves managed font roots from the approved
`previewEnhancement.assetBaseUrl` and approved KaTeX stylesheet URL supplied by
bootstrap, rather than inferring roots from arbitrary CSS suffixes. It embeds
only matching managed same-origin `@font-face` sources as data fonts in the
raster SVG; remote or unrecognized font URLs are omitted. For each matching
face, the first approved source in existing CSS order is the only source
downloaded and natively validated, while all retained weight, style, stretch,
unicode-range, and other face descriptors remain attached to their separate
faces; failure of that selected source fails conversion explicitly without an
alternate-source retry or fallback substitution. A required managed
family with no source face, invalid or rejected bytes, or failed browser-font
validation fails explicitly. Only nonmanaged or system families may remain on
the browser's available fallback font. Font fetch, response-body, cache, and
aggregate embedding limits remain bounded and cancellation or font failure
rejects the visual conversion. A successful PNG filename includes the lowercase
SHA-256 digest of its final bytes, so identical output is stable and different
output cannot collide solely on the visual kind.

Discover candidates in stable source order and rasterize them serially, with at
most 32 candidates. After each raster result passes the per-file and aggregate
limits, enqueue its selected-owner upload with backpressure and at most three
in-flight PNG uploads. Keep completed uploads keyed by candidate order and
replace visual clones only after every selected-owner upload succeeds, in that
same order. Use the current device pixel ratio clamped to `1..2`; each source
edge is `1..4096` CSS pixels. The encoding host and worker accept output edges
up to 8192 pixels after DPR scaling, with the same 16,777,216-pixel per-PNG
ceiling; increasing an edge must not increase this pixel budget. The transaction
is at most 33,554,432 output pixels. Each PNG must be non-empty
verified `image/png`, no larger than the authoritative image-upload `maxBytes`;
all PNGs together are at most 33,554,432 bytes. Each rasterization has a 10,000
ms bound and the conversion transaction has a 60,000 ms bound. Any
cancellation, stale Preview, invalid dimension or MIME, limit exhaustion,
timeout, rasterization failure, selected-owner upload failure, or Clipboard
failure aborts remaining in-flight uploads and rejects the whole deferred
payload. The result remains explicit about uploads that may already remain.
Default PNG pixel dimensions round each captured CSS dimension upward after
multiplication by the clamped device pixel ratio. Default pasted display
dimensions preserve the captured geometry.

The explicit `responsive-viewport` Mermaid mode is a narrow exception. An
auto-height owner with one direct, untransformed SVG may capture that SVG while
retaining the serialized owner. Require effective percentage SVG width,
automatic height, a finite renderer cap bounding the SVG, default meet behavior,
and proven horizontal auto margins. Validate the SVG against the owner's
content box, including centering and aspect ratio. A border-box owner may retain
its validated padding, solid background, borders and radius; a content-box owner
must have zero padding and border widths. Reject extra children, pseudo content,
background images, gradients, shadows, masks, filters, outlines, border images,
animations and ambiguous positioning or ancestor geometry. Reject unsafe
external SVG decoration, while preserving the SVG scene and all SVG viewBox
padding; never crop by painted pixels. Clear only the private capture clone's
external margins. This mode uses `ceil(svgWidth * DPR)` pixel width and
`round(pixelWidth * svgHeight / svgWidth)` pixel height; validate the actual
integer dimensions and all existing limits. Its retained-root IMG uses
the source SVG cap as an explicit pixel width, `max-width:100%`, automatic
height and the existing centering semantics. Preserve the serialized outer-root layout declarations;
this mode does not add an intentional-scroll width-check exemption. Record
the capture choice, selected SVG identity, root-relative bounds, dimension
semantics and centering before asynchronous cloning; keep that initial state
immutable and revalidate it at final freshness. Native aspect and pixel evidence
at DPR1/2 are required; geometry thresholds do not change. Math keeps its
established local overflow owner. Mermaid intrinsic captures retain their captured CSS width inside a bounded
local horizontal-scroll owner. Compensated captures retain responsive image
bounds inside that owner.

Marked intrinsic Mermaid owners use a batched native `ResizeObserver` content
rectangle for content-height admission. Border-box height includes scrollbar
allocation and must not substitute for that content rectangle. Missing, invalid,
or changed measurements fail explicitly; the existing `1/64px` tolerance stays
unchanged. A visible prepared payload retains its live observer until cache
replacement, invalidation, cancellation, or teardown releases it. Hidden
preparation releases its observer and measurement host at completion. A later
synchronous legacy or modern fallback may reuse only the accepted exact sizes
mapped to canonical Source identities after revalidating Source markup, width,
font readiness, style, layout, and geometry inputs against the new measurement
lease. This is reuse of validated evidence, not a new observation or cached
hidden DOM. Changed inputs reject the old evidence and require preparation.

Responsive Mermaid roots may scale a larger SVG viewport into the Preview.
Compensate that downscale only for a connected, paint-bearing, auto-height
Mermaid owner with no active animation or fixed physical/logical height. The
direct child SVG must fill the owner's content box, use default
`xMidYMid meet` aspect behavior, have no transform, padding, or border, and
differ from its intrinsic aspect ratio by no more than the browser's `1/64px`
layout quantum. Derive the uniform compensation from the smaller of the two
SVG-viewport-to-viewBox ratios; ambiguous geometry keeps its captured size. A
compensated PNG uses an auto-height responsive image presentation with
`width:100%`, `max-width:100%`, and `height:auto` inside the existing bounded
Mermaid wrapper owner; the image itself never carries a fixed pixel width. Mermaid
Gantt layout uses `useWidth:1200` with
`useMaxWidth:true`, so narrow Preview width cannot become the time-axis layout
width. Rendered Gantt, Sequence and Timeline roots use their single direct
SVG's validated role and final viewBox to retain intrinsic capture dimensions
and readable CSS scale, with local horizontal scrolling when wider than the
destination article column. Sequence and
Timeline widths are renderer output, not fixed plugin constants. The marker and
SVG role must agree; sanitized capture clones restore only that verified role.
Other diagram roles retain their existing responsive capture path. Code and
table projections remain the explicit local horizontal-scroll owners.

Intrinsic capture validates the default `xMidYMid meet` CTM against the smaller
rect/viewBox axis ratio, with projected diagonal residual and independent
rect/viewBox differences bounded by the existing `1/64px` layout quantum.
Finite positive scale, shear, explicit/ancestor transform, positioning,
internal clipping and authored-height gates remain independent. Capture uses the
intrinsic viewBox plus validated padding and solid-border edges, preserving
finite non-overlapping rounded solid root paint once. The generated image keeps
that capture's aspect ratio while its destination wrapper remains the bounded
local owner. For `mermaid-intrinsic`, it uses
`width:<capture width>px`, `max-width:none`, and `height:auto`. A 200px
capture is not upscaled in a wider column; an 850px capture retains readable
scale and reachable local scroll endpoints on mobile. Only the wrapper is
bounded by the article column. Compensated `mermaid-root` output keeps its
responsive owner bound. Invalid marked intrinsic geometry fails explicitly
without a narrow fallback.

Math capture uses a separately styled clone of the same Safe Preview source.
The adapter copies all safe computed dimensions and normal defaults into that
clone and does not apply portable serializer markers, empty `U+2060` spans, or
portable CSS rewrites. KaTeX, table, and pstrut computed dimensions and normal
defaults remain in the native snapshot; computed `table-layout` remains part of
it, and there is no authored-dimension preference rule. The clone is measured
before capture normalization. Unconstrained inline/block captures neutralize
root margin and positioning, remove max-size constraints, and use max-content
sizing with visible overflow to union source scroll dimensions, descendant
layout bounds, and the requested root size. Constrained inline roots preserve
their source viewport dimensions and max constraints for `hidden`, `clip`, and
`visible`; each axis is independent, so `autoX`/`hiddenY` expands X and clips Y,
while `hiddenX`/`autoY` does the inverse. This preserves the complete
display-formula extent, including a wide scrollable KaTeX formula. The measured
dimensions are rechecked against the existing
`1..4096` source edge and PNG pixel bounds, with fractional paint bounds
quantized once by flooring minima and ceiling maxima on the paint grid.

For every inline math root (`inline`, `inline-block`, or `inline-flex`), the
raster port receives the original Preview parent for line-box typography and
returns fractional `inlineLayout` allocation (`width`, `height`, `baseline`,
`paintOffsetX`, and `paintOffsetY`) plus optional `viewport` geometry
(`width`, `height`, `offsetX`, and `offsetY`) measured before capture
normalization, including custom `vertical-align` values such as `super`, `sub`,
and `middle`. PNG paint bounds do not define inline allocation. For ordinary
unclipped inline math (`overflow-x` and `overflow-y` neither `auto`, `scroll`,
`hidden`, nor `clip`), replacement swaps the source span directly with one
static `display:inline-block` `<img>` (no positioned wrapper or inner
`display:block` child inside an inline span, avoiding WeChat ProseMirror node
splitting during async image transfer): horizontal allocation deltas
(`paintOffsetX` and `width - (paintOffsetX + imageWidth)`) are folded into the
image's static `margin-left`/`margin-right` along with source `float`/`clear`,
while source `vertical-align:top` and `bottom` retain their original neighboring
line-box keywords. For every alignment, the image margin box has the measured
allocation height. Set the top margin to `paintOffsetY` and the bottom margin
to `height - paintOffsetY - imageHeight`. Baseline-relative modes align the
margin-box bottom with the measured `baseline - height` offset. When inline overflow
clipping or scrolling is active (`auto`/`scroll`/`hidden`/`clip`), replacement
keeps a single non-positioned `display:inline-block` overflow wrapper owning the
viewport dimensions, overflow axes, folded outer horizontal margins, and the
same measured margin-box alignment. The wrapper uses the viewport offset and
height to preserve the remaining vertical allocation. The
viewport uses layout containment to keep the child line baseline out of the
parent line calculation while preserving overflow on both axes. It contains one static-flow
`display:inline-block` `<img>` positioned via static `margin-left`/`margin-top`
offsets and `vertical-align:top` rather than `position:relative`/`absolute`.
Paint placement still uses only root-local union and viewport offsets; no fixed
offset is used. A missing, non-finite, or out-of-bound allocation is an explicit
baseline/rasterization failure and never falls back to CSS's unmeasured
baseline.

For fraction and table-like KaTeX geometry, the native clone retains every safe
computed dimension and normal default, including computed `table-layout`; used
table bounds remain measurable so the browser can recompute intrinsic layout.

Eligible math-block roots capture complete KaTeX visual wrapper trees at their
intrinsic bounds, including negative paint overflow, without MathML fallback or exterior
source-column allocation. Geometry measurement and SVG serialization use the
same content root. Source column width is not a lower bound for the PNG.
The sanitized original math-block remains the single decoration and local
horizontal-scroll owner: padding, borders, background, radius and opacity stay
on that owner once, rather than being baked into the PNG. Only its contents are
replaced. The block-level PNG uses auto side margins to center short formulas;
genuinely wide formulas retain reachable ends within the bounded owner.
Inline math retains its separate allocation, paint and baseline contract.
The native computed-style snapshot freezes one `content` or `full-root` math
capture plan, carried unchanged through the rasterization request and completed
upload to geometry, SVG serialization and replacement. Content capture requires
effective block display, proven auto/unbounded dimensions for every released
axis, and no inner shell clip/scroll/paint constraints. Typed OM supplies only
dimension semantics; the same computed-style traversal supplies paint values.
Unknown dimensions or supported paint constraints retain full-root semantics;
unsupported paint properties are not mandatory proofs. Authored inline displays
retain the inline contract; flex, grid and table roots retain full-root capture.
Missing or zero content geometry is an explicit size failure, never a fallback
to the source column width.

Upload each generated PNG through the Editor's already selected
`ImageUploadPort`: Image Hosting when `imageHostingEnabled` is true, or the
protected WordPress Media Library owner when it is false. A selected-owner
failure never switches owner or publishes a partial Clipboard payload. There
is no compensating delete; PNGs uploaded before a later conversion, upload, or
Clipboard failure may remain under that owner's retention rules and the failure
must report that possibility. Copy never changes Markdown, `post_content`, the
live Preview, metadata, revisions, or publication state.

## Portable serialization

Clone only the received Preview surface. Remove scripts, styles, controls,
CSS classes, and editor/source transient attributes. Keep valid fragment IDs
and SVG-internal IDs, safe image `src`/`srcset`, safe link URLs, and approved
computed typography/layout. Remove unsafe URLs. Non-allowlisted CSS background
URLs become `none` layer slots while safe colors, gradients, and layer order
remain.
Portable output retains the safe computed inherited typography defaults that
WeChat would otherwise replace, on each node and pseudo-element:
`font-style`, `font-variant`, `font-stretch`, `letter-spacing`,
`text-transform`, `white-space`, `text-indent`, `text-shadow`, `tab-size`, and
`list-style-position`; layout defaults remain omitted. Anchors retain their
computed `text-decoration`, including `none`, rather than inheriting a
destination platform default. Because WeChat's editor unwraps external `<a>`
elements on paste, finalization also protects direct generated text-leaf
`<span>` children of HTML `<a>` elements: idempotent text-presentation
declarations (`color`, `text-decoration`, `font-weight`, `font-style`) are
copied onto those leaves while remaining on `<a>`, and non-inherited
box-decoration declarations (`border-bottom*`, non-zero `padding-bottom`, solid
non-gradient `background-color`, and non-zero `border-radius` without other
visible borders) move from `<a>` onto those leaves when `<a>` wraps bare text
cleanly (ignoring generated `aria-hidden` pseudo markers) and is not owned by
the inline-pseudo-paint link bridge, avoiding double borders or paint when `<a>`
remains intact. Existing styled inner elements (`<span>`, `<code>`, `<strong>`,
`<em>`) and explicit leaf overrides are never clobbered, and plain-text output
remains unchanged. For this portable text rule, `overflow-wrap`
alone preserves its computed source value with
`!important` to outrank WeChat's global `word-wrap:break-word!important`
alias; there is no blanket `!important`, platform-value hardcoding, extra
computed read, or native PNG capture change.
For non-SVG, non-pseudo `<sub>` and `<sup>` elements with computed `display:inline` (alongside task
checkbox owners and empty decoration pseudos), portable style serialization
strips any zero line-height segment from the `font` shorthand and omits zero
`line-height` declarations so Normalize-style `line-height: 0` rules do not
trigger WeChat's `#1.3 line-height` structure warning; non-zero line heights,
block script elements, ordinary elements, task checkbox text pseudos, SVG nodes, and native PNG
capture remain unchanged. For a task checkbox pseudo whose parsed content is a
single checkmark/cross glyph (`✓`, `✔`, `✕`, `✖`, `✗`, `✘`), when its computed
font stack relies on a non-system `@font-face` or non-sans-serif family that
WeChat cannot load, portable style serialization normalizes the `font` shorthand
family list and `font-family` to a portable system sans-serif stack while
preserving size, weight, line-height, and already-portable system sans-serif
declarations unchanged.

For ordinary flow elements and generated pseudo-elements, map computed logical
`text-align:start` and `text-align:end` to physical `left` or `right` using the
source direction from computed style, the nearest `dir`, or the document. The
bounded raw tuple above is the only ordinary percentage-preservation exception:
its six dimensions and `box-sizing` are emitted as raw values, with
`!important` only on `box-sizing` and `max-width` in this dimension path. For
ordinary content-box values outside that tuple, WeChat's `border-box` rule is
handled by the existing projection path: finite pixels receive padding and
border widths, and percentage or `calc()` values retain CSSOM projection.
Intrinsic values and SVG, Math, KaTeX, and Mermaid special-layout geometry
retain their existing values.

Materialize only bounded same-origin theme backgrounds as data images. Preserve
repeating backgrounds as CSS instead of flattening them. For a non-repeating
multi-layer background retain gradients and materialize every safe image in
CSS paint order (lower layers earlier in DOM, upper layers later, all preceding
host content) with its matching size and position.
Expand and compact `background-repeat`, `background-position`, and
`background-size` with CSS repeated-final-layer semantics after removed layers.
Preserve omitted/`auto` intrinsic sizing, `cover`/`contain` object-fit
equivalence, numeric size tokens, four-value edge offsets, and `max-width:none`
for fixed decoration images. Generated image dimensions must not be overwritten
by generic responsive media rules.

For a visible HTML `<hr>` whose computed background is a single safe static
`data:image/svg+xml` URL, both asynchronous and synchronous serialization
capture a strictly validated static geometric SVG AST (`svg`, `g`, `path`,
`circle`, `ellipse`, `rect`, `line`, `polygon`, `polyline` only; finite bounded
numeric attributes and safe solid colors; no scripts, event handlers, external
references, `url()`, `foreignObject`, `use`, `image`, `style`, `text`, or
animation) and project the finalized `<hr>` clone into a portable responsive
`section` flexbox container (`max-width:100%`, preserved semantic margins,
explicitly retained `box-sizing:content-box` when present rather than forcing
`border-box`, responsive width, height, and opacity, with no fixed desktop width
override and no plain-text artifacts) holding inline `<svg>` tiles sized and
distributed from `background-repeat`, `background-size`, and
`background-position` on physical axes. Preserve SVG stroke width, dash lengths,
and positive opacity values at round-trip precision, require fillable
polylines/polygons to enclose area, and admit stroked zero-length
lines/polylines/polygons only when effective `stroke-linecap` is `round` or
`square`.
`contain`, `cover`, and single-`auto` sizes resolve the tile aspect ratio from
intrinsic width and height when both are present, otherwise from the `viewBox`
ratio. `preserveAspectRatio` controls the SVG artwork inside that tile; `none`
and `slice` preserve the full slot viewport. An intrinsic fit retains its
letterboxed viewport for internal alignment and clipping. If repeat needs more
than one letterboxed tile, keep the ordinary divider.
Ignore floating-point noise symmetrically when comparing tile dimensions,
counting spaced tiles, or checking scaled `cover` bounds against the divider in
pixels. Evaluate tile placement, clipping, and vertical repetition against the
background positioning and painting areas: admit a padded or bordered divider
when its single positioned tile fits inside and aligns identically with the
projected content box, and keep the ordinary divider when vertical or horizontal
repetition, asymmetric insets, or clipping cannot be reproduced faithfully or
when `cover` cannot guarantee an uncropped box across narrower destinations. Unsafe, unsupported, multi-layer, invalid, or
oversized SVG data URLs remain stripped to `none`. Source `<hr>` SVG background
inputs participate in freshness signatures so style changes invalidate prepared
payloads.

An empty generated pseudo retains an invisible whitespace carrier only when no
image child is actually materialized, except for the task checkbox paint path
defined below. A safe non-repeating raster child itself keeps the pseudo clone
non-empty, so adding a preceding whitespace Text node is forbidden: a block
materialized image would otherwise start after the inherited line box and paint
outside the pseudo's fixed geometry. Repeating raster backgrounds, gradients,
colors, shadows, filtered SVG/remote URLs, and other CSS-only empty decorations
still retain the whitespace carrier because they do not append an image child.
Omit an out-of-flow (`position: absolute` or `position: fixed`) empty or
whitespace-only pseudo-element without SVG content when its computed `transform`
collapses painted 2D area to zero (singular 2D `matrix(...)`, dependent 3D basis
vectors in `matrix3d(...)`, a singular projection in the pasted flat context, or
an explicit zero-scale function in a planar CSSOM transform list). WeChat
strips positioning on Save+Refresh and
turns zero-area overlays into phantom normal-flow blocks. Preserve non-singular
transforms, authored textual pseudos, and normal-flow (`static`/`relative`)
pseudos whose layout box participates in Preview spacing. Host `transform-style`
and `perspective` are absent from the exported context. Zero-angle and pure Z-axis
pseudo rotations retain the flat projection. Preserve a candidate conservatively
when its independent `rotate` cannot be parsed or may tilt it out of plane.
Pseudo transform, rotation, and the zero-area decision participate in freshness
across root and non-root elements.

Eligible static inline pseudo paint is captured once while the existing
asynchronous or synchronous XHTML style walk already owns the computed owner
style. Hidden and rasterized roots, and Source subtrees removed by the existing
omission/SVG identity owner, contribute no candidates. After math, SVG, PNG,
and structure transformations finish, the surviving raw inventory is admitted
and bound through `GENERATED_PSEUDO_CLONE_OWNERS` and
`WECHAT_STRUCTURE_REPLACEMENTS`; a missing or duplicate final marker fails
explicitly. One atomic apply installs the detached SVG paint and link bridge,
preserving original anchor attributes, child identities, and plaintext with
rollback on failure. Admission receives the actual measurement or transition
readiness owner and the original Preview Source freshness owner. The existing
full CSSOM fidelity signature is also compared at Blob and post-write
transaction boundaries; DOM mutation freshness alone is insufficient.
Textual pseudo content remains unchanged. The modern and synchronous serializers
use the same actual-appended-layer decision.

Single empty-decoration theme images stay direct normal-flow `<img>` children to
preserve intrinsic decoration footprints. Inline phrasing hosts
(`display:inline`) keep safe inline `data:image/*` CSS backgrounds instead of
inserting block-level backdrop carriers that would split inline text flow.
Materialized overlays behind content, multi-layer stacks, and `cover`/`contain`
layers on eligible container hosts use normal-flow `aria-hidden` backdrop
carriers. A flow-root shell with the host's top padding as its height and the
opposite top margin consumes zero flow space, emitting responsive negative
percentage horizontal bleed only when the host is a block-level container with
an exact horizontal content-box fraction (zero horizontal border, zero
horizontal margin when `width:auto`, unclamped `min-width`/`max-width`, and no
non-zero fixed `px` padding mixed with percentage padding), falling back to
resolved pixel bleed otherwise. The full-height inner
flex paint box overflows the shell and uses left-to-right axes, so sibling
margins and content direction are preserved. It wraps a non-positioned slot
`<span>` and static `<img>`
with no `position:absolute`, no `z-index`, no `transform` on `<img>`, and no
`line-height:0`, so native WeChat Paste/Save `position` stripping and `<img>`
static-wrapping cannot displace the backdrop or inflate host height. When a
`flex`/`inline-flex` host carries a materialized overlay, convert the outer host
to `block`/`inline-block` and move its flex-container declarations and original
children into a following `isolation:isolate` flex wrapper so prepended backdrop
carriers stack behind the content row without collapsing flex-item margins or
changing DOM paint order. Detach generated backdrop carriers during connected
plain-text measurement and restore them before final checks so `text/plain`
stays unchanged. Normalize percentage positions before centered-axis
composition; follow CSS missing-axis defaults for one-token positions and axis
order for keyword/offset pairs. Do not reactivate fixed/sticky positioning;
neutralize stale offset declarations when a source host was `fixed`/`sticky`.
Preserve safe non-root decoration dimensions, positioning, flex sizing,
float, overflow, box sizing, borders, and quoted-literal pseudo-element
decoration. Omit `attr()` and counter pseudo content. Exporter-owned
`aria-hidden` and `leaf` markers may remain.

Keep only the KaTeX `.katex-mathml` fallback tree removed. On the PNG-disabled
portable path, an eligible outermost KaTeX owner is omitted from the legacy math
static-flow projection and is replaced later in the detached clone by its
atlas-backed SVG scene after structural finalization and before the surrounding
preparation's final source and signature checks. True-inline,
non-KaTeX, and non-eligible math retain the visual tree plus the existing math
static-flow owner, which freezes source evidence before binding it to the clone. It
projects only measured negative-top KaTeX vlist rows with positive pstruts:
Typed OM must prove `bottom:auto`, while the CSSOM used bottom may resolve to
the opposite of top. Vertical margins, padding, and borders remain zero;
finite horizontal margins, including negative script spacing, remain unchanged.
The projection replaces relative top with paired vertical margins. Row-owned
SVG transitions require exact Typed OM auto physical/logical insets and the
existing holder, size, and same-rect proof; a used pixel inset is not proof of
an authored offset. Neutral or unproven groups retain their existing geometry.
For an originally empty, border-painted KaTeX inline-block, the exporter records
its own word-joiner carrier identity. The same frozen math plan may preserve
that empty box's baseline with hidden overflow and the captured source box
sizing only after its static, baseline, horizontal-writing, finite-geometry,
paint, pseudo, animation, and exact-clone checks pass. Keep the carrier and
source dimensions, borders, and row margins; do not compensate with offsets or
font sizing. Original emptiness is a constant-time child-node fact, and PNG
conversion bypasses this transition. Apply validates carrier identity again and
uses the existing atomic style rollback. Admission does not establish
destination fidelity without native saved-Reader verification.

Preserve hidden SVG `defs` required by visible
clip-path, mask, gradient, or filter references; discard unrelated hidden
nodes. An OFF Mermaid SVG admitted by the existing intrinsic-scroll geometry
owner retains its frozen positive pixel max-width cap instead of the generic
responsive rewrite. Apply this only to the final, identity-verified scroll
owner after structural normalization, using the existing owned-scroll marker;
invalid intrinsic caps fail explicitly. PNG conversion and other Mermaid
layouts retain their existing paths.

For a sanitized `filter:` declaration on a true SVG node, promote the value to
the SVG `filter` presentation attribute and remove the inline declaration,
including an explicit `none` that must replace a stale attribute. Require both
the source and clone to use the SVG namespace; ordinary HTML and HTML inside a
`foreignObject` are excluded. Ordinary SVG nodes keep this compatibility path
when PNG conversion is enabled, while a native PNG-owned root keeps its existing
rasterization owner.

Keep ordinary non-math SVG and ordinary inline media responsive without changing
an inline element's display, captured width, or margins: retain its width while
emitting `max-width:100%!important` and `height:auto!important`. Explicit
atomic icon and inline-math owners remain excluded. For ordinary block `img`
and `video` with a finite effective width cap, emit
`width:<effective cap>px!important`, `max-width:100%!important`, and
`height:auto!important`; the cap preserves desktop sizing while the percentage
bound lets a narrow 320/375px article column shrink the media. If a block video
has percentage or auto width and no finite intrinsic width is available, retain
its width declaration and emit `max-width:100%!important` and
`height:auto!important`. After safe computed styles and
pseudo-elements are captured, normalize copied article, div, and blockquote roots to portable
sections. Preserve blockquote borders, backgrounds, spacing, nested children,
and plain-text order; leave the source Preview unchanged.
For an admitted absolutely positioned text decoration on an auto-sized normal
block quote, project a static zero-area float before a separate SECTION that
retains the original padding. The outer SECTION keeps quote paint and spacing;
the float keeps the captured marker position without allocating an extra row
when native Save removes absolute positioning. Preserve percentage padding on
the inner carrier rather than subtracting source-column pixels from marker
offsets. Admission falls back to the ordinary pseudo-element path for RTL quotes and
rejects responsive or opposite-edge pseudo anchoring, unsupported owner sizing
and incompatible geometry before projection. In
horizontal writing, physical and logical owner width caps must describe the
same admitted axis; the neutral `none` and full-column `100%` cases are valid.
Read and freeze every physical and logical pseudo sizing bound explicitly; an
absent value is not proof of an unconstrained decoration. Capture
immutable inputs before asynchronous work, and validate final marker text,
font, paint and owner identity after structural replacements. Canonical source
freshness reads source evidence only; creating a transaction plan must not
change it. The shared Phycat
nested-quote rule uses authored percentage padding tokens
(`--easymde-portable-padding-left` and `--easymde-portable-padding-right`).
The serializer validates those tokens and emits ordinary
`padding-left`/`padding-right` declarations so saved articles remain
container-relative only while the authored portable rule still wins the CSS
cascade. It records the qualification and effective padding in freshness; an
inline, logical, shorthand, higher-specificity, or `!important` override
falls back to the effective source padding instead of silently replacing the
Preview semantics. Uncertain padding-affecting selectors still trigger this
fallback. A rule with only color declarations and no padding-affecting children
does not affect qualification. Disabled stylesheets and stylesheets with
nonmatching media are skipped before rule access. The per-property cache checks
sheet identity, disabled state, and top-level media text. It samples live media
queries for the sheets, rules, and imports encountered during compilation,
including when the viewport dimensions are unchanged. Rebuilding replaces the
set of queries and reuses queries still needed by that index. Empty media and
`all` need no query object. Rule edits inside an existing sheet require a
semantics refresh, as with other in-place CSSOM rule edits. Readable `@scope`
and `@container` groups are skipped only when their complete subtree has no
possible padding declaration.
The index treats `all`, both logical padding axes, same-rule logical/reset
declarations alongside the portable token, and pending-substitution CSSOM
padding declarations as possible horizontal padding overrides because vertical
writing can map block padding to either side and `all` resets padding.
The index still falls back for padding in a context-dependent group or when
it cannot inspect a rule. Viewport functions such as `clamp()` and `calc()` are not
portable through the WeChat editor because its Save path removes them. Wrap
text leaves and encode code-line breaks while keeping each source line
non-wrapping.
Consume exactly one terminal LF or CRLF inside the copied `pre > code` before
materializing breaks: the source preformatted terminator does not paint an
extra row, while a terminal `br` plus empty `nobr` would. Preserve additional
intentional blank rows, nested token styles, indentation, and trailing spaces;
never change the source Preview, Markdown, or plain-text Clipboard output.
Group the existing copied code-line nodes in one block, intrinsic-width span
inside `code`, with a full content-width minimum and preformatted whitespace.
This preserves logical line breaks when WeChat rewrites the outer code's
whitespace, without adding a second scroll owner or changing token nodes.
Width checks use the code content box, excluding its border and padding.
Within copied `pre > code` only, protect eligible hash-token boundaries with
U+FEFF using WeChat's observed topic stop-character rule. Resolve the next code
point across syntax spans within the same normalized code line, never across
lines; retain authored FEFF and emoji variation/keycap sequences. U+2060 is
not a topic stop character. Body text, links and inline code are unchanged.
Track only changed Text nodes on the exclusive normalized root. Capture HTML
before plaintext measurement; temporarily restore their original values inside
the measurement `try` and restore their final encoded values in `finally`,
including generated spacing protection. Never globally strip authored FEFF.
Retain raw CSSOM `auto` and finite full-percentage margin tokens for ordinary elements, eligible
static/relative flow pseudos, and outermost ordinary/Mermaid SVG roots instead
of freezing the source viewport's used pixel margins. Other expressions retain
their existing used-value behavior. Only the four margin
axes change; fixed authored margins and other computed declarations remain
intact. Absolute pseudos, nested/internal SVG, and math/KaTeX geometry are
excluded. Raw margin semantics participate in initial, current, final, prepared,
and fallback freshness keys, so equal used pixels do not hide an `auto` to fixed
change. Refresh the raw style snapshot at each guarded serialization/signature
phase; never modify the live Preview or introduce fixed destination widths.
For ordinary elements, preserve a transportable raw `transform-origin` semantic
from the raw dimension context: the default center, axis keywords, percentages,
and explicit pixel origins remain relative to the pasted element's own box. The
measured pixel used value is retained only when the raw grammar cannot be
validated. The asynchronous and synchronous style serializers share this owner,
and its raw semantic participates in ordinary fidelity freshness signatures so
equal used pixels with different source semantics are not reused.
The generated, empty absolute `pre::before` frame decoration uses a portable
normal-flow header in the copied tree with `direction:ltr` so traffic-light
dots keep their physical left anchor under RTL. Its band transfers the source's reserved
top padding; offsets, margins, dimensions, borders, and paint come from the
effective source styles. Only copied PRE top padding is transferred, and code
padding remains intact. Neither header nor marker depends on positioning that
the WeChat reader removes. Missing geometry, a nonpositive band, or a vertical
offset outside that band fails explicitly. Nonabsolute, hidden, absent, and
textual pseudos retain their existing behavior. Exclude only these generated
paint-only headers from connected plain-text measurement after HTML capture.
Within the dedicated generated frame-marker owner only, replace a sole Text
node containing one ASCII space with U+2060 so native Save retains its paint.
Keep other marker content, ordinary whitespace, other pseudos, Source and all
frame styles unchanged; the paint-only header still adds no plaintext character.
The PHP-generated H1-H4 prefix/content/suffix template may preserve an empty
painted prefix or suffix with one U+2060 Text node. Identify the complete
ordered non-special-layout template in the paired Source/clone walk; require an
empty Source prefix or suffix, finite positive geometry, its own visible
computed state, and visible retained paint (background paint, a visible border
edge with positive width, or a visible non-zero `box-shadow`). Measurement-host
opacity does not suppress a valid candidate. After normalizing text leaves,
append only to a marked prefix or suffix still contained in the output and
still empty. Keep image, pseudo, authored, hidden, transparent and ordinary
nodes unchanged. Both template prefix and suffix visibility participate in
freshness. Root-scoped export Text records restore its empty original value
during connected plaintext measurement and restore encoded values in `finally`,
alongside the fenced-code records; this must add no plaintext character or line
boundary.
The paired pseudo serializer may apply the same transport to a generated
normal-flow (`block` or `inline-block`) H1-H4 `::before` or `::after` whose
parsed content is empty or whitespace-only, whose visible box has positive
emitted dimensions (preserving raw positive bounded percentage `width`/`height`
for normal-flow pseudos), and whose emitted CSS retains paint after URL
filtering or materialization. Retained paint is background paint, at least one
border edge with a visible color and positive emitted width (excluding explicit
`none`/`hidden` styles), or a visible non-zero `box-shadow`; zero-alpha
transparent edges supply geometry only, while nonzero-alpha colors count as
visible paint. A shadow with no offset or blur requires positive spread in both
inset and outset modes. A shape whose paint is transparent, hidden, or zero-extent stays
on the existing path. Root, special-layout, textual, hidden,
absolute/fixed/sticky, zero-size, and unexportable pseudos remain on the
existing path. Replace only
the generated clone's whitespace Text (space, tab, or non-breaking space) with
one U+2060 glyph, and register its original whitespace content and the encoded
glyph with the same root Text owner. Heading `::before` and `::after`
visibility inputs and raw normal-flow pseudo percentage dimensions participate
in freshness without widening unrelated pseudo signatures.
The canonical `pseudoContent()` boundary decodes CSSOM quoted strings with CSS
character escapes before this qualification: up to six hexadecimal digits and
one following CSS whitespace code point form one code point (`\9 ` and
`\000009 ` both become U+0009, while `\a ` becomes a newline). Escaped quotes
and a literal backslash retain their CSS string meaning, so newline, authored
text, and literal `\\9 ` content remain textual and never enter the generated
whitespace transport.
Eligible empty H1-H4 `::before` decorations whose solid paint extends left of
the heading use a heading-local normal-flow carrier in the copied tree.
Qualification requires joint evidence: explicitly visible Source and pseudo,
finite opacity in `(0,1]`, a relative untransformed Source containing block
with zero borders and nonnegative top/left padding, a finite pure two-dimensional
pseudo translation, finite composed negative left extent, positive finite
paint width and height, zero pseudo padding and borders, and no image, shadow
or filter. Required offsets and margins must also resolve without fabricated
values. Zero-area, hidden, unsupported, invalid or unresolved candidates keep
their existing serialization path; they do not create a conversion expectation.
Derive the copied heading reserve and zero-outer-width float margins from the
Source extent, width and padding. Preserve paint, radius, opacity and used
vertical placement without adding article-wide padding or a fixed width.
Capture the exact cloned heading, carrier and expected geometry during the
paired walk; finalization checks their containment, parent and paint rather
than matching heading ordinals or arbitrary descendants. An established
conversion whose carrier or required paint is lost fails explicitly.
The generated paint-only carrier uses the existing root-scoped Text owner
with an empty original value and U+2060 transport. HTML capture precedes
plaintext normalization, which restores and then reinstates only that owned
Text record. Source remains unchanged. This transport requires independent
native Paste/Save retention verification; PRE or heading-after evidence does
not prove this before-carrier's native behavior or cross-width fidelity.
For eligible empty absolute heading `::after` bars below the heading border,
the shared normal-flow projection preserves the gap to the following content
using the existing adjoining-margin calculation. When walking into a
following block, a leading in-flow `inline` or `inline-block` with a finite,
positive first box ends the margin chain just like direct text. Keep the
adjoining block margins already found and exclude the inline box's margins.
An unmeasurable leading box or an out-of-flow child retains the conservative
fallback. The following sibling itself must still meet the block admission.
The exporter-owned portable root projection adds `max-width:100%` and
`margin:0 auto` after computed Preview styles, and clamps finite positive pixel
`padding-left` and `padding-right` values exceeding `16px` on the serialized
root `<section>` to `16px` so wide desktop theme side padding cannot crush
narrow mobile WeChat Reader columns; values at or below `16px`, non-pixel
values, vertical root padding, borders, backgrounds, and descendant padding
remain unchanged. This root-level declaration step is separate from
hidden-surface measurement, whose lease retains the original paper geometry; it
does not encode a fixed MDNice spacing value.

## Layout and special content

Mermaid `foreignObject` labels are a scoped SVG compatibility boundary. Give
Mermaid roots and label containers visible overflow, use non-wrapping semantic
`nobr` structure with zero-width word-joiner markers, intrinsic `max-content`
sizing, and expand numeric label boxes around their original center by at least
32px or 1.5x. The markers are removed from modern plain text. Once the Mermaid
scene is rasterized, intrinsic output preserves its captured CSS scale and
uses the bounded Mermaid wrapper for local horizontal scrolling. Responsive
and compensated output retain their responsive image bounds. No overflowing
label child may expand the article width. Do not apply these rules to ordinary SVG or
KaTeX geometry.

Tables and long display formulas own horizontal overflow; no exporter wrapper
may impose whole-article height or vertical scrolling. Ordinary Markdown tables
keep intrinsic `max-content` sizing inside a real block scroll owner, so short
tables fill the bounded column and wide rows scroll. A geometry-derived
full-width classification means only the table's `min-width:100%` fill-column
lower bound; it must not force `width:100%` or `max-width:100%` over intrinsic
content. Any explicit source table `min-width` remains authoritative, and a
source `display:block` table shim retains its block-sized responsive owner.
The classification is cached per source table while immersive source mode hides
Preview and replaced on a later visible refresh. Preserve theme table-shim
inputs (`display:contents`, `container-type`, and `100cqi` pseudo geometry)
during capture. For an admitted native-grid shim, finalization changes only the
final `TABLE` display to `table`; retain its existing block scroll `SECTION`,
sizing, paint, overflow and generated caption-marker declarations unchanged.
Ordinary table inputs participate in synchronous and yielded fidelity signatures,
including PNG-enabled Copy. Capture the transaction guard after the effective
serialization root is ready; keep its connected measurement and Source matching
through Blob delivery and post-write checks. Skip only the existing explicit
hidden/rasterized serialization boundaries; a visible unreadable native-grid
candidate fails.
Cancellation remains in the completion race after both Blobs resolve, so terminal
cleanup does not wait for a stalled native write or its timeout. A late native
completion cannot turn the cancelled transaction into success.
Task-list state must
survive the native importer's removal of form controls. Materialize recognized
task markers from the current settled Preview paint into safe static Clipboard
output; preserve checked state, effective opacity, geometry and text alignment.
For visible task-checkbox geometry, raise each task scope to the outermost
`ul`/`ol` contained by the source Preview root, deduplicate roots by element
identity, remove nested redundant roots, and deep-clone each retained list so
ordinary predecessors and nested list flow remain measurable. Keep the source
geometry reference and existing geometry assertions; unavailable or mismatched
geometry remains an explicit failure.
Task marker properties are normalized to one
`list-style-type:none!important` and one `list-style-image:none!important`
declaration before structural projection. A complete task list, meaning every
direct child item is a registered task item, is additionally projected to
destination-safe block structure before HTML capture: the `ul`/`ol` wrapper and each of its task items
become `section` elements that adopt the original attributes and children, so
every registered clone, static allocation, caption run, and caption structure
resolution keeps its identity. Each converted section replaces `display` and
`list-style-type`/`list-style-image` with `block`/`none!important` while keeping
the copied size and spacing declarations, and `start`, `reversed`, and item
`value` attributes survive on the converted structure. Ordinary lists without
an admitted nested subtree keep native list markup. An admitted ordinary
nested `ul` subtree is a bounded native-structure projection: the nested `ul`
becomes `section[role=list]`, each descendant `li` becomes
`section[role=listitem]`, and the outer `ul`/`li` plus all copied attributes and
child identities remain in place. The same projection runs in yielded and
synchronous serialization and is independent of whether an optional empty
absolute `::before` solid stem passes its separate geometry admission. Stem
paint is admitted only when the source owner has the approved zero-border and
zero-padding, auto-height flow, finite first/last direct child border edges,
non-negative margins, and no inline, float, transform, clearance,
fragmentation, authored inline text, or unsupported paint semantics; its
source-relative offsets become one neutral wrapper gradient. Admission also
covers unordered lists whose `list-style-type` is a static quoted string and
unordered items with `list-style-type: none` whose `::before` is a proven
visible, static inline text marker. Tasks, `ol`, counters, `list-style-image`,
unsupported pseudos, and mixed unsupported list trees stay on the existing path. The exporter never emits `ol > section`; projecting a
mixed list into task sections plus rebuilt ordinary list runs inside a legal
block container remains UNVERIFIED. Never change source controls, invent platform colors or
emoji, duplicate native list bullets, or keep an INPUT as proof of a
destination-visible state. An empty unchecked generated owner receives one
unstyled `aria-hidden` carrier containing the U+2060 word joiner after
static-flow allocation; the exporter registers that glyph for per-node
plain-text restoration so it preserves native Save state without changing
geometry or visible plain text. Do not use an ASCII sentinel, zero-font style,
or explicit `line-height:0`: WeChat's structure checker reports those hidden
transport variants as formatting problems. The word joiner keeps the owner
non-empty while the carrier remains visually inert. Empty task paint layers use
a separate in-span transport contract: a materialized task pseudo clone whose
parsed content is empty replaces its layout-time ASCII space with one U+2060
word joiner inside the captured styled paint span after static-flow allocation.
The exporter registers that exact text node for per-node plain-text restoration,
so the native Save path retains the styled paint span without a new sibling
carrier, extra box, allocation change, or visible plain-text change. A paint
layer with authored text, image, or SVG content keeps its own content and is
left unchanged. If a registered task paint layer is childless at finalization,
serialization fails explicitly instead of emitting a decoration span that the
destination can silently drop. Verifiers must treat an owner's unstyled
carrier as transport structure; the styled in-span U+2060 remains the paint
layer. Remove arbitrary form
controls. A marker that
cannot be faithfully represented fails
explicitly rather than silently losing state; native-appearance themes require
their own verified normal path before all-theme acceptance. Retain each source table's authored/computed
`min-width`; only the generated scroll wrapper owns `min-width:0`, so the
table's intrinsic width is not compressed. Preserve source and table RGBA
colors from computed source styles without platform or theme color hardcoding.

The generated table scroll section, its exporter-owned `table`, the registered
block-math scroll root and its generated block-math vector `section` carrier,
the intrinsic/compensated Mermaid scroll wrapper, and the direct code scroll
owner declare `data-ignore-width=""` after source attribute sanitization.
This is WeChat's documented intentional-local-overflow metadata; WeChat's
`#1.4 width` check inspects the wide element directly as well as its scroll
owner, so both the generated table scroll wrapper and its owned `table`, and
both the outer block-math scroll owner and its fixed-width vector `section`
carrier, declare `data-ignore-width=""`. It changes neither geometry nor
content. Never inherit this attribute from untrusted Preview content or emit it
on the article root, PRE/header, or an arbitrary element merely because its CSS
scrolls. Unowned overflow remains detectable. Real destination verification must
prove complete local scrolling, unchanged desktop/phone paint, and an unmarked
overflowing negative case.
The [official WeChat plugin specification](https://developers.weixin.qq.com/doc/service/guide/product/plugin_spec.html)
owns the destination marker semantics. Independently, untrusted source
`data-ignore-dm` attributes are stripped with transient attributes before
finalization; at the end of `finalizeMarkup()`, the exporter emits
`data-ignore-dm="text-bg-gradient"` only on finalized non-SVG elements whose
effective inline `background` or `background-image` declaration contains a CSS
gradient function, exempting intentional gradient surfaces from WeChat's
`#4.1.2 darkmode-no-gradient` check without affecting plain or SVG nodes.

## Failure and evidence

Private performance diagnosis uses fixed `easymde.wechat.copy.*` and
`easymde.wechat.rasterizer.*` User Timing names, numeric start/end times and
primitive kind, sync/async and terminal metadata. Clipboard candidate spans may
include their actual bounded ordinal; rasterizer spans correlate through the
enclosing serial candidate interval and do not invent an ordinal. Clear each
named measure immediately after emission. Unsupported timing must not change
the operation result, reads, scheduling, upload or Clipboard calls. Collect
measures and Long Tasks on the same document timeline with bounded observers;
record visibility transitions and report truncation. Async spans are elapsed
waits, not CPU measurements. Never include source, URLs, DOM, credentials or
content-derived identifiers in these measurements.

Copy success is reported only from the real browser result. On every legacy-path
exit restore temporary DOM, Selection, Focus, and Scroll. Do not mutate article
state. Adapter or preparation rejection remains explicit failure; no partial
payload is published, and an admitted vector owner never falls back silently to
the plain portable tree after atlas, capture, scene, or installation failure. A
WordPress Image Hosting action-Nonce rejection is a
whitelisted pre-write failure and reports `sideEffects: none`; arbitrary 403s,
unknown service codes, provider failures, network loss, Abort, invalid responses,
completed uploads, and mixed concurrent outcomes remain possible residual writes.
Never expose raw rejection messages, response bodies, credentials, or stacks.
Unexpected synchronous or asynchronous Clipboard adapter exceptions use the
fixed privacy-safe `wechat-copy-unexpected-error` diagnostic. If that result
arrives after session disposal, the session records that cause first and then
the fixed `wechat-export-completed-after-teardown` lifecycle diagnostic while
still suppressing every late UI status; an ordinary typed late result records
only the lifecycle diagnostic. Tests must cover
modern/legacy HTML parity, activation
timing, deferred failure, unsafe URL/style removal, theme-image timeout and
retry, hidden textual pseudo suppression across both Clipboard paths, Mermaid
non-ASCII labels, KaTeX/SVG preservation, table/formula overflow,
hidden-surface behavior, concurrent requests, active-surface changes, and
teardown. PNG-conversion tests additionally cover strict configuration and
transfer migration, exact candidate classification, no-upload background and
legacy paths, write-before-work activation timing, selected-owner dispatch,
limits, serial order, stale/cancel/timeout/failure behavior, residual-upload
reporting, ordinary/immersive invocation, native math margin and scroll-bound
capture, native `inlineLayout` allocation, optional viewport geometry, local
paint offsets, and paint-grid quantization, inline baseline variants and
explicit baseline failure, generated-image sizing inside the HTML overflow
owner, and single-owner block spacing. Use semantic readiness, not fixed
sleeps, and record unverified browsers or destination behavior honestly.
Native outside list markers with zero logical-start padding receive only a
browser-measured logical-start gutter in copied output so a destination root
with clipped overflow cannot hide them. Preserve native list tags, marker type,
`start`, `reversed`, item `value`, nesting, and hanging indentation. Existing
positive padding, task lists, custom counters/images/pseudos, mixed directions,
and non-horizontal writing remain unchanged. Measurement uses a temporary
native marker probe, participates in freshness, cleans up on every exit, and
fails explicitly when geometry is unavailable.
For ordinary native `ol`/`ul` markers, the portable serializer copies computed
`::marker` foreground color, font weight, and font size only when they differ
from the item's text. After structural normalization, surviving native `li`
clones and nested-list `section[role=listitem]` replacements that still draw
native markers carry those values for marker inheritance. The nested-list
projection transfers the sampled paint to the replacement before finalization.
Direct content keeps its original text paint through existing text leaves and
child styles.
No marker glyph, stylesheet, or replacement numbering is emitted. The same
paint inputs participate in prepared-payload freshness on both Copy paths.
Task owners, custom marker content, counters, marker images, and non-native
types keep their existing handling. This paint transfer is independent of the
zero-padding gutter measurement and does not change Preview.
An exporter-generated direct text leaf immediately following a proven visible,
static inline `LI::before` text marker (including after that `LI` is projected
to `section[role=listitem]`) omits the internal `leaf` attribute and
keeps ordinary inline display. This prevents WeChat from upgrading that one
text run to a block `SECTION`; every other generated or authored leaf retains
the existing path. Eligibility is generation-owned and excludes tasks,
positioned/image/mask/counter decorations, special formatting owners,
intervening nodes, and ambiguous text runs.
For a generated task checkbox owner, a registered caption Text node may remain a
literal direct sibling only when it immediately follows that owner in the same
parent. This task-specific path omits both `leaf` and an inline wrapper so native
Save keeps the caption in the task item's inline formatting context. Nested
formatting, atomic elements, authored or unregistered text, intervening nodes,
and ambiguous ownership retain the existing text-leaf path; no other text leaf
may use this exception.
For an ordinary table with `border-collapse: collapse` or zero
`border-spacing` (including multi-token CSSOM values such as `0px 0px` and
unitless zero tokens), an opaque solid `THEAD` paint may be copied onto
otherwise transparent `TH` cells because WeChat removes group background
paint; both `border-collapse` and `border-spacing` participate in table header
paint freshness. Cell/row paint, images, gradients, alpha, row spans, contents
layout, non-zero `separate` border spacing, and math/SVG tables remain
unchanged. A separate ordinary table whose Source owns
`separate` borders, a positive radius, and two-axis `hidden`/`clip` retains that
collapse and clip metadata while the outer generated section remains the sole
horizontal scroll owner.
A native auto-layout table with separate borders, zero spacing and visible
overflow on both axes also keeps separate borders when a rounded corner meets
a painted border. Its generated section continues to own horizontal scrolling.
The ordinary dimension matrix must also cover modern/legacy parity for eligible
raw tuples, the seven-field grammar and positive percentage-edge requirement,
invalid `calc()`/negative/unit/zero-edge cases, and the excluded root, pseudo,
replaced, SVG/math/pre/code/table, formatting-owner, and visual-rasterization
cases. Warm and in-flight cases must change raw `box-sizing` or raw bounds at
equal used geometry and observe explicit freshness rejection or regeneration.
The native CSS allocation matrix remains required evidence for fractional and
superscript formulas; focused unit coverage does not prove final source-to-PNG
baseline fidelity.

The production admin entry statically imports the encoder worker with Vite's
`?worker&url` contract. The worker is compiled as an ES module into exactly one
local `assets/wechat-png-encoder-[hash].js` resource. Because Vite 8.1.5 does
not add this worker to the admin entry's native `assets` list, the WordPress
metadata owner explicitly records one non-entry worker manifest record and one
admin `resources` path. Production validation and the installable ZIP require
that exact resource and reject missing, altered, duplicate, or unowned worker
outputs.
