import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth-request";
import {
  getBillingStatus,
  getVerifiedCheckoutSessionForUser,
  linkStripeCustomerToUser,
} from "@/lib/subscriber";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const sessionId = req.nextUrl.searchParams.get("session_id")?.trim();
  if (!sessionId) {
    return NextResponse.json(
      { error: "missing_session_id" },
      { status: 400 }
    );
  }

  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const session = await getVerifiedCheckoutSessionForUser(sessionId, user.id);
  if (!session) {
    return NextResponse.json(
      { error: "checkout_session_not_found" },
      { status: 404 }
    );
  }

  let linked = false;
  if (session.customerId) {
    linked = await linkStripeCustomerToUser(session.customerId, user.id);
  }

  const status = await getBillingStatus({
    userId: user.id,
    authEmail: user.email,
  });

  return NextResponse.json({
    email: user.email,
    linked,
    ...status,
  });
}
