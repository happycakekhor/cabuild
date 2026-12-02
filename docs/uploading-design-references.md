# Uploading redesign — 2 December 2026

The user requested at least ten relevant upload/publishing interfaces with social accounts, screenshots of the referenced UI, comparison of similarities, and an implementation based on the shared layout. The existing Persona–My Contents shell, green Content Creator palette, navigation and header remain the visual baseline.

## Evidence

Research pack: `C:/Codex/MarkdownFiles/CA/uploading-references-2026-12-02/index.html`. It contains ten products, twelve official screenshots, source links, observations and their application to CABUILD. Screenshots are official help-guide assets, including still frames and component crops; they are not captures of authenticated customer accounts. Original tutorial annotations are preserved. These third-party assets are only in the local research pack, not shipped in the application.

| Product | Official reference | Observed layout / application |
|---|---|---|
| Buffer | [Scheduling posts](https://support.buffer.com/en-us/articles/scheduling-posts-4Qdld7giAZ) | Selected account avatars above copy and media; separate right-side previews; bottom action. Keep destination context beside content. |
| Sprout Social | [Compose customization](https://support.sproutsocial.com/hc/en-us/articles/360000095183-How-can-I-customize-my-social-posts-using-Compose) | Profile chips, copy and media on the left; network previews on the right. Keep review separate and identify it as approximate. |
| Later | [Post Builder](https://help.later.com/hc/en-us/articles/1500010572781-Schedule-Copy-Posts-With-Later-on-the-Web) | Selected profile in header; media and caption side by side; lower action. Older official tutorial interface, used for account/media grouping. |
| SocialPilot | [Accounts panel](https://help.socialpilot.co/hc/en-us/articles/49894957726353-Using-the-Accounts-Groups-Clients-Panel-in-the-New-Create-Post) | Compact connected-account rail, visible connection problems, central media/caption. Primary reference for account selection and status. |
| Publer | [Scheduling posts](https://publer.com/help/en/article/how-to-schedule-posts-in-publer-15atdj7) | Accounts/Add Account left, composer center, preview right. Primary spatial reference. |
| Metricool | [Edit per social network](https://help.metricool.com/multiposting-edit-per-social-network-85out) | Network controls above saved copy/media, preview alongside, action below. Annotated tutorial frame. |
| Planable | [Create a post](https://help.planable.io/hc/en-us/articles/21715290660508-Create-a-post) | Page avatar selection, prominent media, action row beneath. Clear selected states and media-first review. |
| Sendible | [Compose with Smart Posts](https://support.sendible.com/hc/en-us/articles/115005689686-Compose-with-Smart-Posts) | Selected profiles above network tabs and attachment controls; concise bottom action row. |
| Loomly | [Post Builder](https://loomly.zendesk.com/hc/en-us/articles/39256457269531-3-Post-Builder) | Account icons, caption and media upload in successive sections. Two official crops show account and upload controls. |
| Hootsuite | [Create and publish](https://help.hootsuite.com/s/article/create-publish); [account selector](https://blog.hootsuite.com/multiple-instagram-accounts/) | The account selector shows grouped profiles and reconnect states. A companion composer crop shows network tabs, text and media. Keep account status visible with destination context. |

## Synthesis and shipped behavior

- Wide screens: compact accounts rail, saved-content composer, separate post preview, and visible bottom Review upload action. Medium screens place preview beneath content; phones stack the sections without horizontal scrolling.
- All connected accounts remain visible and searchable, including disabled, unsupported and reconnect states. Native radio inputs express the existing single-destination publishing contract. The research products' bulk-posting behavior is not implied or added.
- Choose from My Contents opens a visual picker with text/image/video filters and search. Selection retains exact saved media, caption and hashtags; edit remains in My Contents to preserve reviewed revisions.
- Manage accounts contains add/reconnect, persisted website enable/disable and confirmed provider disconnection. Upload history is a separate view; switching views retains composer choices. Successful submissions open their receipts for status tracking.
- Review, approval, retry, ownership, exact-target, revision, idempotency and uncertain-receipt guards are unchanged. No server/provider API behavior or account mapping changed.
- UI/UX Pro Max guidance applied for visible keyboard focus and clearly disabled controls. Reduced-motion disables refresh animation; dialogs retain native focus containment and Escape/return behavior.

## Acceptance and validation

`tools/uat/uploading-browser.cjs` uses fixture accounts, saved text/image content, and intercepted provider/write requests. It covers six viewport widths (1920, 1440, 1024, 768, 390, 320), content filters/search/no results, account search, unsupported/type/reconnect states, management persistence, modal focus restoration, history switching, cancel/failure/retry/approval, status refresh, connection errors and image previews. `tools/uat/uploading-api.cjs` covers real handler validation using provider mocks.

Live Upload Post account inspection remains skipped at the user's request. No real publishing or account mutation is part of this validation. Release and independent UAT outcomes are recorded in the persistent project log.
