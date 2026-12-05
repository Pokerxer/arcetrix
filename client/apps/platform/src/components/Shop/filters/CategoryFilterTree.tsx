'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import { PiCaretDown, PiCaretRight } from 'react-icons/pi';
import type { CategoryGroup } from './filterTaxonomy';

type Selection = string | string[] | null;

interface Props {
  groups: CategoryGroup[];
  /** Canonical value → human label. */
  labels: Record<string, string>;
  selected: Selection;
  applied: Selection;
  selectedSubs: Selection;
  appliedSubs: Selection;
  getCountByCategory: (value: string) => number;
  getCountBySubCategory: (value: string) => number;
  onToggleCategory: (value: string) => void;
  onToggleSubCategory: (value: string) => void;
}

const contains = (selection: Selection, value: string) =>
  Array.isArray(selection) ? selection.includes(value) : selection === value;

const normalize = (value: string) => value.trim().toLocaleLowerCase().replace(/\s+/g, ' ');

/**
 * Hierarchical category filter (audit item 8): parent beverage groups
 * (Spirits, Wine, …) disclose their categories, and each category discloses
 * its subcategories only once it is selected or deliberately expanded.
 * Groups holding an applied selection open automatically so a filter picked
 * elsewhere (URL, taste chip) is always visible when the drawer opens.
 */
export default function CategoryFilterTree({
  groups, labels, selected, applied, selectedSubs, appliedSubs,
  getCountByCategory, getCountBySubCategory,
  onToggleCategory, onToggleSubCategory,
}: Props) {
  const [query, setQuery] = useState('');
  const search = normalize(query);

  // Which parent categories have their subcategory list revealed?
  const [openParents, setOpenParents] = useState<Set<string>>(new Set());
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set());

  const matches = (value: string) => {
    if (!search) return true;
    const label = normalize(labels[value] ?? value);
    return label.includes(search);
  };

  // Applied selections (categories or subcategories) always stay visible:
  // open their group and reveal their subcategory list.
  useEffect(() => {
    const nextGroups = new Set<string>();
    const nextParents = new Set<string>();
    for (const group of groups) {
      const categoryHit = group.categories.some((c) => contains(applied, c.value));
      const subHit = group.subFamilies.some((f) =>
        f.options.some((s) => contains(appliedSubs, s.value)));
      if (categoryHit || subHit) nextGroups.add(group.key);
      for (const family of group.subFamilies) {
        if (family.options.some((s) => contains(appliedSubs, s.value))) {
          nextParents.add(family.parentSlug);
        }
      }
      // Pending subcategory selections made inside this drawer keep their
      // parent revealed across re-renders too.
      for (const family of group.subFamilies) {
        if (family.options.some((s) => contains(selectedSubs, s.value))) {
          nextParents.add(family.parentSlug);
        }
      }
    }
    setOpenGroups(nextGroups);
    setOpenParents(nextParents);
    // Re-evaluate only when applied selections or the available groups change.
  }, [applied, appliedSubs, selectedSubs, groups]);

  const toggleGroup = (key: string) => {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleParent = (slug: string) => {
    setOpenParents((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  };

  const searchId = useId();
  const searching = search.length > 0;
  // While searching, every matching group discloses so hits are clickable.
  const visibleGroups = useMemo(
    () => groups.filter((group) =>
      group.categories.some((c) => matches(c.value)) ||
      group.subFamilies.some((f) => f.options.some((s) => matches(s.value)))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [groups, search, labels],
  );
  const isGroupOpen = (group: CategoryGroup) => searching || openGroups.has(group.key);

  return (
    <div className="min-w-0 px-1 pb-2">
      <label htmlFor={searchId} className="sr-only">Search categories</label>
      <div className="relative mb-2">
        <input
          id={searchId}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search categories…"
          className="w-full rounded-lg border border-gray-300 bg-white py-2.5 pl-3 pr-3 text-sm outline-none focus:border-[#b20202] focus:ring-2 focus:ring-[#b20202]/20 [&::-webkit-search-cancel-button]:hidden"
        />
      </div>

      <div className="space-y-1">
        {visibleGroups.map((group) => {
          const open = isGroupOpen(group);
          const groupCount = group.categories.reduce(
            (sum, c) => sum + getCountByCategory(c.value), 0);
          const panelId = `cat-group-${group.key}`;
          return (
            <div key={group.key} className="rounded-lg">
              <button
                type="button"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => toggleGroup(group.key)}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-2.5 text-left transition-colors hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#b20202]"
              >
                {open
                  ? <PiCaretDown aria-hidden="true" size={14} className="shrink-0 text-gray-400" />
                  : <PiCaretRight aria-hidden="true" size={14} className="shrink-0 text-gray-400" />}
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-gray-800">
                  {group.label}
                </span>
                <span aria-hidden="true" className="shrink-0 text-xs tabular-nums text-gray-400">
                  {groupCount}
                </span>
              </button>
              {open && (
                <div id={panelId} className="ml-4 border-l border-gray-100 pl-2">
                  {group.categories.map((category) => {
                    const checked = contains(selected, category.value);
                    const changed = checked !== contains(applied, category.value);
                    const subs = group.subFamilies.find((f) => f.parentSlug === category.value);
                    const parentOpen = subs && (openParents.has(category.value) || checked);
                    const subsPanelId = `cat-subs-${category.value}`;
                    return (
                      <div key={category.value} className="rounded-lg">
                        <div className="flex items-start gap-1">
                          <label className="flex min-h-10 flex-1 cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-sm transition-colors hover:bg-gray-50">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => onToggleCategory(category.value)}
                              aria-label={category.label}
                              className="h-4 w-4 shrink-0 accent-[#b20202] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b20202]"
                            />
                            <span className="min-w-0 flex-1 break-words">{category.label}</span>
                            {changed && (
                              <span aria-hidden="true" title="Not applied yet"
                                className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                            )}
                            <span aria-hidden="true" className="shrink-0 text-xs tabular-nums text-gray-400">
                              {getCountByCategory(category.value)}
                            </span>
                          </label>
                          {subs && subs.options.length > 0 && (
                            <button
                              type="button"
                              aria-expanded={Boolean(parentOpen)}
                              aria-controls={subsPanelId}
                              aria-label={`${parentOpen ? 'Hide' : 'Show'} types in ${category.label}`}
                              onClick={() => toggleParent(category.value)}
                              className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-gray-400 hover:bg-gray-100 hover:text-gray-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#b20202]"
                            >
                              {parentOpen
                                ? <PiCaretDown aria-hidden="true" size={14} />
                                : <PiCaretRight aria-hidden="true" size={14} />}
                            </button>
                          )}
                        </div>
                        {subs && parentOpen && (
                          <div id={subsPanelId} className="mb-1 ml-6 border-l border-gray-100 pl-2">
                            {subs.options.map((sub) => {
                              const subChecked = contains(selectedSubs, sub.value);
                              const subChanged = subChecked !== contains(appliedSubs, sub.value);
                              return (
                                <label
                                  key={sub.value}
                                  className="flex min-h-9 cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-sm transition-colors hover:bg-gray-50"
                                >
                                  <input
                                    type="checkbox"
                                    checked={subChecked}
                                    onChange={() => onToggleSubCategory(sub.value)}
                                    aria-label={sub.label}
                                    className="h-3.5 w-3.5 shrink-0 accent-[#b20202] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b20202]"
                                  />
                                  <span className="min-w-0 flex-1 break-words text-gray-600">{sub.label}</span>
                                  {subChanged && (
                                    <span aria-hidden="true" title="Not applied yet"
                                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                                  )}
                                  <span aria-hidden="true" className="shrink-0 text-xs tabular-nums text-gray-400">
                                    {getCountBySubCategory(sub.value)}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {!group.categories.length && (
                    <p className="px-2 py-3 text-sm text-gray-400">No categories found</p>
                  )}
                </div>
              )}
            </div>
          );
        })}
        {!visibleGroups.length && (
          <p className="px-2 py-6 text-center text-sm text-gray-500">No categories found</p>
        )}
      </div>
    </div>
  );
}
