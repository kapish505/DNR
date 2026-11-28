/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The flags on/off e2e builds each flag mode into its own folder (see playwright.config.ts)
  distDir: process.env.NEXT_DIST_DIR || '.next',
  experimental: {
    // Loaded by Node at runtime, not bundled: Kavach requires bls-eth-wasm (WebAssembly),
    // which only resolves from Kavach's own install location
    // Specs 10 and 13: C2PA is a native Node addon (dist/index.node) and the Gradio client is Node-only
    serverComponentsExternalPackages: ['@lighthouse-web3/kavach', 'bls-eth-wasm', '@contentauth/c2pa-node', '@gradio/client'],
    // Ship the native C2PA binary and DNR's public root certificate with the routes that use them
    outputFileTracingIncludes: {
      '/api/voice/[passId]': ['../node_modules/**/@contentauth/c2pa-node/dist/**', './public/provenance/**'],
      '/api/provenance/verify': ['../node_modules/**/@contentauth/c2pa-node/dist/**', './public/provenance/**'],
    },
  },
  webpack: (config, { webpack }) => {
    config.externals.push('pino-pretty', 'lokijs', 'encoding');

    // Optional peers of @privy-io/react-auth v3 for features DNR does not use (Solana memo,
    // Farcaster mini apps, Abstract wallets, ERC-4337 smart wallets): resolve them to empty
    // modules instead of installing them
    config.resolve.alias = {
      ...config.resolve.alias,
      '@farcaster/mini-app-solana': false,
      '@solana-program/memo': false,
      '@abstract-foundation/agw-client': false,
      permissionless: false,
    };
    
    config.plugins.push(
      new webpack.IgnorePlugin({
        resourceRegExp: /@x402/,
      })
    );
    
    return config;
  },
};

module.exports = nextConfig;
