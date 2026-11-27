// 전사 Design System preset을 소비하는 Tailwind 설정 (PoC WP1 — 09 문서). 토큰 정의는 @ax/design-system이 SSOT.
import type { Config } from 'tailwindcss'
import { axPreset } from '@ax/design-system'

const config: Config = {
  presets: [axPreset as unknown as Config],
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      // 토큰(색상·폰트)은 axPreset이 제공한다. 앱 재정의 금지 (design-system README).
    },
  },
  plugins: [],
}

export default config
