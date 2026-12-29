import type { NextConfig } from 'next';

const config: NextConfig = {
  agentRules: false,
  // Pin the root so Next does not pick up a lockfile from a parent folder.
  turbopack: { root: import.meta.dirname },
};

export default config;
