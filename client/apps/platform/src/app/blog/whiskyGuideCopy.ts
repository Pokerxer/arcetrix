import type { ContentBlock, Post } from './data';

const brandGuide = 'best-whisky-brands-to-buy-online-in-nigeria-2026-guide';
const budgetGuide = 'best-whisky-under-90-000-on-drinksharbour-right-now';

const guides: Record<string, { title: string; description: string; opening: ContentBlock[] }> = {
  [brandGuide]: {
    title: 'Best Whisky Brands to Buy in Nigeria',
    description: 'Compare Scotch, Irish and Japanese whisky brands in Nigeria. Find options for cocktails, sipping and gifts, then check bottle sizes and seller prices.',
    opening: [
      { type: 'h2', text: 'Which whisky brand should you choose?' },
      { type: 'ul', items: [
        'For cocktails and highballs, compare lighter blends such as [Ballantine’s](/brands/ballantines) and [Black & White](/brands/black-white).',
        'For a sipping whisky or gift, compare age, cask and presentation across [The Macallan](/brands/the-macallan), [Glenfiddich](/brands/glenfiddich) and [Glenlivet](/brands/glenlivet).',
        'For a different style, browse [Irish whiskey](/shop?category=irish-whiskey) and [Japanese whisky](/shop?category=japanese-whisky).',
      ] },
      { type: 'p', text: `Shopping to a fixed budget? See the [₦90,000 whisky guide](/blog/${budgetGuide}). Check the delivery options for [Abuja](/delivery/abuja) and [Lagos](/delivery/lagos) before choosing a seller.` },
    ],
  },
  [budgetGuide]: {
    title: 'Whisky Under ₦90,000 in Nigeria',
    description: 'Find whisky under ₦90,000 in Nigeria using a current price filter. Compare Scotch and Japanese whisky options by bottle size, seller and delivery cost.',
    opening: [
      { type: 'h2', text: 'How to shop within ₦90,000' },
      { type: 'p', text: 'Start with the [current whisky listings below ₦90,000](/shop?category=whisky&maxPrice=89999). The examples in this guide explain what to look for. Seller prices and available sizes can change.' },
      { type: 'ul', items: [
        'For a highball or home bar, use [William Lawson’s Blended Scotch](/product/william-lawson-blended-scotch-whisky) and [Label 5 Classic Black](/product/label-5-classic-black-whisky) as starting points, then check their current prices.',
        'For an alternative style, check the current offer for [Tenjaku Blended Whisky](/product/tenjaku-blended-whisky). Compare bottles at the same volume.',
        'If ₦90,000 is your total budget, allow for fees before choosing a bottle. Check [Abuja delivery](/delivery/abuja) or [Lagos delivery](/delivery/lagos) for zone details.',
      ] },
      { type: 'p', text: `For more styles and price points, read the [guide to whisky brands in Nigeria](/blog/${brandGuide}).` },
    ],
  },
};

export function applyWhiskyGuideCopy(post: Post): Post {
  if (!Object.hasOwn(guides, post.slug)) return post;
  const { title, description, opening } = guides[post.slug];
  const firstSection = post.content.findIndex(block => block.type === 'h2');
  const article = firstSection >= 0 ? post.content.slice(firstSection) : post.content;
  const body = post.slug === budgetGuide ? article.flatMap((block) => {
    if (block.type === 'h2' && block.text?.startsWith('Quick-Pick List')) {
      return [{ ...block, text: 'Whiskies to compare against your budget' }];
    }
    if (block.type === 'p' && block.text?.includes('Every bottle on this list')) {
      return [{ ...block, text: 'Reopen the [current whisky listings below ₦90,000](/shop?category=whisky&maxPrice=89999) to check seller prices before ordering.' }];
    }
    return [block];
  }) : article;

  return {
    ...post,
    title,
    excerpt: description,
    seo: { ...post.seo, metaTitle: `${title} | DrinksHarbour`, metaDescription: description },
    content: post.content.length ? [...opening, ...body] : [],
  };
}
