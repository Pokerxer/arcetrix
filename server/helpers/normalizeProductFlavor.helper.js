const aliases = new Map([
  ['figs', 'fig'],
  ['cloves', 'clove'],
  ['pepper', 'peppery'],
  ['sugar', 'sweet'],
]);

function canonicalProductFlavor(value) {
  return aliases.get(value) ?? value;
}

module.exports = { canonicalProductFlavor };
