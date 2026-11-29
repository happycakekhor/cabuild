import { NextResponse } from "next/server";
import { currentUser } from "@/lib/session";
import { mutateDb } from "@/lib/store";

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  let body;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  if (!body || typeof body.caption !== "string" || typeof body.hashtags !== "string" || !Number.isSafeInteger(body.copyRevision) || body.copyRevision < 0)
    return NextResponse.json({ error: "Send caption, hashtags and the saved copy version." }, { status: 400 });
  if (body.caption.length > 20000 || body.hashtags.length > 8000)
    return NextResponse.json({ error: "Keep the caption under 20,000 characters and hashtags under 8,000 characters." }, { status: 400 });
  const result = await mutateDb(db => {
    const item = db.publishQueue.find(row => row.id === params.id && row.workspaceId === user.workspaceId);
    if (!item) return { error: "Content not found.", status: 404 };
    if ((item.copyRevision || 0) !== body.copyRevision) return { error: "This copy changed elsewhere. Cancel editing to load the latest version, then try again. Your draft is still here.", status: 409, item };
    if ((item.publishingStartedAt && !item.uploads?.length && item.status !== "published") || item.uploads?.some(upload => ["submitting", "processing", "unknown"].includes(upload.status))) return { error: "Publishing is in progress. Wait for it to finish before editing this copy.", status: 409 };
    item.caption = body.caption;
    item.hashtags = body.hashtags.split(/[\s,]+/u).filter(Boolean);
    item.copyRevision = (item.copyRevision || 0) + 1;
    item.copyUpdatedAt = new Date().toISOString();
    const asset = db.assets.find(row => row.id === item.assetId && row.workspaceId === user.workspaceId);
    if (item.generationType === "text" || asset?.type === "text")
      item.assetUrl = `data:text/plain;charset=utf-8,${encodeURIComponent(`${item.caption}\n\n${item.hashtags!.join(" ")}`)}`;
    if (item.approvalStatus === "approved" && item.status !== "published") { item.approvalStatus = "pending"; item.approvedAt = undefined; }
    return { item };
  });
  return NextResponse.json(result, { status: "error" in result ? result.status : 200, headers: { "Cache-Control": "no-store" } });
}
