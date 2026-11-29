# Uploading page — 2026-11-29

## Acceptance
- Content Creator has a dedicated Uploading page after My Contents, with the same shared header, typography, green accents, neutral sidebar, responsive gutters and page motion as Persona–My Contents.
- Show every connected account within the authenticated workspace’s Upload Post profile, including accounts without a public handle, reconnect-required accounts and unsupported platforms. Empty and provider-error states are distinct.
- Add opens the provider’s connection page, including YouTube, with a visible fallback link. Refresh retrieves actual connections. Enable/disable persists in workspace storage; Remove explicitly confirms and disconnects one platform.
- Pick saved Content Creator content, review its saved caption/hashtags and media, choose a compatible enabled destination, then explicitly confirm an immediate upload. No internal generation prompts are used as the new uploader’s post body.
- Server checks authentication, ownership, readiness, approval, copy revision, account identity/type and disabled/reauth state. Reject repeated content/account submissions except an explicitly reviewed retry of a confirmed failed attempt. Pending approval requires the revision-aware Approve & upload confirmation. Use a stored provider request ID/idempotency key; uncertain receipts require status review rather than automatic resubmission.
- Persist per-account upload history. Acceptance is Processing; only a confirmed platform result becomes Published. TikTok inbox fallback is Sent to drafts. Keep failed/unknown records visible.

## Design decisions
UI UX Pro Max design-system searches for “SaaS content publishing dashboard” and “data dense dashboard” returned generic marketing patterns that do not fit this established workspace. These recommendations were not adopted. Existing Persona, Research and My Contents components/CSS are the visual source of truth. Skill defaults supply native labeled controls, 44px targets, selected-state semantics, visible focus and no horizontal overflow. Existing reduced-motion PageMotion remains unchanged. No new dependencies or generated assets.

## Provider contract references
- https://docs.upload-post.com/api/user-profiles/ — profile/account identity, handle vs username, reconnect state, JWT connection flow and per-platform disconnect.
- https://docs.upload-post.com/api/upload-text/ — the title field contains the text post body; description is not the text body on Facebook/LinkedIn/X. Client request IDs and idempotency headers.
- https://docs.upload-post.com/api/upload-status/ — acceptance vs completion, per-platform outcomes and TikTok inbox fallback.

## Ownership and compatibility
Existing UPLOAD_POST_PROFILE is used only by the single protected owner/super-admin workspace, or an explicitly configured UPLOAD_POST_WORKSPACE_ID. Other workspaces use a stable hashed profile name, and stored workspace.uploadPostProfile can override the mapping. Ambiguous multiple-owner configurations must explicitly map the legacy profile; never expose the shared account to arbitrary users. Existing account data is not migrated or disconnected automatically.

Provider-wide UPLOAD_POST_DEFAULT_PLATFORMS no longer overrides explicit publishing destinations. Existing manual/automation providers receive workspace scope and enforce enabled/reauth/type checks. Existing automation’s historical acceptance labels are unchanged; the new page stores confirmed outcomes separately. No SQL schema migration: optional workspace preferences and publish-item uploads use existing JSON persistence.

## Validation and limits
No-spend actual-handler/provider fixtures: tools/uat/uploading-api.cjs. Responsive UI fixtures: tools/uat/uploading-browser.cjs. Shared copy-edit and automation regressions run alongside them. Live connected-account inspection was skipped at the user’s request after access restrictions; no live publishing or disconnection is part of validation. Provider membership does not prove quota, media acceptance or completed publishing. Account changes cannot cancel already-submitted provider jobs. Cross-instance atomicity remains dependent on the existing datastore; provider idempotency and durable deterministic per-attempt receipts reduce duplicate risk but do not redesign snapshot storage.

## Release-candidate verification
Lint and production build pass (existing hook/image warning categories). Real-handler upload/copy/automation fixtures pass. Uploading browser checks pass at 1920, 1440, 1024, 768, 390 and 320px; adjacent Persona/Research/My Contents checks pass at eight widths. Independent uploading_uat verdict: Pass after terminal-lock, explicit approval and combined retry/approval fixes, including keyboard, reduced motion and Back/Forward. Local health endpoints return200; anonymous account and upload endpoints return401. Deployment and production evidence are recorded in the persistent project log.

Next.js stack search returned guidance tagged16.2; this project runs14.2.35, so no framework migration or Server Action rewrite was adopted. Existing authenticated API-route patterns and explicit body validation remain.
