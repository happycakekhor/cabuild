import { assertUploadAccount, getUploadAccounts, uploadProfile } from "@/lib/upload-accounts";
import type { Platform } from "@/lib/types";
import { getProviderApiKey } from "@/lib/apiKeyOverrides";

const baseUrl = "https://api.upload-post.com/api";

async function token() {
  return getProviderApiKey("uploadPost");
}

function profile() {
  return process.env.UPLOAD_POST_PROFILE || "contentagent-demo";
}

function mapPlatform(platform: Platform | string) {
  return platform.toLowerCase();
}

function targetPlatforms(platform: Platform) {
  return [mapPlatform(platform)];
}

export async function hasUploadPost() {
  return Boolean(await token());
}

export async function verifyUploadPost() {
  const apiToken = await token();
  if (!apiToken) return { configured: false };
  const res = await fetch(`${baseUrl}/uploadposts/users`, {
    headers: { Authorization: `Apikey ${apiToken}` }
  });
  if (!res.ok) return { configured: true, ok: false, status: res.status };
  const json = await res.json();
  const profiles = Array.isArray(json?.profiles) ? json.profiles : [];
  return {
    configured: true,
    ok: true,
    status: res.status,
    plan: json?.plan,
    profileCount: profiles.length,
    activeProfile: profile(),
    activeProfileExists: profiles.some((item: { username?: string }) => item.username === profile())
  };
}

export async function getConnectedUploadPostAccounts(workspaceId: string) {
  const state = await getUploadAccounts(workspaceId);
  return state.accounts.filter(account => account.supported && account.enabled).map(account => ({ ...account, platform: account.platform as Platform }));
}

export async function ensureUploadPostProfile(profileName: string) {
  const apiToken = await token();
  if (!apiToken) throw new Error("UPLOAD_POST_API_KEY is not configured.");
  const res = await fetch(`${baseUrl}/uploadposts/users`, {
    method: "POST",
    signal: AbortSignal.timeout(30000),
    headers: {
      Authorization: `Apikey ${apiToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ username: profileName })
  });
  if (res.status === 409) return { existed: true };
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error( `Upload-Post profile create failed with HTTP ${res.status}.`);
  return json;
}

export async function createUploadPostConnectionUrl(workspaceId: string) {
  const apiToken = await token();
  if (!apiToken) throw new Error("UPLOAD_POST_API_KEY is not configured.");
  const profileName = await uploadProfile(workspaceId);
  await ensureUploadPostProfile(profileName);
  const res = await fetch(`${baseUrl}/uploadposts/users/generate-jwt`, {
    method: "POST",
    signal: AbortSignal.timeout(30000),
    headers: {
      Authorization: `Apikey ${apiToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      username: profileName,
      connect_title: "Connect ContentAgent Social",
      connect_description: "Connect the social accounts you want ContentAgent to publish to.",
      platforms: ["tiktok", "instagram", "youtube", "linkedin", "facebook", "x"],
      show_calendar: true,
      language: "en"
    })
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error( `Upload-Post connection URL failed with HTTP ${res.status}.`);
  return json as { success?: boolean; access_url?: string; duration?: string };
}

export async function publishTextPost(input: {
  title: string;
  description?: string;
  platform: Platform;
  workspaceId: string;
  accountId?: string;
  requestId?: string;
  scheduledAt?: string;
}) {
  const apiToken = await token();
  if (!apiToken) throw new Error("UPLOAD_POST_API_KEY is not configured.");
  const target = await assertUploadAccount(input.workspaceId, input.platform, input.accountId, "text");
  const form = new FormData();
  form.append("user", target.profile);
  if (input.requestId) form.append("request_id", input.requestId);
  targetPlatforms(input.platform).forEach((platform) => form.append("platform[]", platform));
  form.append("title", input.title);
  if (input.description) form.append("description", input.description);
  if (input.scheduledAt) form.append("scheduled_date", input.scheduledAt);
  form.append("async_upload", "true");

  const res = await fetch(`${baseUrl}/upload_text`, {
    method: "POST",
    signal: AbortSignal.timeout(30000),
    headers: { Authorization: `Apikey ${apiToken}`, ...(input.requestId ? { "Idempotency-Key": input.requestId } : {}) },
    body: form
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false || (!json.request_id && !json.job_id && json.success !== true)) {
    throw new Error( `Upload-Post failed with HTTP ${res.status}.`);
  }
  return json as { request_id?: string; job_id?: string; success?: boolean; message?: string };
}

export async function publishVideoPost(input: {
  title: string;
  description?: string;
  platform: Platform;
  workspaceId: string;
  accountId?: string;
  requestId?: string;
  videoUrl: string;
  scheduledAt?: string;
}) {
  const apiToken = await token();
  if (!apiToken) throw new Error("UPLOAD_POST_API_KEY is not configured.");
  const target = await assertUploadAccount(input.workspaceId, input.platform, input.accountId, "video");
  const form = new FormData();
  form.append("user", target.profile);
  if (input.requestId) form.append("request_id", input.requestId);
  targetPlatforms(input.platform).forEach((platform) => form.append("platform[]", platform));
  form.append("video", input.videoUrl);
  form.append("title", input.title);
  if (input.description) form.append("description", input.description);
  if (input.scheduledAt) form.append("scheduled_date", input.scheduledAt);
  form.append("async_upload", "true");
  form.append("is_aigc", "true");

  const res = await fetch(`${baseUrl}/upload`, {
    method: "POST",
    signal: AbortSignal.timeout(30000),
    headers: { Authorization: `Apikey ${apiToken}`, ...(input.requestId ? { "Idempotency-Key": input.requestId } : {}) },
    body: form
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false || (!json.request_id && !json.job_id && json.success !== true)) {
    throw new Error( `Upload-Post video upload failed with HTTP ${res.status}.`);
  }
  return json as { request_id?: string; job_id?: string; success?: boolean; message?: string };
}

export async function publishPhotoPost(input: {
  title: string;
  description?: string;
  platform: Platform;
  workspaceId: string;
  accountId?: string;
  requestId?: string;
  photoUrl: string;
  scheduledAt?: string;
}) {
  const apiToken = await token();
  if (!apiToken) throw new Error("UPLOAD_POST_API_KEY is not configured.");
  const target = await assertUploadAccount(input.workspaceId, input.platform, input.accountId, "image");
  const form = new FormData();
  form.append("user", target.profile);
  if (input.requestId) form.append("request_id", input.requestId);
  targetPlatforms(input.platform).forEach((platform) => form.append("platform[]", platform));
  form.append("photos[]", input.photoUrl);
  form.append("title", input.title);
  if (input.description) form.append("description", input.description);
  if (input.scheduledAt) form.append("scheduled_date", input.scheduledAt);
  form.append("async_upload", "true");

  const res = await fetch(`${baseUrl}/upload_photos`, {
    method: "POST",
    signal: AbortSignal.timeout(30000),
    headers: { Authorization: `Apikey ${apiToken}`, ...(input.requestId ? { "Idempotency-Key": input.requestId } : {}) },
    body: form
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false || (!json.request_id && !json.job_id && json.success !== true)) {
    throw new Error( `Upload-Post photo upload failed with HTTP ${res.status}.`);
  }
  return json as { request_id?: string; job_id?: string; success?: boolean; message?: string };
}

export async function checkUploadPostHealth() {
  return verifyUploadPost();
}

