/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#020617',
        navy: {
          950: '#030816',
          900: '#071127',
          800: '#0B1A3B',
          700: '#10244D',
        },
        cyber: {
          blue: '#3B82F6',
          cyan: '#22D3EE',
          sky: '#38BDF8',
          violet: '#8B5CF6',
          purple: '#A855F7',
        },
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 28px rgba(34, 211, 238, 0.22)',
        'glow-violet': '0 0 32px rgba(139, 92, 246, 0.26)',
        'glow-blue': '0 0 30px rgba(59, 130, 246, 0.24)',
        glass: '0 24px 60px rgba(2, 6, 23, 0.72), inset 0 1px 0 rgba(255, 255, 255, 0.08)',
      },
      backgroundImage: {
        'cyber-grid':
          'linear-gradient(to right, rgba(34, 211, 238, 0.07) 1px, transparent 1px), linear-gradient(to bottom, rgba(34, 211, 238, 0.07) 1px, transparent 1px)',
      },
      animation: {
        'pulse-slow': 'pulse 6s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        float: 'float 6s ease-in-out infinite',
        scan: 'scan 8s linear infinite',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        scan: {
          '0%': { transform: 'translateY(-100%)' },
          '100%': { transform: 'translateY(100vh)' },
        },
      },
    },
  },
  plugins: [],
};
