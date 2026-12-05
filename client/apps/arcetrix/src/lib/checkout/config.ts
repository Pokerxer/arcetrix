import { mongoPaymentStore } from "./database";
import { koraProvider } from "./kora";
import { CheckoutError } from "./service";

type CheckoutConfig = { origin: string; secret: string; mongoUri: string; database: string };

function configuration(): CheckoutConfig | null {
  const secret = process.env.ARCETRIX_KORA_SECRET_KEY?.trim();
  const mongoUri = process.env.ARCETRIX_MONGODB_URI?.trim();
  const database = process.env.ARCETRIX_MONGODB_DB?.trim() || "arcetrix";
  const siteUrl = process.env.ARCETRIX_SITE_URL?.trim();
  if (!secret || !mongoUri || !siteUrl || !/^[a-zA-Z0-9_-]+$/.test(database)) return null;
  try {
    const site = new URL(siteUrl);
    const isLoopback = ["localhost", "127.0.0.1", "[::1]"].includes(site.hostname);
    if ((site.protocol !== "https:" && !(isLoopback && site.protocol === "http:")) ||
      site.username || site.password || site.pathname !== "/" || site.search || site.hash) return null;
    if (isLoopback && /^sk_live_/i.test(secret)) return null;
    return { origin: site.origin, secret, mongoUri, database };
  } catch {
    return null;
  }
}

export function checkoutAvailable() {
  return process.env.ARCETRIX_CHECKOUT_ENABLED === "true" && configuration() !== null;
}

export function checkoutServices() {
  const config = configuration();
  if (!config) throw new CheckoutError(503, "Online deposits are currently unavailable. Contact Arcetrix to arrange payment.");
  return {
    origin: config.origin,
    secret: config.secret,
    store: mongoPaymentStore(config.mongoUri, config.database),
    provider: koraProvider(config),
  };
}
