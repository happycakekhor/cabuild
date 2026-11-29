import crypto from "crypto";
import { mutateDb, readDb } from "@/lib/store";
import { assertUploadAccount, getUploadAccounts, uploadRequest } from "@/lib/upload-accounts";
import { publishPhotoPost, publishTextPost, publishVideoPost } from "@/lib/providers/uploadPost";
import { isDramaContent } from "@/lib/content-origin";
import type { ContentUpload, Platform } from "@/lib/types";

export async function submitContentUpload(workspaceId: string, contentId: string, accountId: string, revision: number, options: { retry?: boolean; approve?: boolean } = {}) {
  const state = await getUploadAccounts(workspaceId);
  const account = state.accounts.find(row => row.id === accountId);
  if (!account?.supported) throw new Error("Choose a connected, supported account.");
  const db = await readDb();
  const source = db.publishQueue.find(row => row.id === contentId && row.workspaceId === workspaceId);
  if (!source) throw new Error("Content not found.");
  const asset = db.assets.find(row => row.id === source.assetId && row.workspaceId === workspaceId);
  const kind = source.generationType || asset?.type || "text";
  await assertUploadAccount(workspaceId, account.platform as Platform, accountId, kind);
  const snapshot = await mutateDb(store => {
    const item = store.publishQueue.find(row => row.id === contentId && row.workspaceId === workspaceId);
    const media = store.assets.find(row => row.id === item?.assetId && row.workspaceId === workspaceId);
    if (!item || isDramaContent(item) || isDramaContent(media)) throw new Error("Content not found in My Contents.");
    if (!["draft", "done", "scheduled", "published"].includes(item.status) || !media || media.status !== "ready") throw new Error("Wait for successful generation before uploading.");
    if ((item.copyRevision || 0) !== revision) throw new Error("The caption changed. Refresh My Contents and review it again.");
    if ((item.approvalStatus === "pending" || item.approvalStatus === "rejected" || (item.generationSettings?.approvalMode === "generate-and-wait" && item.approvalStatus !== "approved")) && !options.approve) throw new Error("Review and explicitly approve this content before uploading.");
    const caption = [item.caption, ...(item.hashtags || [])].filter(Boolean).join("\n\n").trim();
    if (!caption) throw new Error("Add a caption or hashtag in My Contents before uploading.");
    if (kind !== "text" && !/^https:\/\//i.test(media.assetUrl || "")) throw new Error("This content needs an accessible HTTPS media URL before uploading.");
    const previous = (item.uploads || []).filter(row => row.accountId === accountId);
    if (previous.length && (previous[previous.length - 1].status !== "failed" || !options.retry)) throw new Error("This content has already been submitted to this account. Check its upload history before posting again.");
    const uploadId = `ca_${crypto.createHash("sha256").update(`${workspaceId}:${contentId}:${accountId}:${previous.length}`).digest("hex").slice(0, 40)}`;
    if (item.publishingStartedAt && !item.uploads?.length) throw new Error("This content already has a publishing request. Check its existing result first.");
    const upload: ContentUpload = { id: uploadId, accountId, platform: account.platform, accountName: account.displayName, caption, profile: state.profile, status: "submitting", createdAt: new Date().toISOString(), requestId: uploadId };
    if (options.approve) { item.approvalStatus = "approved"; item.approvedAt = new Date().toISOString(); }
    item.uploads ||= [];
    item.uploads.push(upload);
    item.publishingStartedAt ||= upload.createdAt;
    return { caption, mediaUrl: media.assetUrl, upload };
  });
  const uploadId = snapshot.upload.id;
  try {
    // title is the post body for text/photo platforms. Never send the internal prompt/title.
    const input = { title: snapshot.caption, description: snapshot.caption, platform: account.platform as Platform, workspaceId, accountId, requestId: uploadId };
    const result = kind === "video" ? await publishVideoPost({ ...input, title: account.key === "youtube" ? snapshot.caption.slice(0, 100) : snapshot.caption, videoUrl: snapshot.mediaUrl! }) : kind === "image" ? await publishPhotoPost({ ...input, photoUrl: snapshot.mediaUrl! }) : await publishTextPost(input);
    return await mutateDb(store => {
      const row = store.publishQueue.find(item => item.id === contentId && item.workspaceId === workspaceId)!.uploads!.find(item => item.id === uploadId)!;
      row.status = "processing";
      row.requestId = result.request_id || uploadId;
      row.jobId = result.job_id;
      row.message = "Accepted by Upload Post. Refresh status to confirm the platform result.";
      return row;
    });
  } catch {
    // Timeouts can happen after the provider accepted the post. Never blindly resubmit.
    return await mutateDb(store => {
      const row = store.publishQueue.find(item => item.id === contentId && item.workspaceId === workspaceId)!.uploads!.find(item => item.id === uploadId)!;
      row.status = "unknown";
      row.message = "Upload receipt could not be confirmed. Refresh status or check Upload Post before attempting another post.";
      return row;
    });
  }
}

export async function refreshContentUpload(workspaceId: string, contentId: string, uploadId: string) {
  const db = await readDb();
  const upload = db.publishQueue.find(row => row.id === contentId && row.workspaceId === workspaceId)?.uploads?.find(row => row.id === uploadId);
  if (!upload) throw new Error("Upload not found.");
  if (["published", "failed", "draft"].includes(upload.status)) return upload;
  const query = upload.jobId ? `job_id=${encodeURIComponent(upload.jobId)}` : `request_id=${encodeURIComponent(upload.requestId || upload.id)}`;
  const result = await uploadRequest(`/uploadposts/status?${query}`);
  const platform = upload.platform.toLowerCase();
  const outcome = Array.isArray(result.results) ? result.results.find((row: {platform?: string}) => row.platform === platform) : undefined;
  let status: ContentUpload["status"] = "processing";
  let message = "Upload Post is still processing this upload.";
  if (outcome?.fallback_to_inbox) { status = "draft"; message = "Delivered to TikTok inbox/drafts. Open TikTok to finish publishing."; }
  else if (outcome?.skipped || outcome?.status === "failed" || outcome?.success === false || result.status === "failed") { status = "failed"; message = "The platform did not publish this upload. Check the account connection and Upload Post history."; }
  else if (result.status === "completed" && outcome?.success === true) { status = "published"; message = "Publishing confirmed by Upload Post."; }
  else if (result.status === "completed") { status = "unknown"; message = "Upload completed without a confirmed result for this account. Check Upload Post history."; }
  return mutateDb(store => {
    const row = store.publishQueue.find(item => item.id === contentId && item.workspaceId === workspaceId)!.uploads!.find(item => item.id === uploadId)!;
    row.status = status; row.message = message;
    const item = store.publishQueue.find(item => item.id === contentId && item.workspaceId === workspaceId)!;
    if (status === "published") item.status = "published";
    if (typeof outcome?.post_url === "string" && /^https:\/\//.test(outcome.post_url)) row.postUrl = outcome.post_url;
    return row;
  });
}
