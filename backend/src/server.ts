import { buildApp } from "./app.ts";

const port = Number(process.env.PORT ?? 3000);
// A fixed "now" (ISO instant) for the browser scenario; real time when unset.
const fixedNow = process.env.APP_NOW;
const now = fixedNow === undefined ? Date.now : () => Date.parse(fixedNow);
if (Number.isNaN(now())) throw new Error(`APP_NOW is not a valid instant: ${fixedNow}`);
const app = buildApp({ logger: true, now });

try {
  await app.listen({ port, host: "0.0.0.0" });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
