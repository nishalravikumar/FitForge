// app.json holds the app's settings. This only adds the web address prefix for the GitHub Pages demo
// (EXPO_BASE_URL=/<repository name>, set by .github/workflows/web-demo.yml); local builds and the phone app are unchanged.
module.exports = ({ config }) => {
  const baseUrl = process.env.EXPO_BASE_URL;
  return baseUrl ? { ...config, experiments: { ...config.experiments, baseUrl } } : config;
};
