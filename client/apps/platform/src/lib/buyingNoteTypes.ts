export const buyingNoteCategoryLabels = {
  "bar-tools-equipment": "Browse bar tools",
  "beauty-grooming": "Browse beauty and grooming gifts",
  "bitters": "Browse bitters",
  "decanters-carafes": "Compare decanters and carafes",
  "gift-sets-hampers": "Browse gift sets and hampers",
  "glassware": "Compare glassware",
  "home-living": "Browse home and living gifts",
  "ready-to-drink-cocktails": "Compare ready-to-drink cocktails",
  "snacks-treats": "Browse snacks and treats",
  "soft-drinks": "Compare soft drinks",
  "tea": "Browse teas",
  "water": "Compare bottled waters",
  beer: "Compare beers",
  brandy: "Compare cognac and brandy",
  champagne: "Browse Champagne",
  gin: "Compare gins",
  "irish-whiskey": "Compare Irish whiskeys",
  "japanese-whisky": "Browse Japanese whiskies",
  "red-wine": "Compare red wines",
  liqueur: "Compare liqueurs",
  "non-alcoholic": "Browse non-alcoholic drinks",
  rum: "Compare rums",
  scotch: "Browse Scotch whiskies",
  "sparkling-wine": "Browse sparkling wines",
  tequila: "Compare tequila styles",
  vodka: "Compare vodkas",
  wine: "Browse wines",
  whisky: "Compare whiskies",
  "white-wine": "Compare white wines",
};

export type BuyingNoteCategory = keyof typeof buyingNoteCategoryLabels;

export type BuyingNoteEntries = readonly (readonly [
  slug: string,
  question: string,
  answer: string,
  ...comparison: [] | [slug: string, label: string],
])[];

export type BuyingNote = {
  question: string;
  answer: string;
  category: string;
  categoryLabel: string;
  comparison?: { slug: string; label: string };
};
