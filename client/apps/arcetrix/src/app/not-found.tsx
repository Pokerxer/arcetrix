import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";

export default function NotFound() {
  return (
    <div className="shell" id="top">
      <SiteHeader />
      <main id="main" className="plain-headings">
        <div className="band nf-hero">
          <p className="label"><i aria-hidden="true"></i>Error 404</p>
          <h1>Page not found</h1>
          <p>The link may be out of date. Start from the Arcetrix homepage or contact us for help.</p>
          <div className="actions"><Link className="primary" href="/">Go to homepage</Link><Link className="simple" href="/contact/">Contact us</Link></div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
