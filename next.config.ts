import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  serverExternalPackages: ['@napi-rs/canvas', 'fluent-ffmpeg', 'ffmpeg-static'],
}

export default nextConfig
