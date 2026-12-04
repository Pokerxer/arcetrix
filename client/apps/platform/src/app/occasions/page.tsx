import { guideMetadata } from '@/components/CommerceGuides/GuideMetadata';
import { occasionPages } from '@/lib/commercialPages';
import GuideStructuredData from '@/components/CommerceGuides/GuideStructuredData';
import OccasionsHero from '@/components/Occasions/OccasionsHero';
import PlannerExplainer from '@/components/Occasions/wizard/PlannerExplainer';
import OccasionWizard from '@/components/Occasions/wizard/OccasionWizard';
import OccasionsExplorer from '@/components/Occasions/OccasionsExplorer';
import OccasionBuyingSteps from '@/components/Occasions/planning/OccasionBuyingSteps';
import OccasionsHelp from '@/components/Occasions/OccasionsHelp';

const title = 'Drinks for Weddings, Parties & Gifts in Nigeria';
const description = 'Shop drinks for weddings, parties, gifts and corporate events in Nigeria. Browse bottles or send a brief for help with quantities, budget and delivery.';
export const metadata = guideMetadata('/occasions', title, description);

export default function OccasionsPage() {
  const collectionItems = occasionPages.map(page => ({ name: page.label, url: page.path }));
  return <article className="bg-[#fcfaf8] text-gray-900">
    <GuideStructuredData path="/occasions" name={title} description={description} collectionItems={collectionItems} />
    <OccasionsHero />
    <PlannerExplainer />
    <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8">
      <OccasionWizard />
    </div>
    <OccasionsExplorer />
    <OccasionBuyingSteps />
    <OccasionsHelp />
  </article>;
}
