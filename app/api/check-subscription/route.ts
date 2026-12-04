import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth-request";
import { getBillingStatus } from "@/lib/subscriber";

export const runtime = "nodejs";

/** Legacy endpoint retained for compatibility, but never accepts a caller-supplied email. */
export async function GET(req: NextRequest) {
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const status = await getBillingStatus({
    userId: user.id,
    authEmail: user.email,
  });
  return NextResponse.json({ subscribed: status.subscribed, plan: status.plan });
}
