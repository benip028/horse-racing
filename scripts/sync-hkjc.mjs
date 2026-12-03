/**
 * CLI script to sync HKJC data
 * Usage: npm run sync:hkjc
 * Requires dev server running OR set APP_URL env var
 */

const APP_URL = process.env.APP_URL || "http://localhost:3000";

async function main() {
  console.log(`Syncing HKJC data via ${APP_URL}/api/sync/hkjc ...`);

  const response = await fetch(`${APP_URL}/api/sync/hkjc`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ daysBack: 7, dryRun: true }),
  });

  const data = await response.json();

  if (!response.ok) {
    console.error("Sync failed:", data);
    process.exit(1);
  }

  console.log("Sync result:", JSON.stringify(data, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
