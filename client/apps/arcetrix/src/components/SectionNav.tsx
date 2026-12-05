"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  ["/core/", "Core"],
  ["/drinksharbour/", "DrinksHarbour"],
  ["/websites/", "Websites"],
  ["/solutions/", "Solutions"],
  ["/pricing/", "Pricing"],
];

export default function SectionNav() {
  const current = usePathname().replace(/\/?$/, "/");

  return (
    <nav className="site-nav" aria-label="Main navigation">
      {links.map(([href, label]) => <Link key={href} href={href}
        aria-current={current === href ? "page" : current.startsWith(href) ? "location" : undefined}>
        {label}
      </Link>)}
    </nav>
  );
}
