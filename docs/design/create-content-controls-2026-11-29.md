# Compact Create Content controls — 2026-11-29

User direction: smaller Persona section, direct whole-media selection, no References button, duration without a dropdown and recognizable social platform logos. Retain the established 1920 × 1080 layout and section 1 alignment with sections 2 + 3.

## Research and decisions

- [Runway: Gemini Omni Flash](https://help.runwayml.com/hc/en-us/articles/53031657806611-Creating-with-Gemini-Omni-Flash) explicitly documents a duration slider. Adopt this interaction for CABUILD Seedance's existing 4–15 second range, using one-second steps, a visible exact value, endpoint labels and native arrow/Home/End keyboard controls. Do not copy another provider's limits.
- [Runway: Gen-4](https://help.runwayml.com/hc/en-us/articles/37327109429011-Creating-with-Gen-4-Video) shows model-specific duration constraints. [Adobe Firefly video generation](https://helpx.adobe.com/firefly/web/firefly-video-editor/generate-videos/generate-video-using-firefly-models.html) likewise exposes model generation settings and fixed/default durations. CABUILD Veo remains fixed at its existing eight seconds, displayed directly with a model-limit explanation.
- [GOV.UK radios](https://design-system.service.gov.uk/components/radios/) supports explicit single-choice controls. Platform selection uses native radios with the existing local platform SVGs and visible labels. No new assets or logo downloads.
- UI/UX Pro Max query `selection state keyboard controls` returned Compact Control Semantics and Focus States. Media tiles are native buttons with switch semantics and an announced checked state. The entire preview/name area toggles selection; border, fill, checkmark and Selected/Not selected text convey state without relying on color alone. Missing/incompatible/off-state assets remain visible and disabled.

## Scope and acceptance

Persona uses its content height (about 318px versus 457px for the four-asset desktop fixture), retaining four category columns and two columns on phones. Section 1 still spans the combined right panels and the page fits 1920 × 1080. Larger libraries and shorter screens grow naturally.

Removed the References launcher and its one-off-upload dialog/state from Create Content as requested. Saved Persona assets remain selectable on tiles; assets can still be maintained on the Persona page. Shared upload components and Automation upload flows are unchanged. No provider, schema, price or backend changes.

Verify exact duration values/model resets, keyboard radio/slider/tile operation, disabled and busy states, preserved drafts/selections, generated/manual copy, request payloads and source-review flow using fixture-only generation. Verify mobile/zoom-equivalent reflow, empty categories and longer asset libraries.
