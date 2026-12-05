/**
 * Copy and worked examples for the occasion landing pages
 * (/occasions/weddings, /corporate, /house-parties, /gifting — rendered by
 * components/Occasions/OccasionLandingPage.tsx).
 *
 * Every number shown here comes from `subpagePlan`, i.e. the same pure
 * functions the 7-step planner on the page uses — never hand-typed — so the
 * hero "pour sheet" and the Q&A answers always agree with the calculator.
 * No prices: quantities only (prices come from the live catalogue in the
 * planner and are confirmed at checkout).
 */
import { subpagePlan, type SubpagePlan } from './occasionSubpagePlan';
import { FINE_CATEGORIES } from './occasionCategories';
import { GIFT_FORMATS, giftingLines, giftRecipients, type GiftGroup } from './giftingPlan';

export type LandingSlug = 'weddings' | 'corporate' | 'house-parties' | 'gifting';

/** Two-colour accent per occasion; applied as CSS variables (no dynamic Tailwind classes). */
export type LandingTheme = { deep: string; accent: string; wash: string; ink: string };

export type LandingQuestion = { question: string; answer: string };

export type LandingContent = {
  theme: LandingTheme;
  /** Small label above the H1. */
  eyebrow: string;
  /** H2 of the planner on this page (unique per page instead of the generic one). */
  plannerTitle: string;
  /** The worked example the pour sheet and first answer use (no example for gifting). */
  example?: { guests: number; hours: number; label: string };
  /** Gifting's worked example: recipient groups + chosen drinks (lib/giftingPlan.ts). */
  giftExample?: { label: string; groups: GiftGroup[]; categories: string[] };
  /** Static questions; the first question is the computed "how much" one when there is an example. */
  questions: LandingQuestion[];
  guidesHeading: string;
  shopHeading: string;
};

const CONTENT: Record<LandingSlug, LandingContent> = {
  weddings: {
    theme: { deep: '#17392e', accent: '#d9b66c', wash: '#f3efe2', ink: '#10261f' },
    eyebrow: 'Weddings · Abuja',
    plannerTitle: 'Size the drinks for your wedding',
    example: { guests: 100, hours: 5, label: 'Reception for 100 guests, 5 hours' },
    questions: [
      { question: 'Are ice, glasses and serving staff included?', answer: 'No. Product prices cover the drinks only. The planner’s Extras step estimates ice, cooling and servers for your guest count so you can arrange them with your venue or caterer.' },
      { question: 'Can I plan the toast separately from the meal?', answer: 'Yes. Choose champagne or sparkling wine among the drink types and the planner sizes the toast on its own line, apart from the wine, beer and soft drinks for the meal.' },
      { question: 'Does sending the plan reserve the bottles?', answer: 'No. Sending the plan from the Review step does not reserve stock or take payment: our team confirms the bottles, prices and delivery for your date first. Bottles you add to the cart are priced at checkout.' },
    ],
    guidesHeading: 'More wedding guides',
    shopHeading: 'Shop wedding drinks',
  },
  corporate: {
    theme: { deep: '#1f2a44', accent: '#c9a45c', wash: '#eef0f4', ink: '#141c30' },
    eyebrow: 'Corporate events · Nigeria',
    plannerTitle: 'Size the drinks for your corporate event',
    example: { guests: 50, hours: 3, label: 'Client reception for 50 guests, 3 hours' },
    questions: [
      { question: 'Can I order event drinks and client gifts together?', answer: 'Yes, but plan them as two lists. An event order needs a receiving and serving plan; gifts need each recipient’s preferences and a clear delivery address. Packaging, messages and multiple-address delivery are confirmed with our team.' },
      { question: 'Are ice, glasses and serving staff included?', answer: 'No. Product prices cover the drinks only. The planner’s Extras step estimates ice, cooling and servers so you can book them with your venue.' },
      { question: 'Does sending the plan reserve the bottles?', answer: 'No. Our team confirms the bottles, sellers, prices and delivery fees first. Share any invoice or procurement requirements before you pay.' },
    ],
    guidesHeading: 'More corporate guides',
    shopHeading: 'Shop corporate drinks',
  },
  'house-parties': {
    theme: { deep: '#171b32', accent: '#f4c782', wash: '#f4f1ea', ink: '#10132a' },
    eyebrow: 'House parties & birthdays · Abuja',
    plannerTitle: 'Size the drinks for your party',
    example: { guests: 30, hours: 5, label: 'House party for 30 guests, 5 hours' },
    questions: [
      { question: 'Is same-day delivery available?', answer: 'Sometimes. Same-day options depend on your address and the time you order, and are never guaranteed. Confirm your address’s delivery options before you pay.' },
      { question: 'Are ice, cups and mixers included?', answer: 'Ice, cups, chilling and bartending are not included unless agreed with our team. Mixers are drinks: pick them in the planner like any other category. The Extras step estimates ice and coolers for your guest count.' },
      { question: 'Who can receive the order?', answer: 'Alcohol is sold to adults aged 18 and over, so plan for an adult to receive the delivery.' },
    ],
    guidesHeading: 'More party guides',
    shopHeading: 'Shop party drinks',
  },
  gifting: {
    theme: { deep: '#351014', accent: '#f0d2a8', wash: '#f7ede6', ink: '#2a0c10' },
    eyebrow: 'Gifts · Abuja',
    plannerTitle: 'Plan gifts for one person or a whole team',
    giftExample: {
      label: 'Year-end gifts for 28 people',
      groups: [
        { id: 'g1', label: 'Clients', recipients: 3, budget: 0, format: 'hamper', alcoholFree: false },
        { id: 'g2', label: 'Staff', recipients: 20, budget: 0, format: 'pair', alcoholFree: false },
        { id: 'g3', label: 'Alcohol-free', recipients: 5, budget: 0, format: 'single', alcoholFree: true },
      ],
      categories: ['champagne', 'red-wine', 'whisky', 'juice'],
    },
    questions: [
      { question: 'Can I plan a gift for just one person?', answer: 'Yes. In the planner choose Gifting, then “Just one person”: pick the gift format — one bottle, a bottle plus an alcohol-free drink, or a hamper of three — add a budget if you like, and choose the drink. Groups are only for buying for several people at once.' },
      { question: 'Can I add a personal message?', answer: 'Yes. Add your wording in the cart or at checkout. For special presentation, confirm the details with our team before you pay.' },
      { question: 'Is gift packaging included?', answer: 'Only when it is confirmed for that offer. Gift packaging is an optional add-on where available, so check the price in your cart; a bottle photo does not guarantee a box or hamper.' },
      { question: 'Who can receive an alcoholic gift?', answer: 'An adult aged 18 or over. If you are unsure whether the recipient drinks alcohol, choose a non-alcoholic option rather than guessing.' },
      { question: 'How do I plan gifts for a whole team?', answer: 'Split the recipients into groups in the planner — for example clients with a hamper of three, staff with a bottle plus an alcohol-free drink, and anyone who does not drink alcohol. Each group’s size and gift format sets how many bottles you need from the drinks you choose, and an optional budget per gift steers the bottle suggestions. Our team confirms stock and delivery for each address.' },
    ],
    guidesHeading: 'More gifting guides',
    shopHeading: 'Shop drinks gifts',
  },
};

export const isLandingSlug = (slug: string): slug is LandingSlug => Object.hasOwn(CONTENT, slug);

export function landingContent(slug: LandingSlug): LandingContent {
  return CONTENT[slug];
}

const LABELS = new Map(FINE_CATEGORIES.map(category => [category.id as string, category.label]));
const label = (key: string) => LABELS.get(key) ?? key;
const volume = (ml: number) => (ml >= 1000 ? `${ml / 1000}L` : `${ml / 10}cl`);

export type PourLine = { key: string; label: string; quantity: number; unit: string };

export type Pour = { lines: PourLine[]; caption: string; plan?: SubpagePlan };

/** The example plan as display rows (largest first), from the planner's own math. */
export function examplePour(slug: LandingSlug): Pour | null {
  const { example, giftExample } = CONTENT[slug];
  if (giftExample) {
    const lines = giftingLines(giftExample.groups, giftExample.categories)
      .map(line => ({ key: line.key, label: line.label, quantity: line.bottles, unit: '' }))
      .sort((a, b) => b.quantity - a.quantity);
    const caption = giftExample.groups.map(group => `${group.recipients} ${group.label.toLowerCase()} · ${GIFT_FORMATS[group.format].label.toLowerCase()}`).join(' / ');
    return lines.length ? { lines, caption } : null;
  }
  if (!example) return null;
  const plan = subpagePlan({ occasion: slug, guests: example.guests, hours: example.hours });
  if (!plan.hasGuestPlan || !plan.lines.length) return null;
  const lines = plan.lines
    .map(line => ({ key: line.key, label: label(line.key), quantity: line.bottles, unit: volume(plan.unitMl[line.key] ?? 750) }))
    .sort((a, b) => b.quantity - a.quantity);
  const caption = `${plan.adults} adults${plan.children ? ` · ${plan.children} children` : ''} · mixed pace`;
  return { plan, lines, caption };
}

/** Title line of the pour sheet. */
export const exampleLabel = (slug: LandingSlug) => CONTENT[slug].giftExample?.label ?? CONTENT[slug].example?.label ?? '';

/** All questions for the page; the computed "how much" answer leads when there is an example. */
export function landingQuestions(slug: LandingSlug): LandingQuestion[] {
  const content = CONTENT[slug];
  const pour = examplePour(slug);
  if (content.giftExample && pour) {
    const recipients = giftRecipients(content.giftExample.groups);
    const list = pour.lines.map(line => `${line.quantity} × ${line.label.toLowerCase()}`);
    return [{
      question: `How many bottles do I need for ${recipients} gifts?`,
      answer: `It depends on the gift format, not on how much people drink. For example ${pour.caption.replace(/ \/ /g, ', ')} needs ${list.slice(0, -1).join(', ')} and ${list[list.length - 1]} when you choose those drinks: each hamper holds two bottles and one alcohol-free item, each bottle-plus gift one of each, and alcohol-free recipients get only alcohol-free choices. Set your own groups in the planner above.`,
    }, ...content.questions];
  }
  if (!pour?.plan || !content.example) return content.questions;
  const { guests, hours } = content.example;
  const { plan, lines } = pour;
  const list = lines.map(line => `${line.quantity} × ${line.label.toLowerCase()}`);
  const people = plan.children ? `${plan.adults} adults and ${plan.children} children` : `${plan.adults} adults`;
  const noun = slug === 'weddings' ? 'wedding' : slug === 'corporate' ? 'corporate event' : 'party';
  return [{
    question: `How many drinks do I need for a ${guests}-guest ${noun}?`,
    answer: `For ${guests} guests (${people}) over ${hours} hours at a mixed pace, the planner suggests ${list.slice(0, -1).join(', ')} and ${list[list.length - 1]} (standard bottle, can or carton sizes). Change the guest count, hours or pace in the planner above and every line resizes.`,
  }, ...content.questions];
}
