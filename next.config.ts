import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ['exceljs', 'jspdf', 'jspdf-autotable'],
};

export default nextConfig;
