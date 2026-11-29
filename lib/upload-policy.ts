import type { Platform } from "@/lib/types";
export const uploadPlatforms: Record<string, Platform> = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube", linkedin: "LinkedIn", facebook: "Facebook", x: "X" };
export function supportsUpload(key: string, kind: string) {
  if (!uploadPlatforms[key]) return false;
  if (kind === "text") return ["facebook", "linkedin", "x"].includes(key);
  if (kind === "image") return key !== "youtube";
  return kind === "video";
}
