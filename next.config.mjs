/** @type {import('next').NextConfig} */
const nextConfig = {
  // Prisma (and later Playwright) must stay external to the server bundle.
  serverExternalPackages: ["@prisma/client", "prisma", "xlsx", "playwright-core"],
  // The server build sets this: type-checking is the most memory-hungry part of
  // `next build` and runs a 1 GB droplet out of heap. The deploy workflow
  // type-checks (and tests) on GitHub's runner first and won't deploy if that
  // fails. A local `npm run build` still type-checks as usual.
  typescript: { ignoreBuildErrors: process.env.SKIP_TYPECHECK === "1" },
};

export default nextConfig;
