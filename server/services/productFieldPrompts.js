const individualProductFields = {
  shortDescription: {
    maxLength: 280,
    research: true,
    guidance: 'Write one or two product-card sentences. Lead with the exact expression and a documented detail that distinguishes it. Skip generic claims.',
  },
  flavorProfile: {
    maxItems: 8,
    research: true,
    guidance: 'Choose only the supported flavor descriptors that fit this exact expression. Prefer fewer accurate values to generic labels.',
  },
  foodPairings: {
    maxItems: 6,
    guidance: 'Suggest specific dishes or ingredients that complement the known style and flavor cues, including Nigerian options when they fit. Use one pairing per item.',
  },
  nose: {
    maxItems: 5,
    research: true,
    sourceNote: 'nose',
    guidance: 'Extract distinct aroma descriptors from the producer’s nose notes. Keep the named aromas specific and do not use palate or finish notes as aromas.',
  },
  palate: {
    maxItems: 5,
    research: true,
    sourceNote: 'palate',
    guidance: 'Extract distinct taste and texture descriptors from the producer’s palate notes. Keep the original flavor specificity.',
  },
  finish: {
    maxItems: 5,
    research: true,
    sourceNote: 'finish',
    guidance: 'Extract aftertaste and duration from the producer’s finish notes. Include duration only when documented.',
  },
  color: {
    maxLength: 120,
    research: true,
    sourceNote: 'colour',
    guidance: 'Describe the liquid’s appearance only where the product source documents it. Do not infer appearance from age, style, or packaging.',
  },
  temperature: {
    maxLength: 100,
    guidance: 'Give a practical serving temperature or a short Celsius range appropriate to the style. Use a producer recommendation when supplied.',
  },
  glassware: {
    maxLength: 100,
    guidance: 'Name a specific glass suited to the documented drink style and typical serving method.',
  },
  garnish: {
    maxItems: 4,
    guidance: 'Suggest garnishes for a compatible serve. If the drink is normally served without garnish, return an empty list.',
  },
  mixers: {
    maxItems: 4,
    guidance: 'Suggest compatible mixers that suit the flavor profile. If mixing is unsuitable for this expression, return an empty list.',
  },
  tags: {
    maxItems: 10,
    guidance: 'Give short catalogue tags specific to this product’s brand, type, style or known uses. Use lowercase. Skip generic quality, price and shipping language.',
  },
};

module.exports = { individualProductFields };
