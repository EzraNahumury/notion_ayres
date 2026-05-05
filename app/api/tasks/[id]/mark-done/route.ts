import { NextResponse } from "next/server";
import { markBranchDone, WorkflowError } from "@/lib/workflow";

export const dynamic = "force-dynamic";

export async function POST(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  try {
    const result = await markBranchDone(id);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof WorkflowError) {
      const status = err.code === "NOT_FOUND" ? 404 : 400;
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status },
      );
    }
    console.error("[mark-done]", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
