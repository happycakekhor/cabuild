import crypto from "crypto";
import { readDb } from "@/lib/store";
import { getProviderApiKey } from "@/lib/apiKeyOverrides";
import type { Platform } from "@/lib/types";

const baseUrl = "https://api.upload-post.com/api";
import { uploadPlatforms, supportsUpload } from "@/lib/upload-policy";
export type UploadAccount = { id: string; key: string; platform: string; handle: string; displayName: string; imageUrl: string; url: string; reauthRequired: boolean; enabled: boolean; supported: boolean };

// A legacy shared profile belongs only to the single protected-owner workspace.
// Additional workspaces always get their own deterministic provider profile.
export async function uploadProfile(workspaceId: string) {
  const db = await readDb();
  const workspace = db.workspaces.find(row => row.id === workspaceId);
  if (!workspace) throw new Error("Workspace not found.");
  if (workspace.uploadPostProfile) return workspace.uploadPostProfile;
  const ownerWorkspaces = [...new Set(db.users.filter(user => ["owner", "super_admin"].includes(user.role)).map(user => user.workspaceId))];
  const legacyOwner = process.env.UPLOAD_POST_WORKSPACE_ID || (ownerWorkspaces.length === 1 ? ownerWorkspaces[0] : "");
  if (workspaceId === legacyOwner && process.env.UPLOAD_POST_PROFILE) return process.env.UPLOAD_POST_PROFILE;
  return `ca_${crypto.createHash("sha256").update(workspaceId).digest("hex").slice(0, 24)}`;
}

export async function uploadRequest(path: string, init: RequestInit = {}) {
  const key = await getProviderApiKey("uploadPost");
  if (!key) throw new Error("Upload Post is not configured. Ask an administrator to add its API key in Settings.");
  const response = await fetch(`${baseUrl}${path}`, { ...init, headers: { ...init.headers, Authorization: `Apikey ${key}` }, cache: "no-store", signal: AbortSignal.timeout(30000) });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json || json.success === false) {
    const message = response.status === 401 || response.status === 403 ? "Upload Post rejected access. Check the API key and plan permissions." : response.status === 429 ? "Upload Post rate limit reached. Try again later." : `Upload Post could not complete this request (HTTP ${response.status}).`;
    throw new Error(message);
  }
  return json;
}

function publicUrl(platform: string, handle: string) {
  const clean = handle.replace(/^@/, "");
  if (!clean || /[/:?#]/.test(clean)) return "";
  const prefixes: Record<string, string> = { tiktok: "https://www.tiktok.com/@", instagram: "https://www.instagram.com/", youtube: "https://www.youtube.com/@", linkedin: "https://www.linkedin.com/in/", facebook: "https://www.facebook.com/", x: "https://x.com/" };
  return prefixes[platform] ? prefixes[platform] + encodeURIComponent(clean) : "";
}

export async function getUploadAccounts(workspaceId: string) {
  const profile = await uploadProfile(workspaceId);
  const json = await uploadRequest("/uploadposts/users");
  if (!Array.isArray(json.profiles)) throw new Error("Upload Post returned an invalid account list. Try refreshing.");
  const active = json.profiles.find((row: {username?: string}) => row.username === profile);
  const db = await readDb();
  const disabled = db.workspaces.find(row => row.id === workspaceId)?.disabledUploadAccounts || [];
  const accounts: UploadAccount[] = Object.entries(active?.social_accounts || {}).flatMap(([key, value]) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return [];
    const account = value as Record<string, unknown>;
    const identity = String(account.username || account.handle || account.display_name || "");
    if (!identity) return [];
    const id = crypto.createHash("sha256").update(`${profile}:${key}:${identity}`).digest("hex").slice(0, 32);
    const handle = String(account.handle || "");
    return [{ id, key, platform: uploadPlatforms[key] || key, handle, displayName: String(account.display_name || handle || key), imageUrl: "", url: publicUrl(key, handle), reauthRequired: account.reauth_required === true, enabled: !disabled.includes(id), supported: Boolean(uploadPlatforms[key]) }];
  });
  return { configured: true, profile, profileExists: Boolean(active), accounts, checkedAt: new Date().toISOString() };
}


export async function assertUploadAccount(workspaceId: string, platform: Platform, accountId?: string, kind?: string) {
  const state = await getUploadAccounts(workspaceId);
  const account = state.accounts.find(row => row.platform === platform && (!accountId || row.id === accountId));
  if (!account) throw new Error("This account is no longer connected. Refresh accounts and select it again.");
  if (!account.enabled) throw new Error("This account is disabled on this website. Enable it before uploading.");
  if (account.reauthRequired) throw new Error("Reconnect this account before uploading.");
  if (kind && !supportsUpload(account.key, kind)) throw new Error(`${account.platform} does not support this content type here.`);
  return { ...state, account };
}

export async function disconnectUploadAccount(workspaceId: string, accountId: string) {
  const state = await getUploadAccounts(workspaceId);
  const account = state.accounts.find(row => row.id === accountId);
  if (!account) throw new Error("Account not found. Refresh accounts.");
  await uploadRequest("/uploadposts/users/social", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ profile_username: state.profile, social_platform: account.key }) });
}
