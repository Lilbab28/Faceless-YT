declare module "*.css";

/**
 * Type declaration for `<s-app-nav>`.
 *
 * This element is provided by Shopify App Bridge at runtime (it draws the app's
 * navigation inside Shopify admin), but neither `@shopify/app-bridge-react` nor
 * `@shopify/polaris-types` currently ships a TypeScript definition for it. The
 * official Shopify template hits the same problem — `npm run typecheck` fails
 * on a clean copy of it.
 *
 * Declaring it here tells TypeScript the element is real. It follows the same
 * pattern `@shopify/polaris-types` uses for every other `s-` element.
 *
 * If a future release of App Bridge or Polaris adds this type, delete this
 * block — TypeScript will tell us if it becomes a duplicate.
 */
import type { HTMLAttributes } from "react";

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "s-app-nav": HTMLAttributes<HTMLElement>;
    }
  }
}
