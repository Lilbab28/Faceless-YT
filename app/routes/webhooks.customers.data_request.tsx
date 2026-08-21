import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";

/**
 * Mandatory compliance webhook: customers/data_request
 *
 * Shopify sends this when a shopper asks the merchant for a copy of the data
 * we hold about them. We have 30 days to supply it.
 *
 * This app only ever reads PRODUCTS. We never request, receive or store
 * customer records, so the honest answer is always "we hold nothing".
 * We record that the request arrived and return 200 so Shopify stops retrying.
 *
 * `authenticate.webhook` verifies Shopify's HMAC signature for us and throws a
 * 401 if it doesn't match, so an attacker can't forge one of these.
 */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic, payload } = await authenticate.webhook(request);

  // Log the customer ID only. The payload also contains the shopper's email
  // and orders — logging those would spread the very PII we're being asked
  // about into our log files.
  console.log(
    JSON.stringify({
      event: "compliance_webhook",
      topic,
      shop,
      customerId: (payload as { customer?: { id?: number } })?.customer?.id ?? null,
      outcome: "no_customer_data_held",
    }),
  );

  return new Response();
};
