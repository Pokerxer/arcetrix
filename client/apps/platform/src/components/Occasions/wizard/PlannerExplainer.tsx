import { PiCalendarBold, PiCalculatorBold, PiListChecksBold, PiPaperPlaneTiltBold } from 'react-icons/pi';

const steps = [
  { Icon: PiCalendarBold, title: 'Tell us about your event', text: 'Occasion, city, date and how many guests — two minutes of basics.' },
  { Icon: PiCalculatorBold, title: 'We suggest the quantities', text: 'Each drink category is sized from your guest count, hours and pace. Adjust anything.' },
  { Icon: PiListChecksBold, title: 'Review your list', text: 'See the full plan as bottle counts before anything is sent.' },
  { Icon: PiPaperPlaneTiltBold, title: 'Send it to the team', text: 'A human planner confirms available bottles, prices and delivery. No stock is reserved by the plan.' },
];

/** Static, server-rendered explainer above the wizard (drinks.ng's "how our event calculator works" pattern). */
export default function PlannerExplainer() {
  return <section aria-labelledby="planner-explainer" className="mx-auto max-w-7xl px-5 pt-12 sm:px-8">
    <div className="rounded-2xl border border-[#dfcfb8] bg-[#fff8ec] p-6 md:p-8">
      <p className="text-xs font-bold uppercase tracking-widest text-[#7c1d1d]">How the planner works</p>
      <h2 id="planner-explainer" className="mt-3 font-serif text-2xl text-[#351014] md:text-3xl">From event details to a reviewed plan.</h2>
      <ol className="mt-6 grid gap-6 text-sm leading-6 text-gray-700 md:grid-cols-4">
        {steps.map(({ Icon, title, text }, index) => <li key={title}>
          <span className="flex h-[44px] w-[44px] items-center justify-center rounded-full bg-white text-[#7c1d1d] shadow-sm"><Icon className="h-5 w-5" aria-hidden="true" /></span>
          <h3 className="mt-3 font-bold text-gray-950">{index + 1}. {title}</h3>
          <p className="mt-1.5 text-gray-600">{text}</p>
        </li>)}
      </ol>
    </div>
  </section>;
}
