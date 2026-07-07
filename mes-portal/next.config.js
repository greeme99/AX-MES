/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Vercel 배포 호환 (standalone 제거)
  // DEMO_MODE: 백엔드 없이 Mock 데이터로 동작
}

module.exports = nextConfig
