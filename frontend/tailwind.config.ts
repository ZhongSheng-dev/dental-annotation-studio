import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        surface: {
          well: '#0B0F17',
          base: '#111622',
          elevated: '#182030',
          interactive: '#212C40',
        },
        border: {
          whisper: 'rgba(148, 163, 184, 0.14)',
          strong: 'rgba(148, 163, 184, 0.24)',
        },
        ink: {
          primary: '#E6ECF5',
          secondary: '#94A3B8',
          muted: '#64748B',
        },
        accent: {
          DEFAULT: '#2B9E9B',
          hover: '#36B3B0',
          soft: 'rgba(43, 158, 155, 0.16)',
          focus: 'rgba(43, 158, 155, 0.50)',
        },
        clinical: {
          caries: '#DC5353',
          cariesSoft: 'rgba(220, 83, 83, 0.16)',
          gingivitis: '#D99335',
          gingivitisSoft: 'rgba(217, 147, 53, 0.16)',
          verified: '#34A372',
          verifiedSoft: 'rgba(52, 163, 114, 0.16)',
          other: '#8B74C9',
          otherSoft: 'rgba(139, 116, 201, 0.16)',
          tooth: '#56A8D8',
        },
      },
      fontFamily: {
        sans: ['"IBM Plex Sans"', '"Noto Sans TC"', '"Microsoft JhengHei UI"', '"Segoe UI"', 'sans-serif'],
        mono: ['"JetBrains Mono"', '"Cascadia Mono"', 'ui-monospace', 'Consolas', 'monospace'],
      },
      boxShadow: {
        overlay: '0 8px 24px rgba(11, 15, 23, 0.45)',
      },
    },
  },
  plugins: [],
}

export default config
