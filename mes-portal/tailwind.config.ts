import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        // Design Tokens – G-MES 4.0 style
        navy: {
          900: '#111A3A',
          800: '#18244A',
          700: '#1E2D5A',
          600: '#263570',
        },
        blue: {
          600: '#1976D2',
          500: '#2196F3',
          100: '#EAF3FF',
          50:  '#F0F7FF',
        },
        gray: {
          50:  '#F8FAFC',
          100: '#F1F5F9',
          200: '#E2E8F0',
          300: '#CBD5E1',
          400: '#94A3B8',
          500: '#64748B',
          600: '#475569',
          700: '#334155',
          800: '#1E293B',
          900: '#0F172A',
        },
        status: {
          normal:  '#22C55E',
          warning: '#F59E0B',
          danger:  '#EF4444',
        },
      },
      fontFamily: {
        sans: ['Pretendard', 'Noto Sans KR', 'Arial', 'sans-serif'],
      },
      fontSize: {
        xs:  ['12px', { lineHeight: '1.5' }],
        sm:  ['13px', { lineHeight: '1.5' }],
        md:  ['14px', { lineHeight: '1.6' }],
        lg:  ['18px', { lineHeight: '1.5' }],
        xl:  ['24px', { lineHeight: '1.4' }],
      },
    },
  },
  plugins: [],
}

export default config
