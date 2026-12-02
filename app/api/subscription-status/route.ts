import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth-request";
import { getBillingStatus } from "@/lib/subscriber";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json(
      { error: "Authorization header required" },
      { status: 401 }
    );
  }

  const status = await getBillingStatus({
    userId: user.id,
    authEmail: user.email,
  });

  return NextResponse.json(status);
}
