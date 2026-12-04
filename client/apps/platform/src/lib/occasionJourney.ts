import type { OccasionId } from './occasionBrief';

type Journey = { brief: string; heading: string; intro: string; date: string; notes: string };
const general: Journey = {
  brief: 'occasion', heading: 'From your idea to a drinks order',
  intro: 'Share your list or tell us what you need. Our team will help you choose available drinks for your occasion and budget.',
  date: 'Event date', notes: 'Tell us the occasion, guest preferences, quantities, budget and what you need help choosing…',
};
const journeys: Partial<Record<OccasionId, Journey>> = {
  weddings: { brief: 'wedding', heading: 'Build your wedding drinks plan',
    intro: 'Share your toast, reception or traditional engagement plans. Include your guest count, venue and budget so our team can review the quantities.',
    date: 'Wedding date', notes: 'Tell us about the toast, reception length, adult guest preferences, non-alcoholic choices and what the venue provides…' },
  corporate: { brief: 'corporate', heading: 'Put your company drinks order in motion',
    intro: 'Tell us whether you are buying for an event or sending gifts. Include your budget, deadline and any invoice or approval requirements.',
    date: 'Event or delivery date', notes: 'Share the event or gifting purpose, guest or recipient count, approved budget, deadline, invoice needs and packaging requests…' },
  'house-parties': { brief: 'party', heading: 'Get the drinks ready for your party',
    intro: 'Share your party date, guest count and favourite drinks. Our team can review your bottle list, mixers and alcohol-free choices against your budget.',
    date: 'Party date', notes: 'Tell us about the birthday, dinner or cocktail party, guest preferences, recipes, mixers, quantities and your plan for ice and serving…' },
  gifting: { brief: 'gift', heading: 'Make your drinks gift personal',
    intro: 'Tell us who the gift is for, what they enjoy and your budget. Include how many recipients, your requested delivery date and any packaging or message needs.',
    date: 'Requested delivery date', notes: 'Tell us the number of recipients, drink preferences, budget per gift, delivery area and any hamper, packaging or message requirements. Keep private recipient details for the team’s follow-up…' },
};
export function occasionJourney(occasion: OccasionId | ''): Journey {
  return journeys[occasion as OccasionId] ?? general;
}
export function occasionReturnPath(occasion: OccasionId | ''): string {
  return occasion === 'bulk' ? '/bulk-drinks' : occasion ? `/occasions/${occasion}` : '/occasions';
}
