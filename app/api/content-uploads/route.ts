import { NextResponse } from "next/server";
import { currentUser } from "@/lib/session";
import { refreshContentUpload, submitContentUpload } from "@/lib/content-upload";
const headers = { "Cache-Control": "no-store" };
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  const body = await request.json().catch(() => null);
  if (typeof body?.contentId !== "string" || typeof body?.accountId !== "string" || !Number.isInteger(body.copyRevision) || body.confirm !== true) return NextResponse.json({ error: "Review and confirm the content and destination account." }, { status: 400, headers });
  try { return NextResponse.json({ upload: await submitContentUpload(user.workspaceId, body.contentId, body.accountId, body.copyRevision, { retry: body.retry === true, approve: body.approve === true }) }, { status: 202, headers }); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Upload could not start." }, { status: 409, headers }); }
}
export async function PATCH(request: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  const body = await request.json().catch(() => null);
  if (typeof body?.contentId !== "string" || typeof body?.uploadId !== "string") return NextResponse.json({ error: "Choose an upload." }, { status: 400, headers });
  try { return NextResponse.json({ upload: await refreshContentUpload(user.workspaceId, body.contentId, body.uploadId) }, { headers }); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Could not refresh upload status." }, { status: 502, headers }); }
}
