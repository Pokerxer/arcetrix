import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getOccasionPage, occasionPages } from '@/lib/commercialPages';
import { getOccasionSubpages } from '@/lib/occasions';
import CorporateShopping, { corporateCollections } from '@/components/Occasions/corporate/CorporateShopping';
import OccasionBuyingSteps from '@/components/Occasions/planning/OccasionBuyingSteps';
import CommercialGuide from '@/components/CommerceGuides/CommercialGuide';
import OccasionChatPlanner from '@/components/Occasions/OccasionChatPlanner';
import WeddingPage from '@/components/Weddings/WeddingPage';
import { loadOccasionOffers } from '@/components/Occasions/planning/occasionOffers';
import { CorporatePlanningBody, CorporatePlanningBelow } from '@/components/Occasions/corporate/CorporatePlanning';
import { PartyStorefrontHero, PartyStorefrontShopping, partyCollections } from '@/components/Occasions/house-parties/PartyStorefront';
import { HousePartiesPlanningBody, HousePartiesPlanningBelow } from '@/components/Occasions/house-parties/HousePartiesPlanning';
import { GiftingPlanningBody, GiftingPlanningBelow } from '@/components/Occasions/gifting/GiftingPlanning';
import SubpageNav from '@/components/Occasions/planning/SubpageNav';
import OccasionDrinksProvider from '@/components/Occasions/planning/OccasionDrinksContext';
import OccasionCtaBand from '@/components/Occasions/planning/OccasionCtaBand';
import { occasionMetadata } from '@/lib/occasionMetadata';
import { GiftStorefrontHero, GiftStorefrontShopping } from '@/components/Occasions/gifting/GiftStorefront';
import { giftCollections, loadGiftOffers } from '@/components/Occasions/gifting/giftCatalogue';

type Props = { params: Promise<{ occasion: string }> };

export function generateStaticParams() {
  return occasionPages.map(page => ({ occasion: page.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = getOccasionPage((await params).occasion);
  if (!page) return { title: 'Occasion not found', robots: { index: false, follow: false } };
  return occasionMetadata(page.slug, page.path, page.title, page.description);
}

export default async function OccasionPage({ params }: Props) {
  const page = getOccasionPage((await params).occasion);
  if (!page) notFound();
  if (page.slug === 'weddings') {
    const offers = await loadOccasionOffers(['champagne', 'wine', 'non-alcoholic']);
    return <WeddingPage page={page} offers={offers} />;
  }
  const subpages = getOccasionSubpages(page.slug).map(entry => ({ slug: entry.slug, title: entry.title }));
  const nav = <SubpageNav occasionPath={page.path} occasionLabel={page.label} subpages={subpages} />;
  const slots: Partial<Record<typeof page.slug, [React.ReactNode, React.ReactNode]>> = {
    corporate: [<CorporatePlanningBody key="s" page={page} />, <CorporatePlanningBelow key="t" />],
    'house-parties': [<HousePartiesPlanningBody key="s" page={page} />, <HousePartiesPlanningBelow key="t" />],
    gifting: [<GiftingPlanningBody key="s" />, <GiftingPlanningBelow key="t" />],
  };
  const slot = slots[page.slug];
  const isGifting = page.slug === 'gifting';
  const isParty = page.slug === 'house-parties';
  const storefront = isParty ? {
    hero: <PartyStorefrontHero page={page} />,
    shopping: <PartyStorefrontShopping offers={await loadOccasionOffers(['beer', 'gin', 'non-alcoholic'])} />,
    collections: partyCollections,
  } : isGifting ? {
    hero: <GiftStorefrontHero page={page} />,
    shopping: <GiftStorefrontShopping offers={await loadGiftOffers()} />,
    collections: giftCollections,
  } : {
    hero: undefined,
    shopping: <CorporateShopping offers={await loadOccasionOffers(['wine', 'whisky', 'non-alcoholic'])} />,
    collections: corporateCollections,
  };
  return <CommercialGuide page={page}
    hero={storefront?.hero}
    collectionItems={storefront?.collections.map(({ name, href }) => ({ name, url: href }))}
    body={slot?.[0]} below={slot && <OccasionDrinksProvider draftKey={page.slug}><div className="mb-12">{slot[1]}</div><OccasionCtaBand /><OccasionChatPlanner occasion={page.slug} embedded /></OccasionDrinksProvider>}>
    {storefront?.shopping}
    {nav}
    <OccasionBuyingSteps page={page} />
    {!slot && <>
      <OccasionChatPlanner occasion={page.slug} />
      <OccasionCtaBand heading="Ready to send your brief?" note="Your details go to our planning team — a human replies by email or WhatsApp. About 30 minutes aim; no stock reserved and no order placed." />
    </>}
  </CommercialGuide>;
}
