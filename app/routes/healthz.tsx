import db from "../db.server";

/**
 * Health check. Render (our host) pings this every few seconds. If it stops
 * returning 200, Render will not send traffic to a broken deploy.
 *
 * It checks the database too, because "the web server is up but the database
 * is unreachable" is exactly the failure we want to catch.
 *
 * Deliberately returns no detail about WHY it failed — this URL is public, so
 * error messages here would leak internals. The real reason goes to the logs.
 */
export const loader = async () => {
  try {
    await db.$queryRaw`SELECT 1`;
    return Response.json({ status: "ok" });
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "healthcheck_failed",
        reason: error instanceof Error ? error.message : String(error),
      }),
    );
    return Response.json({ status: "error" }, { status: 503 });
  }
};
