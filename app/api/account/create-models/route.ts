import { NextResponse } from "next/server";
import { currentUser } from "@/lib/session";
import { getCreateModelCatalog } from "@/lib/providers/kie-catalog";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
export async function GET() {
  if (!await currentUser()) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  try { return NextResponse.json(await getCreateModelCatalog(), { headers }); }
  catch { return NextResponse.json({ error: "Could not check models. Refresh models to try again." }, { status: 503, headers }); }
}
