import { NextResponse } from "next/server";
import { currentUser } from "@/lib/session";
import { mutateDb } from "@/lib/store";
import { disconnectUploadAccount, getUploadAccounts } from "@/lib/upload-accounts";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  try { return NextResponse.json(await getUploadAccounts(user.workspaceId), { headers }); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Could not load accounts." }, { status: 502, headers }); }
}
export async function PATCH(request: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  const body = await request.json().catch(() => null);
  if (!body || typeof body.accountId !== "string" || typeof body.enabled !== "boolean") return NextResponse.json({ error: "Choose an account and enabled state." }, { status: 400, headers });
  try {
    const state = await getUploadAccounts(user.workspaceId);
    if (!state.accounts.some(row => row.id === body.accountId)) return NextResponse.json({ error: "Account not found." }, { status: 404, headers });
    await mutateDb(db => {
      const workspace = db.workspaces.find(row => row.id === user.workspaceId)!;
      const disabled = new Set(workspace.disabledUploadAccounts || []);
      if (body.enabled) disabled.delete(body.accountId); else disabled.add(body.accountId);
      workspace.disabledUploadAccounts = [...disabled];
    });
    return NextResponse.json({ success: true }, { headers });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Could not update account." }, { status: 502, headers }); }
}
export async function DELETE(request: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  const body = await request.json().catch(() => null);
  if (typeof body?.accountId !== "string" || body.confirm !== true) return NextResponse.json({ error: "Confirm the account to disconnect." }, { status: 400, headers });
  try {
    await disconnectUploadAccount(user.workspaceId, body.accountId);
    return NextResponse.json({ success: true }, { headers });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Could not disconnect account." }, { status: 502, headers }); }
}
