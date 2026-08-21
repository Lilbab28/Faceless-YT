import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";

/**
 * Mandatory compliance webhook: customers/redact
 *
 * Shopify sends this when a shopper asks the merchant to delete their data.
 * We have 30 days to erase it.
 *
 * This app only ever reads PRODUCTS, so there is nothing about a shopper to
 * erase. We record the request and return 200.
 *
 * If v2 ever syncs orders or customers, THIS is the handler that has to
 * actually delete rows — and the deletion has to reach Airtable too.
 */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic, payload } = await authenticate.webhook(request);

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
