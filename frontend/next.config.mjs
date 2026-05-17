/** @type {import('next').NextConfig} */
const nextConfig = {
  // Enables Next.js standalone output for the production Docker image
  output: "standalone",
  // Proxy /api/* requests to the backend during development
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001"}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
