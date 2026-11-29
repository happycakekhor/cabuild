export type CreateContentDraft = {
  version: 1;
  kind: "video" | "image" | "text";
  prompt: string;
  preferredModel: string;
  preferredCopyModel: string;
  duration: string;
  platform: string;
  usePersona: boolean;
  aspectRatio: string;
  tone: string;
  length: string;
  variants: string;
  captionMode: "generated" | "user";
  hashtagsMode: "generated" | "user";
  captionInput: string;
  hashtagsInput: string;
  selectedPersonaAssetIds: string[];
};

export function createContentDraftKey(userId: string, workspaceId: string, sourceId?: string | null) {
  return `cabuild:create-draft:v1:${encodeURIComponent(userId)}:${encodeURIComponent(workspaceId)}:${sourceId ? `research:${encodeURIComponent(sourceId)}` : "direct"}`;
}

export function readCreateContentDraft(key: string): CreateContentDraft | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "null");
    if (!value || value.version !== 1 || !["video", "image", "text"].includes(value.kind)
      || !["generated", "user"].includes(value.captionMode) || !["generated", "user"].includes(value.hashtagsMode)
      || typeof value.usePersona !== "boolean" || !Array.isArray(value.selectedPersonaAssetIds)
      || !value.selectedPersonaAssetIds.every((id: unknown) => typeof id === "string")) return null;
    for (const field of ["prompt", "preferredModel", "preferredCopyModel", "duration", "platform", "aspectRatio", "tone", "length", "variants", "captionInput", "hashtagsInput"])
      if (typeof value[field] !== "string") return null;
    if (!Number.isFinite(Number(value.duration))) return null;
    return value as CreateContentDraft;
  } catch { return null; }
}

export function writeCreateContentDraft(key: string, draft: CreateContentDraft) {
  try { localStorage.setItem(key, JSON.stringify(draft)); return true; } catch { return false; }
}

export function clearCreateContentDraft(key: string) {
  try { localStorage.removeItem(key); } catch { /* The form remains usable without browser storage. */ }
}
