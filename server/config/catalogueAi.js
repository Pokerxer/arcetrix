const CATALOGUE_AI_MODEL = 'claude-haiku-5-5';

function catalogueGenerationOptions(model = CATALOGUE_AI_MODEL, effort = 'low') {
  if (model === CATALOGUE_AI_MODEL) {
    return { model, output_config: { effort } };
  }
  return { model };
}

module.exports = { CATALOGUE_AI_MODEL, catalogueGenerationOptions };
