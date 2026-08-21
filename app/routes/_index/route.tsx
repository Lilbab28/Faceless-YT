import type { LoaderFunctionArgs } from "react-router";
import { redirect, Form, useLoaderData } from "react-router";

import { login } from "../../shopify.server";

import styles from "./styles.module.css";

/**
 * The public page at the app's root URL.
 *
 * Merchants who open the app from inside Shopify admin never see this — they
 * arrive at /app with a `shop` parameter and get redirected straight there.
 * This page is for someone who types the bare domain into a browser.
 */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);

  if (url.searchParams.get("shop")) {
    throw redirect(`/app?${url.searchParams.toString()}`);
  }

  return { showForm: Boolean(login) };
};

export default function App() {
  const { showForm } = useLoaderData<typeof loader>();

  return (
    <div className={styles.index}>
      <div className={styles.content}>
        <h1 className={styles.heading}>Your Shopify catalogue, in Airtable</h1>
        <p className={styles.text}>
          Keep your products and variants in an Airtable base your whole team
          can work in — updated automatically whenever something changes in
          Shopify.
        </p>
        {showForm && (
          <Form className={styles.form} method="post" action="/auth/login">
            <label className={styles.label}>
              <span>Shop domain</span>
              <input className={styles.input} type="text" name="shop" />
              <span>e.g: my-shop-domain.myshopify.com</span>
            </label>
            <button className={styles.button} type="submit">
              Log in
            </button>
          </Form>
        )}
        <ul className={styles.list}>
          <li>
            <strong>Fast first import</strong>. We pull your whole catalogue
            using Shopify&rsquo;s bulk export, so rows start appearing in
            Airtable within seconds rather than after a long wait.
          </li>
          <li>
            <strong>Stays up to date</strong>. Edit a product in Shopify and the
            matching Airtable row updates on its own.
          </li>
          <li>
            <strong>Tells you when something breaks</strong>. If a sync fails you
            get a plain-English reason on the status page, not silence.
          </li>
        </ul>
      </div>
    </div>
  );
}
