import React from "react";
import Link from "next/link";
import { resolveCategoryIcon } from "@/lib/category-icons";

/**
 * Audit item 4 (mobile homepage): the shopping categories were not visible
 * until deep in the page. These four chips sit directly under the hero so a
 * first-time mobile visitor can start shopping (Whisky, Wine, Champagne,
 * Soft drinks) without scrolling or opening the drawer.
 *
 * Links and icons resolve from the real catalog: when /api/categories answers,
 * each chip deep-links to the category's own route (/categories/<slug>) and
 * borrows its icon from the shared `category-icons` map. When the API is down
 * the chips stay visible through the shop's filtered category route instead —
 * the section never renders empty or breaks the layout.
 */

interface CategorySummary {
  slug: string;
  name: string;
  icon?: string;
  color?: string;
}

interface ChipDefinition {
  label: string;
  /** Category slugs accepted for this chip, most specific first. */
  keys: string[];
  /** Shop route filter when the catalog could not confirm a category. */
  fallback: string;
}

const CHIP_DEFS: ChipDefinition[] = [
  { label: "Whisky", keys: ["whisky", "whiskey", "scotch"], fallback: "whisky" },
  { label: "Wine", keys: ["wine", "red-wine", "white-wine"], fallback: "wine" },
  { label: "Champagne", keys: ["champagne", "sparkling-wine"], fallback: "champagne" },
  { label: "Soft drinks", keys: ["soft-drinks", "non-alcoholic", "mixers"], fallback: "non-alcoholic" },
];

async function fetchCategories(): Promise<CategorySummary[]> {
  const API_URL = process.env.NEXT_PUBLIC_API_URL || "";
  if (!API_URL) return [];
  try {
    const res = await fetch(`${API_URL}/api/categories`, { next: { revalidate: 300 } });
    if (!res.ok) return [];
    const data: unknown = await res.json();
    const list: unknown =
      (data as { data?: { categories?: unknown } })?.data?.categories ??
      (data as { categories?: unknown })?.categories ??
      (data as { data?: unknown })?.data;
    if (!Array.isArray(list)) return [];
    return list.flatMap((entry): CategorySummary[] => {
      const c = entry as { slug?: unknown; name?: unknown; icon?: unknown; color?: unknown };
      const slug = typeof c.slug === "string" ? c.slug : "";
      if (!slug) return [];
      return [{
        slug,
        name: typeof c.name === "string" ? c.name : slug,
        icon: typeof c.icon === "string" ? c.icon : undefined,
        color: typeof c.color === "string" ? c.color : undefined,
      }];
    });
  } catch {
    return [];
  }
}

interface ResolvedChip {
  label: string;
  href: string;
  icon: React.ElementType;
  color: string;
  bgTint: string;
}

function resolveChips(categories: CategorySummary[]): ResolvedChip[] {
  const bySlug = new Map(categories.map((c) => [c.slug, c]));
  return CHIP_DEFS.map((def) => {
    const category =
      def.keys.map((key) => bySlug.get(key)).find((c): c is CategorySummary => Boolean(c)) ??
      categories.find((c) => def.keys.some((key) => c.name.toLowerCase().includes(key)));
    const iconSource = category ?? { slug: def.fallback, name: def.label };
    const { icon, color, bgTint } = resolveCategoryIcon(iconSource);
    return {
      label: def.label,
      // A catalog-confirmed category gets its own page; the fallback keeps the
      // chip useful through the shop's category filter.
      href: category ? `/categories/${category.slug}` : `/shop?category=${def.fallback}`,
      icon,
      color,
      bgTint,
    };
  });
}

export default async function HomeCategoryChips() {
  const chips = resolveChips(await fetchCategories());
  return (
    <nav aria-label="Shop drinks by category" className="bg-white border-b border-gray-100">
      <div className="container mx-auto px-3 py-3">
        <ul className="grid grid-cols-4 gap-2">
          {chips.map((chip) => {
            const IconCmp = chip.icon;
            return (
              <li key={chip.label}>
                <Link
                  href={chip.href}
                  className="group flex h-full flex-col items-center gap-1.5 rounded-2xl border border-gray-100 bg-white px-1 py-2.5 shadow-sm transition-colors hover:border-red-200 hover:bg-red-50/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                >
                  <span className={`flex h-10 w-10 items-center justify-center rounded-full ${chip.bgTint} motion-safe:transition-transform motion-safe:group-hover:scale-105`}>
                    <IconCmp size={22} color={chip.color} aria-hidden="true" />
                  </span>
                  <span className="text-[11px] font-semibold leading-tight text-gray-800 text-center">
                    {chip.label}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
