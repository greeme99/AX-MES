// Tailwind 설정.
// 전사 Design System preset(@ax/design-system)은 이 저장소에 포함되지 않으므로,
// 단독 배포(Vercel 데모)에서도 색 토큰이 살아있도록 앱 로컬 폴백 팔레트를 정의한다.
// - preset이 존재하면 preset 값이 우선 (SSOT 유지)
// - preset이 없으면 아래 fallback 토큰 적용 (globals.css :root와 동일 값)
import type { Config } from 'tailwindcss'

let axPreset: Partial<Config> | null = null
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  axPreset = require('@ax/design-system').axPreset ?? null
} catch {
  axPreset = null
}

const hasPreset = !!axPreset && Object.keys(axPreset).length > 0

const config: Config = {
  // presets에 빈 배열/빈 객체를 넘기면 Tailwind 기본 테마가 통째로 비활성화된다.
  // preset이 실제로 있을 때만 지정한다.
  ...(hasPreset ? { presets: [axPreset as Config] } : {}),
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        navy: { 600: '#263570', 700: '#1E2D5A', 800: '#18244A', 900: '#111A3A' },
        status: { normal: '#22C55E', warning: '#F59E0B', danger: '#EF4444' },
      },
    },
  },
  plugins: [],
}

export default config
