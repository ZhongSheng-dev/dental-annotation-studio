import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        surface: {
          well: '#101416',
          base: '#1B2124',
          elevated: '#272F33',
          interactive: '#354146',
        },
        border: {
          whisper: 'rgba(148, 163, 184, 0.14)',
          strong: 'rgba(148, 163, 184, 0.24)',
        },
        ink: {
          primary: '#F2F6F6',
          secondary: '#B9C6CA',
          muted: '#9FADB2',
        },
        accent: {
          DEFAULT: '#76D6C2',
          hover: '#98E2D2',
          soft: 'rgba(43, 158, 155, 0.16)',
          focus: 'rgba(43, 158, 155, 0.50)',
        },
        clinical: {
          caries: '#FA8885',
          cariesSoft: 'rgba(220, 83, 83, 0.16)',
          gingivitis: '#D99335',
          gingivitisSoft: 'rgba(217, 147, 53, 0.16)',
          verified: '#76D6C2',
          verifiedSoft: 'rgba(52, 163, 114, 0.16)',
          other: '#8B74C9',
          otherSoft: 'rgba(139, 116, 201, 0.16)',
          tooth: '#56A8D8',
        },
      },
      fontFamily: {
        sans: ['"Segoe UI"', '"Microsoft JhengHei UI"', 'sans-serif'],
      },
      boxShadow: {
        overlay: '0 8px 24px rgba(11, 15, 23, 0.45)',
      },
    },
  },
  plugins: [],
}

export default config
