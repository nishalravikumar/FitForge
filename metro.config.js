// Bundle the 3D exercise files (.bin) and the food-recognition models (.tflite) with the app so they work offline.
const fs = require('fs');
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
for (const ext of ['bin', 'tflite']) {
  if (!config.resolver.assetExts.includes(ext)) config.resolver.assetExts.push(ext);
}

/**
 * The Indian food model is optional: it was trained on a dataset licensed for non-commercial research and education
 * only, so it is not part of the public source. When the file is missing, or FITFORGE_NO_INDIAN_MODEL=1 is set
 * (used for public builds), it resolves to an empty module and Snap meal runs on the world food model alone.
 */
const INDIAN_MODEL = 'indian_food.tflite';
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName.endsWith(INDIAN_MODEL)) {
    const file = path.resolve(path.dirname(context.originModulePath), moduleName);
    if (process.env.FITFORGE_NO_INDIAN_MODEL === '1' || !fs.existsSync(file)) return { type: 'empty' };
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
