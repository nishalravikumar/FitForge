// Raises the on-device database limit used by AsyncStorage on Android (default 6 MB) so years of
// workout and food logs fit comfortably. Applied when you run `npx expo prebuild`.
const { withGradleProperties } = require('expo/config-plugins');

module.exports = function withLocalStorageSize(config, sizeMb = 200) {
  return withGradleProperties(config, (cfg) => {
    const key = 'AsyncStorage_db_size_in_MB';
    cfg.modResults = cfg.modResults.filter((p) => !(p.type === 'property' && p.key === key));
    cfg.modResults.push({ type: 'property', key, value: String(sizeMb) });
    return cfg;
  });
};
