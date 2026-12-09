const { AndroidConfig, createRunOncePlugin, withAndroidManifest } = require('expo/config-plugins');

const walletPackages = ['io.metamask'];

function withWalletQueries(config) {
  return withAndroidManifest(config, nextConfig => {
    const manifest = nextConfig.modResults.manifest;
    const queries = manifest.queries || [];
    const existingPackages = new Set(
      queries.flatMap(query => (query.package || []).map(item => item?.$?.['android:name']).filter(Boolean)),
    );
    const packageEntries = walletPackages
      .filter(packageName => !existingPackages.has(packageName))
      .map(packageName => ({ $: { 'android:name': packageName } }));

    if (packageEntries.length) {
      if (queries.length) queries[0].package = [...(queries[0].package || []), ...packageEntries];
      else queries.push({ package: packageEntries });
    }
    manifest.queries = queries;
    return nextConfig;
  });
}

module.exports = createRunOncePlugin(withWalletQueries, 'educonnect-wallet-queries', '1.0.0');
