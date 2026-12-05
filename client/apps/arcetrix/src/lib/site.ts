export function getSiteUrl() {
  try {
    const url = new URL(process.env.ARCETRIX_SITE_URL || "https://arcetrix.com");
    if (url.protocol === "https:" || url.protocol === "http:") return new URL(url.origin);
  } catch {}
  return new URL("https://arcetrix.com");
}
