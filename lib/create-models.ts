export type CreateModel = { id: string; label: string };
export type CreateModelCatalog = {
  models: Record<"video" | "image" | "text", CreateModel[]>;
  errors: Partial<Record<"video" | "image" | "text", string>>;
  checkedAt: string;
};

// These media adapters implement the corresponding provider request schemas.
export const CREATE_MEDIA_MODELS = {
  video: [
    { id: "veo-fast", label: "Veo Fast", slug: "veo-3-1" },
    { id: "seedance-2.0", label: "Seedance 2.0", slug: "seedance-2-0" },
  ],
  image: [
    { id: "gpt-image-2", label: "GPT Image 2", slug: "gpt-image-2" },
    { id: "nanobanana-pro", label: "Nano Banana Pro", slug: "nano-banana-pro" },
  ],
};
