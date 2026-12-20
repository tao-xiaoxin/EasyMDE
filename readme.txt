=== EasyMDE ===
Contributors: taoxiaoxin
Tags: markdown, editor, writing, preview, wechat
Requires at least: 6.7
Tested up to: 7.2
Requires PHP: 7.4
Stable tag: 0.1.10
License: EasyMDE-MITNC-1.0
License URI: https://github.com/tao-xiaoxin/EasyMDE/blob/main/LICENSE

A WordPress Markdown editor for writers, with split-pane live preview, themes, diagrams, math, and WeChat rich-text export.

== Description ==

EasyMDE gives WordPress writers, technical bloggers, and WeChat content creators a focused Markdown workspace in the normal WordPress editor. It works with Posts, Pages, and other post types supported by the site.

Write Markdown on the left and review a live preview on the right. Use familiar WordPress tools to manage media, categories, tags, excerpts, featured images, revisions, and publishing while you work.

EasyMDE adds article themes, code highlighting, diagrams, mathematical formulas, and rich-text copy to the WeChat Official Accounts editor. It does not require Jetpack, Classic Editor, or another Markdown plugin.

== Features ==

= Focused writing =

* Work in a split-pane Markdown editor and live preview with synchronized scrolling.
* Use a compact icon toolbar for common Markdown actions.
* Use Typora-inspired keyboard shortcuts with site-wide Windows/Linux and macOS settings.
* Insert media directly from the WordPress Media Library.
* Recover browser-local drafts with clear restore, discard, and cross-tab choices.
* Write beside the live preview on desktop; the panes stack vertically on narrow screens.

= Rich content =

* Write with headings, lists, links, images, tables, task lists, and code blocks.
* Add code syntax highlighting, Mermaid diagrams, KaTeX formulas, and `[TOC]` or `[toc]` tables of contents.
* Paste or drag local images into an article with optional Image Hosting.
* Configure Image Hosting with Cloudflare R2, Qiniu Kodo, Alibaba Cloud OSS, or Tencent Cloud COS.

= Personal appearance =

* Choose an article theme, code theme, and font stack for each post.
* Use the selected appearance on published content, or keep it in editor Preview only.
* Show published code-block copy buttons by default; hide them when you prefer while keeping code rendering and syntax highlighting.
* Save named custom CSS styles in your own library and reuse them when needed.

= WordPress integration =

* Write from the normal WordPress Posts, Pages, and other supported post-type screens.
* Continue using WordPress's native publishing, categories, tags, excerpts, featured images, revisions, and permissions.
* EasyMDE does not replace the normal WordPress tools you use to manage an article.

= Publishing and sharing =

* Publish formatted Markdown articles through WordPress.
* Copy the current preview as rich text into the WeChat Official Accounts editor.

== Themes and Appearance ==

EasyMDE includes multiple built-in article themes inspired by locally bundled writing layouts and mdnice-style designs. Themes are implemented locally with scoped CSS and do not load remote decorative assets.

Article theme, code theme, font stack, and custom CSS choices are saved per post. The current user's latest appearance choices are reused as defaults for future posts. The Mac-style source-code frame is a fixed rendering default rather than saved appearance state.

The editor includes article themes such as:

* Default
* Orange Heart
* Chazi Purple
* Green Vitality
* Red Crimson
* Blue Ying
* Lanqing
* Yamabuki
* Grid Black
* Rose Purple
* Ningye Purple
* Tech Blue
* Qingbi Liujin
* Qinghe Zhusha
* Cute Green
* Fullstack Blue
* Minimal Black
* Orange Blue
* Frontend Peak
* Cupid Busy

EasyMDE also provides code theme options including GitHub, GitHub Dark, Atom One Dark, Atom One Light, Monokai, VS2015, Xcode, and a WeChat-inspired style.

== Custom CSS ==

Authors with the WordPress `unfiltered_html` capability can save named custom CSS styles in their own library and reuse them on later posts.

When a post uses custom CSS, EasyMDE stores a sanitized CSS snapshot with the post so published content can retain its appearance if the original saved style is later changed or removed.

Custom CSS is scoped to EasyMDE-rendered content. Remote CSS imports and external `url(...)` values are removed to keep the plugin self-contained by default.

== WeChat Copy ==

EasyMDE includes a **Copy to WeChat** action that copies the current preview as rich text.

The plugin clones the rendered preview and inlines important computed styles for typography, code blocks, tables, and images before copying. Optional diagram-and-formula PNG conversion is disabled by default. When enabled, an explicit Copy converts only outermost rendered Mermaid diagrams and formulas to PNG; normal tables remain HTML, while existing images, ordinary SVG, code, other media, and unknown content keep their existing rich-text form. Generated PNGs use Image Hosting when enabled or the WordPress Media Library when disabled. No conversion upload runs during preview or background preparation. When supported by the browser, the copied content can be pasted directly into the WeChat Official Accounts editor.

If rich-text clipboard access is unavailable, EasyMDE uses available fallback methods or shows a clear error message without affecting article content.

== External Services ==

EasyMDE's JavaScript, CSS, fonts, icons, and rendering libraries remain bundled locally. Image Hosting is opt-in: `imageHostingEnabled` defaults to disabled, so local image paste and drag-and-drop use the WordPress Media Library owner and remote image import is off. External object storage is contacted only for an authorized article upload after an administrator enables Image Hosting and saves its configuration; when the administrator also enables diagram-and-formula PNG conversion and an authorized author explicitly invokes ordinary or immersive Copy; or when an administrator explicitly invokes Verify Upload for the current Image Hosting form regardless of whether `imageHostingEnabled` is true or false, including while pre-configuring the selected provider. Those explicit actions authorize the requests described below. The browser sends files and verification drafts only to EasyMDE's protected same-origin REST routes. Ordinary settings reads, bootstrap data, exports, and logs keep provider credentials redacted. An administrator may explicitly reveal one saved Access Key or Secret Key through its eye control; that dedicated `manage_options`-protected POST requires both the WordPress REST Nonce and an action-specific Nonce, is returned with `Cache-Control: no-store`, and remains only in the current page's memory.

Cloudflare R2 is contacted either for an authorized article upload when Image Hosting is enabled, R2 is the saved primary or enabled backup, and an authorized author pastes or drops an accepted local image; when Image Hosting is enabled, R2 is the saved primary or enabled backup, an administrator has enabled diagram-and-formula PNG conversion, and an authorized author explicitly invokes ordinary or immersive Copy; or for an administrator's explicit Verify Upload of the current Image Hosting form regardless of whether `imageHostingEnabled` is true or false, including while pre-configuring the selected provider. For PNG Copy, WordPress sends only the generated PNG bytes, verified `image/png`, generated object key, and minimum signed request metadata; it does not send Markdown, article HTML, or article text. Background preparation and legacy or synchronous-setup-failure Clipboard paths send no generated PNG. Other uploads send the image bytes, verified MIME type, generated object key, and minimum signed request metadata to the configured official R2 S3 API endpoint. Verify Upload sends the bundled EasyMDE PNG bytes with `image/png` to an object key generated by the current file-name rule; it does not send article content. Newly entered credentials travel only through the protected same-origin request to WordPress; saved credentials may be reused only when the settings revision and physical destination still match. Documentation: https://developers.cloudflare.com/r2/ . Terms: https://www.cloudflare.com/terms/ . Privacy policy: https://www.cloudflare.com/privacypolicy/ .

Qiniu Kodo is contacted either for an authorized article upload when Image Hosting is enabled, Qiniu Kodo is the saved primary or enabled backup, and an authorized author pastes or drops an accepted local image; when Image Hosting is enabled, Qiniu Kodo is the saved primary or enabled backup, an administrator has enabled diagram-and-formula PNG conversion, and an authorized author explicitly invokes ordinary or immersive Copy; or for an administrator's explicit Verify Upload of the current Image Hosting form regardless of whether `imageHostingEnabled` is true or false, including while pre-configuring the selected provider. For PNG Copy, WordPress sends only the generated PNG bytes, verified `image/png`, generated object key, and minimum signed request metadata; it does not send Markdown, article HTML, or article text. Background preparation and legacy or synchronous-setup-failure Clipboard paths send no generated PNG. Other uploads send the image bytes, verified MIME type, generated object key, and minimum signed request metadata to Qiniu's official Kodo upload API. Verify Upload sends the bundled EasyMDE PNG bytes with `image/png` to an object key generated by the current file-name rule; it does not send article content. Newly entered credentials travel only through the protected same-origin request to WordPress; saved credentials may be reused only when the settings revision and physical destination still match. Documentation: https://developer.qiniu.com/kodo . Terms: https://www.qiniu.com/user-agreement . Privacy policy: https://www.qiniu.com/agreements/privacy-right .

Alibaba Cloud OSS is contacted either for an authorized article upload when Image Hosting is enabled, Alibaba Cloud OSS is the saved primary or enabled backup, and an authorized author pastes or drops an accepted local image; when Image Hosting is enabled, Alibaba Cloud OSS is the saved primary or enabled backup, an administrator has enabled diagram-and-formula PNG conversion, and an authorized author explicitly invokes ordinary or immersive Copy; or for an administrator's explicit Verify Upload of the current Image Hosting form regardless of whether `imageHostingEnabled` is true or false, including while pre-configuring the selected provider. For PNG Copy, WordPress sends only the generated PNG bytes, verified `image/png`, generated object key, and minimum signed request metadata; it does not send Markdown, article HTML, or article text. Background preparation and legacy or synchronous-setup-failure Clipboard paths send no generated PNG. Other uploads send the image bytes, verified MIME type, generated object key, and minimum signed request metadata to the selected official OSS API endpoint and bucket. The signing region is derived from that endpoint. Verify Upload sends the bundled EasyMDE PNG bytes with `image/png` to an object key generated by the current file-name rule; it does not send article content. Newly entered credentials travel only through the protected same-origin request to WordPress; saved credentials may be reused only when the settings revision and physical destination still match. Documentation: https://www.alibabacloud.com/help/en/oss . Terms: https://www.alibabacloud.com/help/en/legal/latest/alibaba-cloud-product-terms-of-service . Privacy policy: https://www.alibabacloud.com/help/en/legal/latest/kcpor .

Tencent Cloud COS is contacted either for an authorized article upload when Image Hosting is enabled, Tencent Cloud COS is the saved primary or enabled backup, and an authorized author pastes or drops an accepted local image; when Image Hosting is enabled, Tencent Cloud COS is the saved primary or enabled backup, an administrator has enabled diagram-and-formula PNG conversion, and an authorized author explicitly invokes ordinary or immersive Copy; or for an administrator's explicit Verify Upload of the current Image Hosting form regardless of whether `imageHostingEnabled` is true or false, including while pre-configuring the selected provider. For PNG Copy, WordPress sends only the generated PNG bytes, verified `image/png`, generated object key, and minimum signed request metadata; it does not send Markdown, article HTML, or article text. Background preparation and legacy or synchronous-setup-failure Clipboard paths send no generated PNG. Other uploads send the image bytes, verified MIME type, generated object key, and minimum signed request metadata to the selected official COS API endpoint and bucket. The signing region is derived from that endpoint. Verify Upload sends the bundled EasyMDE PNG bytes with `image/png` to an object key generated by the current file-name rule; it does not send article content. Newly entered credentials travel only through the protected same-origin request to WordPress; saved credentials may be reused only when the settings revision and physical destination still match. Documentation: https://www.tencentcloud.com/document/product/436 . Terms: https://www.tencentcloud.com/document/product/301/9248 . Privacy policy: https://www.tencentcloud.com/document/product/301/17345 .

Any supported provider may be the saved primary or optional backup while `imageHostingEnabled` is true or false; Image Hosting must be enabled for article paste/drop provider uploads, while an administrator's explicit Verify Upload may contact the selected provider regardless of the toggle. Provider Endpoints are HTTPS upload API origins. The separately configured primary Viewing Image Domain accepts HTTP or HTTPS and is the public URL base that produces the one authoritative URL only after every required write succeeds. An HTTP image URL may be blocked as mixed content on an HTTPS article page; that display restriction does not make the upload fail. Primary and backup always use the same generated object key, and configurations that identify the same physical destination are rejected. The one saved Upload Retry Count appears with the primary settings, accepts 0 through 5, and defaults to 0; N means at most N extra serial attempts after a destination's first failed write and applies to both primary and enabled backup writes. Every attempt sends the same image bytes to the same provider and object key and stops after the first success. Repeated requests may overwrite that same object and may incur provider request charges. If the primary exhausts its attempts, or an enabled backup exhausts its attempts, EasyMDE fails the whole article upload, returns no image URL, inserts nothing, and displays a redacted accessible error asking the user to retry manually. A provider object may remain after failure because there is no reliable cross-provider compensating delete. Verify Upload remains single-attempt, providers are not silently substituted, and a selected upload owner failure never switches to the other owner; when Image Hosting is disabled, local paste and drag-and-drop use the WordPress Media Library owner and remote image import is off. Verify Upload targets only the selected provider, uses the current file-name rule, leaves or overwrites its resulting object under the administrator's provider retention policy, and displays a structured result with the authoritative object path and article URL. Rules containing time or UUID variables may create a new object on each verification. The `{md5}` filename variable is the lowercase hexadecimal MD5 digest of the final bytes sent to the provider after any enabled processing, matching PicFast PicGo's content-MD5 algorithm; EasyMDE derives the extension from the verified MIME type. The toolbar media button remains the separate WordPress-native workflow.

GitHub Releases (`api.github.com` and `github.com`) is contacted for public release metadata during WordPress plugin update checks (WP-Cron, WP-CLI, or plugin/update screens), when opening the EasyMDE plugin details modal on a cache miss, or when an administrator with the `update_plugins` capability explicitly selects **Check for updates** on the Plugins screen. Metadata requests query only the public latest release for `tao-xiaoxin/EasyMDE` and send standard HTTP headers including the EasyMDE version and site URL in `User-Agent`; no article content, user data, or credentials are sent. When an administrator starts a plugin update, WordPress separately downloads the verified `EasyMDE.zip` release asset from `github.com` (and GitHub's download redirect host) using WordPress's standard updater HTTP client. Update checks are cached in a WordPress site transient and can be disabled via the `easymde_github_updater_enabled` filter. Terms: https://docs.github.com/site-policy/github-terms/github-terms-of-service . Privacy policy: https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement .

== Installation ==

1. Install **EasyMDE** directly from **Plugins > Add New** in your WordPress admin dashboard, or upload `EasyMDE.zip` via **Plugins > Add New > Upload Plugin**.
2. Activate the plugin through the **Plugins** screen in WordPress.
3. Open or create a Post, Page, or other supported content type in the normal WordPress editor and start writing in Markdown.

== Source Code ==

EasyMDE's compiled frontend bundles in `assets/build/` are built from unminified TypeScript, React, and Vite source code maintained publicly at https://github.com/tao-xiaoxin/EasyMDE (under `frontend/src/`).

To inspect or rebuild the compiled assets from source:

1. Clone the repository at the matching release tag or commit.
2. Run `npm ci` and `npm run build:frontend`.
3. See `THIRD-PARTY-NOTICES.md` for bundled runtime library licenses and attribution.

== Frequently Asked Questions ==

= Does EasyMDE require Jetpack or Classic Editor? =

No. EasyMDE is a standalone WordPress plugin and does not require Jetpack, Classic Editor, or another Markdown plugin.

= Does EasyMDE replace Gutenberg for every post? =

No. EasyMDE opens post types explicitly supported by the plugin, `post` and `page` by default. Unsupported post types keep their normal WordPress editor. Existing ordinary supported posts are not converted automatically on open; the first valid EasyMDE save stores Markdown state and rendered compatibility HTML.

= Does EasyMDE use external CDN assets? =

No plugin runtime assets are loaded from an external CDN. Mermaid, KaTeX, Highlight.js, and other plugin assets are bundled locally. Article images may separately use the administrator-configured object-storage service described under **External Services**.

= Does EasyMDE include translations? =

EasyMDE uses the standard WordPress text domain `easymde`. GitHub Release ZIPs include the bundled Simplified Chinese files `languages/easymde.pot`, `languages/easymde-zh_CN.po`, and `languages/easymde-zh_CN.mo`.

= Can I use Mermaid diagrams? =

Yes. EasyMDE supports local Mermaid rendering in the preview and frontend output.

= Can I write mathematical formulas? =

Yes. EasyMDE supports KaTeX math rendering for inline and block formulas.

= Can I add a table of contents? =

Yes. Add `[TOC]` or `[toc]` on its own line in the Markdown source.

= Can I insert WordPress media? =

Yes. Use the media button in the EasyMDE toolbar to insert an image from the WordPress media library. This native media picker is a separate explicit entry point from image paste and drag-and-drop.

= Does EasyMDE send images to an external service? =

Yes. An authorized article paste or drop contacts the configured provider only after an administrator enables Image Hosting. When the administrator also enables diagram-and-formula PNG conversion, an authorized author's explicit ordinary or immersive Copy sends the generated PNG bytes through the selected provider; it does not send Markdown, article HTML, or article text. An administrator's explicit Verify Upload may contact the selected provider regardless of whether `imageHostingEnabled` is true or false, including while pre-configuring it. With Image Hosting disabled, local paste/drop and generated Copy PNGs use the WordPress Media Library owner, and remote image import is off. Verify Upload sends the bundled EasyMDE PNG using the current file-name rule and displays its path and URL. See **External Services** for the exact trigger, transmitted fields, provider links, terms, privacy policies, and failure behavior.

= Can I copy an article into the WeChat Official Accounts editor? =

Yes. Use the **Copy to WeChat** action in the editor. EasyMDE copies the current rendered preview as rich text when browser clipboard support is available. Optional diagram-and-formula PNG conversion is disabled by default. When enabled, Mermaid and formulas use the selected upload owner while normal tables remain HTML; the copy does not change the article or live preview.

= What happens if I deactivate EasyMDE? =

Published posts retain their rendered WordPress HTML. EasyMDE Markdown source and appearance settings remain stored with the post and can be used again after the plugin is reactivated.

= Where can I find security, upgrade, and bundled dependency information? =

See `SECURITY.md`, `UPGRADING.md`, and `THIRD-PARTY-NOTICES.md` in the release package.

== Changelog ==

= 0.1.10 =

* Automatic excerpts are off by default. Turn them on to fill empty excerpts in the immersive publish dialog with 55, 120, or a custom 1 to 1000 characters. Existing excerpts are preserved. The 120-character preset replaces 100.
* Match code theme swatches to the rendered background and text colors, and restore WeChat copy on WordPress 7.2.

= 0.1.9 =

* Add a built-in GitHub Releases update checker integrated with WordPress's native `Update URI`, plugin details modal, safe package directory verification, and a nonce- and capability-protected **Check for updates** action on the Plugins screen.
* Refine ordinary and immersive editor toolbars, popovers, header chrome, opaque bottom-center floating alerts, admin modal contrast, Settings Center feedback ownership, and keyboard context-menu initial focus over a stationary cursor.

* Keep duplicate reference images exact through Undo: after an image that shares its URL with another rendered image is deleted and Ctrl+Z restores it, continuing to type there and Undoing or Redoing again keep the Markdown source byte-for-byte.

* Keep an Enter-created input line at the end of a heading or paragraph in long windowed documents: the line survives the formal Preview even when the next source block is outside the mounted window, repeated Enter adds further lines at the same place and moves the caret to each new line, typing there forms its own Markdown block without rewriting the following block, and a pending Preview no longer rejects the next line.
* Keep the pending Preview's fence command and its accepted caret exact: a typed tilde or backtick opener plus Enter in that fresh input line builds the same closed backtick fence through the shared block shortcut instead of a line break, the shortcut's Preview supersedes the outstanding request, and after acceptance the caret stays at the line's text end even when the renderer decodes the escaped markers, so typing continues there; an interior position that cannot map is still rejected explicitly.
* Preserve complete typed tilde and backtick prefixes, including info strings and rapid coalesced input, as literal paragraph text until Enter, including at document end. Keep the caret between newly inserted and existing text, restore proved positions throughout a literal paragraph after Preview or Undo/Redo, and leave neighboring blocks unchanged. Map escaped backslashes and punctuation as whole Markdown units in both selection directions; positions inside an escape and uncertified or ambiguous mappings still fail explicitly.
* Complete a Source switch from editable Preview with one click even while its formal response is pending, preserving committed Markdown, selection, document revision and Undo/Redo history. A newer view choice supersedes pending preparation, a newer pointer or Ctrl/Cmd+A selection supersedes old caret restoration, and queued composition work cannot revive after its owning activation ends.
* Stop the Preview from displacing an edited row a second time: a scroll ratio is never captured from a commit that is still painting, and a Preview-owned selection pin (native Undo/Redo, Enter) lets the edited anchor own the viewport instead of replaying the previous review position.
* Preserve the Source editor's viewport when entering immersive writing or switching between immersive Source, Split and Preview: the layout owner captures CodeMirror's own scroll snapshot before the class change and restores it after the commit, without changing the document, selection, or an intentional off-screen position.
* Replay a paragraph-to-table promotion through native Redo: an Undo's inverse range still authenticates the pre-command origin, so the accepted table presentation restores editing and places the mapped first-header caret instead of leaving visual editing.
* Resolve code-body deletions and native Undo/Redo against the current accepted code block's own source interval - independent of block order, language, or duplicate bodies - so a terminal forward Delete is a structural no-op, in-body deletions continue directly and immediately after Undo/Redo while the refreshed Preview is pending, and a selected duplicate code body restores its own selection and caret on Undo.
* Preserve inline-code formatting when a native line-break deletion rejoins matching code fragments inside a table cell, without coalescing protected content or fragments with different attributes.
* Preserve blockquote/list prefixes and surrounding source when typing into a nested fenced code body while Preview is pending; an empty raw body receives its required prefix only once.
* Preserve exact Markdown during nested quote/list cross-layer deletions by ignoring proven, zero-source-width serializer framing whitespace; real content remains an edit, and unproven source boundaries still fail explicitly.
* Keep native structural Backspace at an empty paragraph boundary exact: joining an empty paragraph into a preceding fenced code block preserves the article's Markdown and every following block, the next Backspace continues in the code body, and a terminal ordinary empty paragraph is removed with the caret returned to the previous paragraph's text. Real arrow or Shift+Arrow movement while a Preview is pending keeps its authenticated position, and the following deletion removes exactly the selected code-body interval.
* Keep Full Visual Enter and its next character at the exact heading or paragraph boundary, including sparse source gaps and the final paragraph. Preserve all source bytes outside the insertion and the terminal line ending; accept either certified Chromium split order, including a cloned sole-BR paragraph before an original suffix, without granting authority to a repeated ID alone; native Undo/Redo, formal Preview and a fresh Full owner remount restore the connected caret and any command-proved empty paragraph instead of moving typing into neighboring code.
* Keep Full composition formal-first for marked paragraph roots: use the same-pair native-memory witness and accepted whole-row proof when available, and use the current owned plain-root literal certificate only when that proof is unavailable and the certificate succeeds; copied IDs alone never grant authority.
* Make accepted full-surface materialization idempotent across immersive Source, Split and Preview: repeated unlocks preserve canonical source, selection, history, mounted roots and renderer whitespace without an extra document edit.
* Keep a restored nonempty paragraph start directly typeable after Undo or Redo, preserving the exact source gap and neighboring blocks.
* Keep long Preview unlock geometry strict across bounded work batches: a real zero-height structural box with a client rect remains a valid presentation, while stale epochs, transforms, incomplete capture, and unmeasured flow remain unavailable rather than being guessed.
* Defer one immersive Preview exit through its pending formal transfer: the accepted completion then uses the guarded source path, newer mode choices supersede the exit, and teardown adds no document or history transaction or abandoned Preview request.
* Keep characterwise Backspace through a document's emptied terminal block exact: the emptied heading is rewritten against its own source row instead of an identical marker run earlier in the document, a native join that cannot be placed in the source is left to the structural owner instead of dropping a mounted block, and the emptied block's marker row goes with it - so the source and the surface stay one pairing and the caret keeps typing.

* Keep keyboard replacement of a selection that wholly contains a protected inline formula exact in Full and Windowed Visual editing: accept the live selection through a fresh accepted mapping, preserve the rest of the line and Undo/Redo, and continue typing afterward; partial, endpoint-inside, stale, or otherwise unproved edit selections still refuse, and Windowed pending pointer or context-menu preparation can read such a range without permitting a partial edit. Typed punctuation remains literal text rather than becoming new Markdown syntax.
* Keep the visual editor usable after a protected selection is refused: restore the accepted render without changing source or history, rebind the fresh accepted surface, and keep the next legal edit and Undo working.
* Authenticate a pending-history presentation of the same retained direct paragraph even when Chromium spells its noncollapsed span as the paragraph's Element edge at one endpoint and its sole Text boundary at the other: both live and target endpoints must normalize to one identical Text span, all existing pending lease, canonical source/history and owned/protected DOM checks still decide, and the edit is written through the canonical source-first caret without moving the live selection.
* Keep the Visual Preview usable while it is loading: locking to read-only during a pending render keeps the read-only preview without an error, unlocking becomes available once the preview is ready and editing continues, and locking a long document restores the complete read-only preview.
* Type a pipe inside a table cell without splitting the column: the cell keeps its literal pipe, the canonical row keeps an odd backslash run before it (chosen by parity, not appended blindly), the table keeps its column count, and typing continues in the same cell.
* Edit elsewhere in the article without rewriting earlier literal asterisks, underscores, or backslash spellings: the visible text and the existing bytes stay unchanged.
* Preserve the native heading-tail caret through repeated empty-fence deletion, Enter and continued typing, without replaying old Preview HTML or jumping to the article start.
* Keep typed tilde and backtick fence prefixes literal until Enter, convert only the active paragraph, and preserve long-document code-body text and caret positions through formal Preview refreshes.
* Place the native caret at the start of a paragraph whose only child is the renderer's empty-block placeholder, so exiting an empty code fence and typing there no longer loses the IME composition when the formal Preview lands.
* Add an opt-in WeChat PNG export setting, disabled by default: explicit ordinary or immersive Copy converts only rendered Mermaid diagrams and formulas, keeps normal tables and other content in HTML, and uploads generated PNGs through Image Hosting when enabled or WordPress Media Library when disabled.
* Improve WeChat copy responsiveness and preserve rendered typography, alignment, spacing, formula and diagram frames, with bounded concurrent PNG uploads and explicit failures instead of partial Clipboard content.
* Make Image Hosting opt-in: `imageHostingEnabled` defaults to disabled, so eligible local image paste and drag-and-drop use the WordPress Media Library owner while remote image import is off; enabling it selects Image Hosting, and a failed selected owner never switches to another owner.

= 0.1.8 =

* Rebuild the ordinary WordPress editor as a single React 18 root using strict TypeScript and Vite, while retaining the split source/preview workspace, toolbar, drafts, media, preview, themes, fonts, and WeChat export.
* Add immersive writing with visual Markdown editing and a focused workspace, while keeping publishing, autosave, media, revisions, and other document authority on WordPress-native paths.
* Add a React Settings Center for editor defaults, Markdown behavior, keyboard shortcuts, and image-hosting configuration, with saved settings applied through the existing WordPress settings boundary.
* Add explicitly triggered uploads to Cloudflare R2, Qiniu Kodo, Alibaba Cloud OSS, and Tencent Cloud COS, with optional backup destinations and bounded retries; exhausted destinations fail visibly without silent provider switching or URL insertion.
* Move Preview enhancements, WeChat rich-text export, and public code-copy runtime assets to local TypeScript/Vite bundles, keeping rendering and browser integrations self-contained without runtime CDNs.
* Expand and unify appearance with Crimson Focus, Inkwell, Animal Island, Phycat, Mdmdt, Dog's Choice, Bloom, and Spring article theme families, plus Terminal Noir and associated Typora-derived code palettes.
* Improve per-post and user-default font stacks and named custom CSS, preserving sanitized CSS snapshots and each article theme's code-theme defaults.
* Keep Markdown and rendered HTML under the WordPress persistence boundary: ordinary supported posts are not written or migrated on open, and EasyMDE state is established on the next legitimate save.
* Simplify the ordinary editor by removing Outline, writing statistics, view-mode switching, draggable resizing, duplicate React publishing/revision dialogs, and editor-surface dark mode without changing article themes, code themes, custom CSS, or frontend rendering.

= 0.1.7 =

* Replace large text toolbar controls with a compact icon toolbar and appearance popover.
* Add Typora-inspired shortcut defaults with site-wide Windows/Linux and macOS overrides.
* Add rich-text Copy to WeChat export from the editor preview.
* Add the Tech Blue article theme with themed typography, headings, inline code, lists, images, and Mac-style code framing.
* Add the Qingbi Liujin article theme with themed typography, headings, blockquotes, tables, code blocks, images, and footnotes.
* Add the EasyMDE-owned Qinghe Zhusha article theme, recreated from local Typora visual evidence with green/cinnabar accents, table scrolling, image captions, and Helvetica-based typography.
* Add temporary immersive writing mode.
* Add per-post font stack selection.

= 0.1.6 =

* Add a broader built-in article theme set as local scoped CSS recreations.
* Extend theme markup processing for built-in theme heading and link styles.

= 0.1.5 =

* Add Fullstack Blue, Yamabuki, and Orange Heart article themes.
* Make Atom One Dark with Mac-style framing the default code presentation.
* Refine built-in article theme styling.

= 0.1.4 =

* Add per-post article themes and code theme switching.
* Add Mac-style code frames.
* Add named reusable custom CSS styles.

= 0.1.3 =

* Improve editor pane scrolling inside the writing workspace.

= 0.1.2 =

* Refine editor height and preview spacing.

= 0.1.1 =

* Add local code highlighting, Mermaid, KaTeX, table of contents support, dark mode, and browser draft recovery.

= 0.1.0 =

* Initial release.
