import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";

import { authenticate } from "../shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  // This one line is the whole install check. If the app is not properly
  // installed on this shop, it redirects into the install flow instead of
  // returning. Reaching the line below means we hold a valid access token.
  const { session } = await authenticate.admin(request);

  return {
    shop: session.shop,
    scopes: session.scope?.split(",") ?? [],
  };
};

export default function Index() {
  const { shop, scopes } = useLoaderData<typeof loader>();

  return (
    <s-page heading="Airtable Product Sync">
      <s-section heading="Connected to Shopify">
        <s-paragraph>
          This app is installed on <s-text type="strong">{shop}</s-text> and
          holds a valid access token. That is everything Step 1 needed to prove.
        </s-paragraph>
        <s-paragraph>
          Permissions granted:{" "}
          <s-text type="strong">{scopes.join(", ") || "none"}</s-text>. Read
          only — this version of the app cannot change anything in your store.
        </s-paragraph>
      </s-section>

      <s-section heading="What happens next">
        <s-paragraph>
          Nothing is syncing yet. The next steps add your Airtable connection,
          then the first full catalogue import, then automatic updates when a
          product changes.
        </s-paragraph>
      </s-section>

      <s-section slot="aside" heading="Build progress">
        <s-unordered-list>
          <s-list-item>Step 1 — App installs and runs ✅</s-list-item>
          <s-list-item>Step 2 — Read products from Shopify</s-list-item>
          <s-list-item>Step 3 — Connect Airtable</s-list-item>
          <s-list-item>Step 4 — First full catalogue sync</s-list-item>
          <s-list-item>Step 5 — Live updates via webhooks</s-list-item>
        </s-unordered-list>
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
