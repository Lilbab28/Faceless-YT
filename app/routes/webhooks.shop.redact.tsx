import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";

/**
 * Mandatory compliance webhook: shop/redact
 *
 * Shopify sends this roughly 48 hours after a merchant uninstalls the app.
 * At that point we must delete everything we hold about that shop.
 *
 * Unlike the two customer webhooks, this one has real work to do: we delete
 * the shop's stored sessions, which is where the Shopify access token lives.
 *
 * Written to be safe to run twice. Shopify retries webhooks, and the
 * app/uninstalled handler will usually have deleted these rows already —
 * `deleteMany` on rows that no longer exist is a no-op, not an error.
 */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic } = await authenticate.webhook(request);

  const { count } = await db.session.deleteMany({ where: { shop } });

  console.log(
    JSON.stringify({
      event: "compliance_webhook",
      topic,
      shop,
      outcome: "shop_data_deleted",
      sessionsDeleted: count,
    }),
  );

  return new Response();
};
