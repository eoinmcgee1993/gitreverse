import type { NextRequest } from "next/server";
import Stripe from "stripe";
import { getAuthenticatedUser } from "@/lib/auth-request";
import {
  buildDefaultBillingStatus,
  coerceBillingStatus,
  type BillingStatus,
} from "@/lib/billing-config";
import { getSupabase } from "@/lib/supabase";

function getStripeClient(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) return null;
  return new Stripe(key, { apiVersion: "2025-02-24.acacia" });
}

async function queryBillingStatus(
  input: PremiumCheckInput
): Promise<BillingStatus | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const trimmedUserId = input.userId?.trim() || null;
  const trimmedAuthEmail = input.authEmail?.trim() || null;

  const { data, error } = await supabase.rpc("get_billing_status", {
    p_user_id: trimmedUserId,
    p_auth_email: trimmedAuthEmail,
    p_header_email: null,
  });
  if (error) {
    console.warn("[subscriber] get_billing_status:", error.message);
    return null;
  }
  return coerceBillingStatus(data);
}

export async function checkActiveSubscriberByUserId(
  userId: string
): Promise<boolean | null> {
  const trimmed = userId.trim();
  if (!trimmed) return false;
  const status = await queryBillingStatus({ userId: trimmed });
  if (!status) return null;
  return status.subscribed;
}

export type PremiumCheckInput = {
  userId?: string | null;
  authEmail?: string | null;
};

export async function getBillingStatus(
  input: PremiumCheckInput
): Promise<BillingStatus> {
  return (await queryBillingStatus(input)) ?? buildDefaultBillingStatus();
}

export async function isPremium(input: PremiumCheckInput): Promise<boolean> {
  return (await getBillingStatus(input)).subscribed;
}

/** Resolve entitlements only from the verified Supabase identity. */
export async function isPremiumFromRequest(req: NextRequest): Promise<boolean> {
  const user = await getAuthenticatedUser(req);
  if (!user) return false;
  return isPremium({ userId: user.id, authEmail: user.email });
}

export async function getBillingStatusFromRequest(
  req: NextRequest
): Promise<BillingStatus> {
  const user = await getAuthenticatedUser(req);
  if (!user) return buildDefaultBillingStatus();
  return getBillingStatus({ userId: user.id, authEmail: user.email });
}

/**
 * Verify a completed Stripe Checkout Session belongs to the authenticated
 * Supabase user before linking its customer record.
 */
export async function getVerifiedCheckoutSessionForUser(
  sessionId: string,
  userId: string
): Promise<{ customerId: string | null } | null> {
  const stripe = getStripeClient();
  if (!stripe) return null;

  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    const sessionUserId =
      session.metadata?.supabase_user_id ?? session.client_reference_id;
    if (sessionUserId !== userId) return null;
    if (session.status !== "complete") return null;
    if (
      session.payment_status !== "paid" &&
      session.payment_status !== "no_payment_required"
    ) {
      return null;
    }

    const customerId =
      typeof session.customer === "string"
        ? session.customer
        : session.customer?.id ?? null;
    return { customerId };
  } catch (err) {
    console.warn(
      "[subscriber] getVerifiedCheckoutSessionForUser:",
      err instanceof Error ? err.message : String(err)
    );
    return null;
  }
}

/** Stamp a verified Stripe customer with the authenticated Supabase user id. */
export async function linkStripeCustomerToUser(
  customerId: string,
  userId: string
): Promise<boolean> {
  const stripe = getStripeClient();
  if (!stripe) return false;
  const trimmedCustomer = customerId.trim();
  const trimmedUser = userId.trim();
  if (!trimmedCustomer || !trimmedUser) return false;

  try {
    await stripe.customers.update(trimmedCustomer, {
      metadata: { supabase_user_id: trimmedUser },
    });
    return true;
  } catch (err) {
    console.warn(
      "[subscriber] linkStripeCustomerToUser:",
      err instanceof Error ? err.message : String(err)
    );
    return false;
  }
}
