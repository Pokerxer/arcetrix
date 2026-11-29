'use client';
import { useEffect, useRef, useState } from 'react';
import Breadcrumb from '@/components/Breadcrumb/Breadcrumb';

interface SearchHeroProps {
  heading: string;
  query: string;
  onSearch: (value: string) => void;
}

export default function SearchHero({ heading, query, onSearch }: SearchHeroProps) {
  const [value, setValue] = useState(query);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  useEffect(() => { setValue(query); }, [query]);

  // Move focus to the heading after a new search (skip the initial mount).
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    headingRef.current?.focus();
  }, [query]);

  const submit = () => { if (value.trim()) onSearch(value.trim()); };

  return (
    <>
      <div className="relative w-full">
        <Breadcrumb heading="Search Result" subHeading="Search Result" />
      </div>
      <div className="shop-product breadcrumb1 lg:pt-14 md:pt-12 pt-10 lg:pb-4 md:pb-3 pb-2">
        <div className="container flex flex-col items-center">
          <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-bold text-gray-900 text-center outline-none">
            {heading}
          </h1>
          <div className="lg:w-1/2 sm:w-3/5 w-full md:h-[52px] h-[44px] sm:mt-8 mt-5">
            <div className="w-full h-full relative">
              <input
                type="text"
                placeholder="Search drinks, brands or tasting notes"
                aria-label="Search drinks"
                className="caption1 w-full h-full pl-4 md:pr-[150px] pr-32 rounded-xl border border-line"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && submit()}
              />
              <button
                type="button"
                className="button-main absolute top-1 bottom-1 right-1 flex items-center justify-center"
                onClick={submit}
              >
                Search
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
