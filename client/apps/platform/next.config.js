const { HTML_LIMITED_BOT_UA_RE_STRING } = require('next/dist/shared/lib/router/utils/is-bot');

// Some answer engines parse the initial HTML head without executing JavaScript.
// Extending Next's defaults preserves existing search and social previews.
const aiRetrievalAgents = 'OAI-SearchBot|ChatGPT-User|Claude-SearchBot|Claude-User|PerplexityBot|Perplexity-User|DuckAssistBot';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';

/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.VENUE_NEXT_DIST_DIR || '.next',
  transpilePackages: ['commerce-core'],
  reactStrictMode: true,
  htmlLimitedBots: new RegExp(`(?:${HTML_LIMITED_BOT_UA_RE_STRING})|(?:${aiRetrievalAgents})`),
  sassOptions: {
    silenceDeprecations: ['import'],
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  async redirects() {
    return [
      { source: '/categories/sparkling-wine/prosecco', destination: '/shop?category=sparkling-wine&subcategory=prosecco', permanent: true },
      { source: '/categories/liqueurs', destination: '/shop?category=liqueurs', permanent: true },
      // Retired category URLs Search Console still reports as 404
      // (docs/seo/gsc-404-trace-2026-12-01.md). `-1` slugs were duplicate-suffixed
      // subcategories since merged into the base slug.
      { source: '/categories/whiskey', destination: '/shop?category=whisky', permanent: true },
      { source: '/categories/wine', destination: '/shop?category=wine', permanent: true },
      { source: '/categories/red-wine/sangiovese-1', destination: '/shop?category=red-wine&subcategory=sangiovese', permanent: true },
      { source: '/categories/sparkling-wine/asti-moscato-dasti', destination: '/shop?category=sparkling-wine&subcategory=moscato-dasti', permanent: true },
      ...['cava', 'cremant', 'prosecco', 'franciacorta'].map((sub) => ({
        source: `/categories/sparkling-wine/${sub}-1`,
        destination: `/shop?category=sparkling-wine&subcategory=${sub}`,
        permanent: true,
      })),
    ];
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${API_URL}/api/:path*`,
      },
    ];
  },
  async headers() {
    return [
      {
        // The file has no extension, so Next serves it as octet-stream and iOS
        // ignores it without saying anything. Apple requires application/json.
        source: '/.well-known/apple-app-site-association',
        headers: [{ key: 'Content-Type', value: 'application/json' }],
      },
    ];
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    dangerouslyAllowSVG: true,
    contentDispositionType: 'attachment',
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
    deviceSizes: [384, 480, 640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'via.placeholder.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'i.imgur.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'picsum.photos',
        pathname: '/**',
      },
      {
        protocol: 'http',
        hostname: 'localhost',
        port: '5001',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'your-production-domain.com',
        pathname: '/**',
      },
    ],
  },
};

module.exports = nextConfig;
