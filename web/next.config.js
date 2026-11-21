/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  webpack: (config, { webpack }) => {
    config.externals.push('pino-pretty', 'lokijs', 'encoding');
    
    config.plugins.push(
      new webpack.IgnorePlugin({
        resourceRegExp: /@x402/,
      })
    );
    
    return config;
  },
};

module.exports = nextConfig;
