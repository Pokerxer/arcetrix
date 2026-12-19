/**
 * Price-region toggle (tasks/global-positioning-and-pricing.md).
 *
 * Both price books are rendered into the static HTML; `<html data-region>` decides which
 * one shows (CSS in src/app/globals.css: .region-intl / .region-ng). Default is
 * "international" so crawlers and overseas visitors see USD list prices.
 *
 * Choice order:
 *   1. ?region=ng|international in the URL (also saved, so shared links stick)
 *   2. the visitor's own choice on <RegionSwitch>, saved in localStorage
 *   3. IP country from the `arcetrix-country` cookie, set by src/proxy.ts on Vercel
 *   4. browser time zone Africa/Lagos (local dev, or no country header)
 *   5. international
 */
export type Region = "international" | "ng";
export const REGION_STORAGE_KEY = "arcetrix-region";
export const COUNTRY_COOKIE = "arcetrix-country";

/** Countries that get the naira price book. Everyone else gets international USD. */
export const NAIRA_COUNTRIES = ["NG"] as const;

/** Inline script run before paint, so nobody sees the wrong price book flash. */
export const REGION_BOOT_SCRIPT = `(function(){var d=document.documentElement,ok=function(v){return v==="ng"||v==="international"},ls=function(){try{return localStorage}catch(e){return null}},q=null,s=null,m=null,r;try{q=new URLSearchParams(location.search).get("region")}catch(e){}try{var st=ls();s=st&&st.getItem("${REGION_STORAGE_KEY}");if(ok(q)&&st)st.setItem("${REGION_STORAGE_KEY}",q)}catch(e){}try{m=String(document.cookie||"").match(/(?:^|; )${COUNTRY_COOKIE}=([A-Z]{2})/)}catch(e){}if(ok(q))r=q;else if(ok(s))r=s;else if(m)r=${JSON.stringify(NAIRA_COUNTRIES)}.indexOf(m[1])>-1?"ng":"international";else{try{r=Intl.DateTimeFormat().resolvedOptions().timeZone==="Africa/Lagos"?"ng":"international"}catch(e){r="international"}}d.dataset.region=r})();`;
