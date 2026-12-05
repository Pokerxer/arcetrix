import CoreHero from "./core/CoreHero";
import JumpNav from "./core/JumpNav";
import { CoreFeatureDirectory } from "./core/FeatureSections";
import { CoreCapabilities, CoreOnboarding, CorePlans } from "./core/CorePlans";
import { CoreCompare, CoreFaq } from "./core/CoreFaq";
import ContactDialog from "./core/ContactDialog";
import { SiteFooter, SiteHeader } from "./site-chrome";
import styles from "./core/core-marketing.module.css";

const jumpItems = [
  { href: "#modules", label: "Features" },
  { href: "#pricing", label: "Plans & pricing" },
  { href: "#questions", label: "Common questions" },
];

export default function CorePage() {
  return (
    <div className={`shell core-page ${styles.page}`} id="top">
      <SiteHeader />
      <main id="main">
        <CoreHero />
        <JumpNav items={jumpItems} ariaLabel="On this page" />
        <CoreFeatureDirectory />
        <CoreCapabilities />
        <CorePlans />
        <CoreOnboarding />
        <CoreFaq />
        <CoreCompare />
      </main>
      <SiteFooter />
      <ContactDialog />
    </div>
  );
}
