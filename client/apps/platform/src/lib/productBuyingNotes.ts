import { catalogueRemainderBuyingNotes } from "./catalogueRemainderBuyingNotes";
import { buyingNoteCategoryLabels, type BuyingNote, type BuyingNoteCategory } from "./buyingNoteTypes";
import { catalogueExpansionDrinks } from "./catalogueExpansionDrinks";
import { catalogueExpansionSpirits } from "./catalogueExpansionSpirits";
import { catalogueExpansionWines } from "./catalogueExpansionWines";
import { catalogueOtherBuyingNotes } from "./catalogueOtherBuyingNotes";
import { catalogueScotchBuyingNotes } from "./catalogueScotchBuyingNotes";
import { catalogueWineBuyingNotes } from "./catalogueWineBuyingNotes";
import { spiritsBuyingNotes } from "./productBuyingNotesSpirits";
import { winesBuyingNotes } from "./productBuyingNotesWines";

export const catalogueBuyingNotes = [
  spiritsBuyingNotes,
  winesBuyingNotes,
  catalogueScotchBuyingNotes,
  catalogueWineBuyingNotes,
  catalogueOtherBuyingNotes,
  catalogueExpansionWines,
  catalogueExpansionSpirits,
  catalogueExpansionDrinks,
  catalogueRemainderBuyingNotes,
];

// Scope the copy to charted or publicly checked products. Keep prices,
// stock, package sizes and delivery promises in the current seller offer.
const notes: Record<string, BuyingNote> = {
  'asconi-agor-sweet-red-wine': {
    question: 'How do I find the right Asconi Agor bottle?',
    answer: 'Look for Asconi Agor Sweet Red on the label. Compare it with other Asconi sweet wines by colour and style, then check the bottle size in the selected seller offer.',
    category: 'red-wine', categoryLabel: 'Compare red wines',
  },
  'old-smuggler-blended-scotch-whisky': {
    question: 'How should I compare Old Smuggler prices?',
    answer: 'Compare the same Old Smuggler Blended Scotch Whisky bottle size across offers. For a pack, check the minimum quantity and compare the total cost after delivery.',
    category: 'scotch', categoryLabel: 'Compare Scotch whiskies',
  },
  'swartland-serengeti-sweet-white': {
    question: 'Which Serengeti wine does this listing show?',
    answer: 'This listing is for Swartland Serengeti Sweet White. Check for the Sweet White wording when comparing it with other wines in the Serengeti range.',
    category: 'white-wine', categoryLabel: 'Compare white wines',
  },
  'bold-98-irish-whiskey': {
    question: 'What should I check when ordering Bold 98?',
    answer: 'Match the Bold 98 Irish Whiskey name on the bottle to the listing, then compare the selected bottle size and unit price. Check the minimum quantity if you are buying for an event.',
    category: 'irish-whiskey', categoryLabel: 'Compare Irish whiskeys',
  },
  'martell-chanteloup-xxo': {
    question: 'What should I check when buying Martell Chanteloup XXO as a gift?',
    answer: 'Match the Chanteloup XXO name on the bottle and check what the selected offer includes. Confirm any presentation case with the seller if the packaging matters for the gift.',
    category: 'brandy', categoryLabel: 'Compare cognac and brandy',
  },
  'aman-tequila-reposado': {
    question: 'How do I identify the Aman Reposado expression?',
    answer: 'Look for Reposado on the Aman label. When comparing it with Aman Blanco or Añejo, match the bottle size first, then compare the style and alcohol content shown on each listing.',
    category: 'tequila', categoryLabel: 'Compare tequila styles',
  },
  'the-macallan-15-years-old-double-cask-collection': {
    question: 'How do I compare Macallan 15 Double Cask with other Macallan releases?',
    answer: 'Check both the 15-year age statement and the Double Cask wording. If you compare it with a 12- or 18-year release, keep the range and bottle size consistent.',
    category: 'scotch', categoryLabel: 'Browse Scotch whisky',
  },
  'glenfiddich-18-years-old': {
    question: 'What should I match when comparing Glenfiddich 18 offers?',
    answer: 'Check the 18-year age statement, bottle volume and presentation shown in the offer. If you need the carton or tube for gifting, confirm whether it is included.',
    category: 'scotch', categoryLabel: 'Browse Scotch whisky',
  },
  'four-cousins-sweet-red': {
    question: 'How do I choose between Four Cousins Sweet Red and other reds?',
    answer: 'Look for Sweet Red on the Four Cousins label. If you are choosing for a group, compare that sweetness with a drier red and check that the bottle sizes are the same.',
    category: 'red-wine', categoryLabel: 'Compare sweet and dry reds',
  },
  'four-cousins-sweet-white': {
    question: 'Which Four Cousins bottle should I select for a sweet white?',
    answer: 'Choose the bottle sold as Four Cousins Sweet White. If the order is for a gathering, check the seller’s available quantity before you finalise your drinks list.',
    category: 'white-wine', categoryLabel: 'Browse white wines',
  },
  'santa-rita-120-reserva-especial-chardonnay': {
    question: 'What should I match when shopping for Santa Rita 120 Chardonnay?',
    answer: 'Look for both 120 Reserva Especial and Chardonnay on the label. Check the vintage shown in the seller offer if you are looking for a specific release.',
    category: 'white-wine', categoryLabel: 'Compare Chardonnay and other white wines',
  },
  'veuve-clicquot-brut-yellow-label-champagne': {
    question: 'How do I compare Veuve Clicquot Brut offers?',
    answer: 'Match the Brut expression and bottle volume. If the order is for a celebration, confirm the bottle count and check whether a gift pack is included.',
    category: 'champagne', categoryLabel: 'Browse Champagne',
  },
  'johnnie-walker-red-label': {
    question: 'What should I check before ordering Johnnie Walker Red Label in bulk?',
    answer: 'Choose the Red Label bottle size first. Compare the unit price at your quantity and check whether the seller applies pack pricing or a quantity minimum.',
    category: 'scotch', categoryLabel: 'Compare blended Scotch whiskies',
  },
  // Public catalogue expansion.
  '13-secrets-tempranillo-rioja': {
    question: "Which 13 Secrets bottle is the Tempranillo Rioja?",
    answer: "Match Tempranillo and Rioja on the label. If you are pairing it with dinner, compare the tasting notes with other reds in the same price range.",
    category: 'red-wine', categoryLabel: 'Compare red wines',
  },
  '19-crimes-the-banished': {
    question: "How can I identify 19 Crimes The Banished?",
    answer: "Look for The Banished on the label. Confirm the vintage with the seller if you want the 2021 bottling shown in the catalogue.",
    category: 'red-wine', categoryLabel: 'Compare red wines',
  },
  '19-crimes-the-uprising-red': {
    question: "Which 19 Crimes Uprising listing is the red?",
    answer: "Match The Uprising and Red on the listing. Check the wine style if you are comparing this bottle with the Uprising Chardonnay.",
    category: 'red-wine', categoryLabel: 'Compare red wines',
  },
  '1979-raices-argentinas-sweet-red-blend': {
    question: "Which 1979 Raíces Argentinas listing is the sweet red?",
    answer: "Choose the bottle labelled Sweet Red Blend. If your guests prefer different sweetness levels, compare a drier red to serve alongside it.",
    category: 'red-wine', categoryLabel: 'Compare red wines',
  },
  '818-eight-reserve-anejo-tequila': {
    question: "How does the 818 Eight Reserve listing differ from 818 Añejo?",
    answer: "Eight Reserve is the expression to look for here. If you are purchasing for display or as a gift, confirm the presentation shown in the offer.",
    category: 'tequila', categoryLabel: 'Compare tequila styles',
  },
  '818-tequila-a-ejo': {
    question: "How do I identify the standard 818 Añejo?",
    answer: "Look for 818 Añejo when you want the standard expression. When comparing it with Eight Reserve, compare the stated volume before judging the price difference.",
    category: 'tequila', categoryLabel: 'Compare tequila styles',
  },
  '818-tequila-blanco': {
    question: "Which 818 bottle should I choose for a recipe that calls for Blanco?",
    answer: "Look for 818 Blanco on the label. Check the listed bottle volume to work out how many cocktails you can make.",
    category: 'tequila', categoryLabel: 'Compare tequila styles',
  },
  '818-tequila-reposado': {
    question: "What should I compare between 818 Reposado and Blanco?",
    answer: "Match the volume first, then compare the tasting notes with the cocktail you plan to make. If ordering both, check how many bottles the seller can supply.",
    category: 'tequila', categoryLabel: 'Compare tequila styles',
  },
  'aberfeldy-21-years-old-highland-single-malt-scotch-whisky': {
    question: "What identifies the 21-year Aberfeldy listing?",
    answer: "Check the 21-year age statement and Highland single malt wording. For a collection, confirm the bottle format and presentation shown in the seller photos.",
    category: 'scotch', categoryLabel: 'Browse Scotch whiskies',
  },
  'aberfeldy-23-years-double-cask': {
    question: "What should I check on Aberfeldy 23 Double Cask?",
    answer: "Match the 23-year age statement and Double Cask wording. Compare it with another Aberfeldy edition using the exact cask description.",
    category: 'scotch', categoryLabel: 'Browse Scotch whiskies',
  },
  'absolut-mandrin-flavoured-vodka': {
    question: "Which Absolut bottle should I select for an orange-flavoured cocktail?",
    answer: "Look for Mandrin on the label. Account for the orange flavour as you choose how much juice or soda to use.",
    category: 'vodka', categoryLabel: 'Compare vodkas',
  },
  'absolut-original-vodka': {
    question: "Which Absolut listing is the original vodka?",
    answer: "Choose Absolut Original when you want the original expression. If ordering for a bar, compare seller prices at the volume you intend to stock.",
    category: 'vodka', categoryLabel: 'Compare vodkas',
  },
  'absolut-raspberry': {
    question: "How should I choose mixers for Absolut Raspberry?",
    answer: "Start with the raspberry-flavoured listing. Compare mixers by sweetness and acidity, then check the bottle size against the number of drinks you intend to serve.",
    category: 'vodka', categoryLabel: 'Compare vodkas',
  },
  'absolut-vanilia-flavoured-vodka': {
    question: "What should I check before ordering Absolut Vanilia?",
    answer: "Match the Vanilia label if a recipe calls for the vanilla expression. Use the volume in the selected offer to calculate how many serves it covers.",
    category: 'vodka', categoryLabel: 'Compare vodkas',
  },
  'akashi-blended-whisky-sherry-cask-finish': {
    question: "How do I identify Akashi Sherry Cask Finish?",
    answer: "Look for Sherry Cask Finish alongside the Akashi name. Compare the exact finish when choosing between this edition and another Akashi blend.",
    category: 'japanese-whisky', categoryLabel: 'Browse Japanese whiskies',
  },
  'aman-tequila-blanco': {
    question: "What should I check before choosing Aman Blanco for a party?",
    answer: "Match the Blanco name on the bottle. Calculate the measures per bottle from the seller’s listed volume before choosing the quantity.",
    category: 'tequila', categoryLabel: 'Compare tequila styles',
  },
  'aman-tequila-rosa-blanco': {
    question: "How do I tell Aman Rosa Blanco from Aman Blanco?",
    answer: "Look for Rosa Blanco on the label. If colour matters to a cocktail or gift, check the product photos in the selected offer before ordering.",
    category: 'tequila', categoryLabel: 'Compare tequila styles',
  },
  'amaro-montenegro-italian-herbal-liqueur': {
    question: "What should I check when buying Amaro Montenegro for a recipe?",
    answer: "Match the Montenegro name when a recipe calls for that amaro. Compare strength and flavour notes if you are considering another herbal liqueur.",
    category: 'liqueur', categoryLabel: 'Compare liqueurs',
  },
  'andre-brut-california-sparkling-wine': {
    question: "Which André California sparkling wine is the Brut?",
    answer: "Check that the bottle says Brut. For a toast, confirm the number of bottles the seller can supply and allow time for chilling.",
    category: 'sparkling-wine', categoryLabel: 'Browse sparkling wines',
  },
  'angostura-1824-premium-aged-rum-12-years': {
    question: "How do I identify the Angostura 1824 rum?",
    answer: "Use 1824 and the stated age on the label to identify the expression. Check that the listing is for the aged rum if the recipe specifies it.",
    category: 'rum', categoryLabel: 'Compare rums',
  },
  'antinori-tignanello-toscana-igt-red-wine': {
    question: "How should I compare Tignanello vintages?",
    answer: "Match Antinori Tignanello and Toscana IGT, then confirm the year shown on the bottle. Compare the same vintage and volume when evaluating seller prices.",
    category: 'red-wine', categoryLabel: 'Compare red wines',
  },
  'apothic-red-winemaker-s-blend': {
    question: "Which Apothic is sold as the Red Winemaker’s Blend?",
    answer: "Look for Red Winemaker’s Blend on the listing. Compare its blend and tasting notes with a single-variety red before choosing a bottle.",
    category: 'red-wine', categoryLabel: 'Compare red wines',
  },
  'appleton-estate-8-year-old-reserve-jamaica-rum': {
    question: "Which Appleton Estate rum is the 8 Year Old Reserve?",
    answer: "Match Reserve and the 8-year age statement. Check the bottle size before comparing the price with another release from Appleton Estate.",
    category: 'rum', categoryLabel: 'Compare rums',
  },
  'ardbeg-25-years': {
    question: "What should I verify when ordering Ardbeg 25?",
    answer: "Confirm the 25-year age statement and ask the seller which presentation is included. Use the exact edition when comparing collector offers.",
    category: 'scotch', categoryLabel: 'Browse Scotch whiskies',
  },
  'ardbeg-heavy-vapours': {
    question: "How do I compare Ardbeg Heavy Vapours offers?",
    answer: "Check the Heavy Vapours name, volume and stated strength. If the seller photos show different packaging, confirm the edition before comparing prices.",
    category: 'scotch', categoryLabel: 'Browse Scotch whiskies',
  },
  'ardbeg-wee-beastie-5-years': {
    question: "Which Ardbeg bottle is Wee Beastie?",
    answer: "Look for Wee Beastie and the 5-year age statement. Use the tasting notes and stated strength to compare it with other smoky whiskies.",
    category: 'scotch', categoryLabel: 'Browse Scotch whiskies',
  },
  'armand-de-brignac-ace-of-spades-brut-gold-champagne': {
    question: "Which Armand de Brignac listing is the Brut Gold?",
    answer: "Verify Brut Gold in the selected offer. For a gift, check whether the presentation shown is included and confirm the bottle format.",
    category: 'champagne', categoryLabel: 'Browse Champagne',
  },
  'armand-de-brignac-ace-of-spades-brut-ros-champagne': {
    question: "How do I verify an Armand de Brignac Brut Rosé offer?",
    answer: "Match Brut Rosé on the label and confirm the bottle volume. If ordering for several tables, check the quantity the seller can provide in that format.",
    category: 'champagne', categoryLabel: 'Browse Champagne',
  },
  'jameson-black-barrel-reserve-series-irish-whiskey': {
    question: "What distinguishes the Jameson Black Barrel listing from Original?",
    answer: "Check that the name includes Black Barrel. To compare it with Jameson Original, hold the volume constant and read the individual tasting notes.",
    category: 'irish-whiskey', categoryLabel: 'Compare Irish whiskeys',
  },
  'johnnie-walker-black-label-12-years-old-blended-scotch-whisky': {
    question: "What should I check when buying Johnnie Walker Black Label 12?",
    answer: "Match Black Label and the 12-year statement. If considering Double Black, confirm which expression you are comparing before comparing equivalent bottle sizes.",
    category: 'scotch', categoryLabel: 'Browse Scotch whiskies',
  },
  'johnnie-walker-green-label-15-years-old-blended-malt-scotch-whisky': {
    question: "Is Green Label 15 listed as a blended malt?",
    answer: "The Green Label listing identifies a 15-year-old blended malt Scotch. Use the age and expression to distinguish it from other Johnnie Walker bottles.",
    category: 'scotch', categoryLabel: 'Browse Scotch whiskies',
  },
  'jose-cuervo-especial-reposado-tequila': {
    question: "Which Jose Cuervo Especial listing is the Reposado?",
    answer: "Match the Reposado wording on the label. If you are considering Especial Silver for the same cocktail, compare the recipe and the stated strength.",
    category: 'tequila', categoryLabel: 'Compare tequila styles',
  },
  'kavalan-concertmaster-port-cask-finish': {
    question: "How do I find the Kavalan Concertmaster Port Cask Finish?",
    answer: "Look for Port Cask Finish on the Concertmaster label. Check that wording if you are comparing it with the Sherry Cask Finish release.",
    category: 'whisky', categoryLabel: 'Compare whiskies',
  },
  'kopke-20-years-old-port-wine': {
    question: "Which Kopke listing is the 20 Years Old Tawny?",
    answer: "Match the Tawny style and 20-year indication. When comparing it with another age designation, compare the same volume and confirm the presentation.",
    category: 'wine', categoryLabel: 'Browse wines',
  },
  'kwv-classic-collection-moscato-white-wine': {
    question: "What should I check when selecting KWV Classic Collection Moscato?",
    answer: "Look for Moscato on the Classic Collection label. Check the listed sweetness and serving notes if you are choosing a white wine for dessert.",
    category: 'white-wine', categoryLabel: 'Compare white wines',
  },
  'lagavulin-16-year-old-43': {
    question: "What should I verify when comparing Lagavulin 16 offers?",
    answer: "Match the 16-year age statement and compare the stated strength and volume. Check whether an offer is for the standard 16-year bottle or a separate edition.",
    category: 'scotch', categoryLabel: 'Browse Scotch whiskies',
  },
  'laurent-perrier-cuvee-rose': {
    question: "How do I identify Laurent-Perrier Cuvée Rosé?",
    answer: "Check for Cuvée Rosé on the label. If you are serving it with a white Champagne, decide how many bottles of each style you need.",
    category: 'champagne', categoryLabel: 'Browse Champagne',
  },
  'louis-roederer-collection-brut-champagne': {
    question: "What should I match when buying Louis Roederer Collection Brut?",
    answer: "Match Collection Brut and check the edition or collection number if the seller shows one. Use that detail to compare bottles for a cellar or event.",
    category: 'champagne', categoryLabel: 'Browse Champagne',
  },
  'kwv-classic-collection-sauvignon-blanc-white-wine': {
    question: "Which KWV Classic Collection listing is the Sauvignon Blanc?",
    answer: "Match Sauvignon Blanc on the label. If selecting a white wine for a meal, compare the listing’s tasting notes with the Moscato before deciding.",
    category: 'white-wine', categoryLabel: 'Compare white wines',
  },
  'louis-roederer-cristal-brut-champagne': {
    question: "What should I verify before ordering Louis Roederer Cristal Brut?",
    answer: "Confirm Cristal Brut and check the vintage shown for the bottle. If buying it as a gift, ask which presentation the selected seller includes.",
    category: 'champagne', categoryLabel: 'Browse Champagne',
  },
};

for (const batch of catalogueBuyingNotes) {
  for (const [category, entries] of Object.entries(batch)) {
    const categoryLabel = buyingNoteCategoryLabels[category as BuyingNoteCategory];
    for (const [slug, question, answer, comparisonSlug, comparisonLabel] of entries) {
      const note: BuyingNote = { question, answer, category, categoryLabel };
      if (comparisonSlug && comparisonLabel) {
        note.comparison = { slug: comparisonSlug, label: comparisonLabel };
      }
      notes[slug] = note;
    }
  }
}

const previousCatalogueSlugs = new Map([
  ['the-macallan-whisky-15-years-double-cask', 'the-macallan-15-years-old-double-cask-collection'],
  ['veuve-clicquot-brut-champagne', 'veuve-clicquot-brut-yellow-label-champagne'],
]);

export function getProductBuyingNote(slug?: string): BuyingNote | undefined {
  if (!slug) return undefined;
  const catalogueSlug = previousCatalogueSlugs.get(slug) ?? slug;
  return Object.hasOwn(notes, catalogueSlug) ? notes[catalogueSlug] : undefined;
}
