import { NextResponse } from "next/server";
import { completeApproval, WorkflowError } from "@/lib/workflow";

export const dynamic = "force-dynamic";

export async function POST(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  try {
    await completeApproval(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof WorkflowError) {
      const status = err.code === "NOT_FOUND" ? 404 : 400;
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status },
      );
    }
    console.error("[complete-approval]", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
