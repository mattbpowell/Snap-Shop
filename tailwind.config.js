/** @type {import('tailwindcss').Config} */
//
// Snap & Shop design tokens.
//   ink    — near-black for text + primary buttons (modern, high-contrast)
//   paper  — warm off-white, like photo paper; app background
//   brand  — fresh grocery green; success, checks, the shutter core
//   ai     — Apple-Intelligence-style spectrum for anything the model does
//
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          50: '#F4F5F7',
          100: '#EBECEF',
          200: '#DADCE1',
          300: '#B7BBC4',
          400: '#8A909C',
          500: '#5D6370',
          600: '#434854',
          700: '#2C3039',
          800: '#1B1E25',
          900: '#121419',
          950: '#0A0B0F'
        },
        paper: {
          DEFAULT: '#F6F4EF',
          deep: '#EDEAE2',
          card: '#FFFFFF'
        },
        brand: {
          50: '#ECFBF2',
          100: '#D3F5E0',
          200: '#A9EAC4',
          300: '#73D9A0',
          400: '#38C47B',
          500: '#14B062',
          600: '#0B9551',
          700: '#0A7643',
          800: '#0C5E37',
          900: '#0B4D2E'
        },
        ai: {
          violet: '#8B5CF6',
          pink: '#EC4899',
          orange: '#FB923C',
          cyan: '#22D3EE'
        },
        surface: {
          DEFAULT: '#ffffff',
          muted: '#F6F4EF',
          subtle: '#EDEAE2'
        }
      },
      fontFamily: {
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          '"SF Pro Text"',
          'Segoe UI',
          'Roboto',
          'Helvetica Neue',
          'Arial',
          'sans-serif'
        ],
        display: [
          'ui-rounded',
          '"SF Pro Rounded"',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'sans-serif'
        ],
        hand: ['Noteworthy', '"Bradley Hand"', '"Marker Felt"', 'cursive']
      },
      borderRadius: {
        '4xl': '2rem'
      },
      boxShadow: {
        soft: '0 1px 2px rgba(10, 11, 15, 0.04), 0 2px 8px rgba(10, 11, 15, 0.04)',
        lift: '0 2px 6px rgba(10, 11, 15, 0.05), 0 12px 32px rgba(10, 11, 15, 0.08)',
        dock: '0 8px 32px rgba(10, 11, 15, 0.12), 0 1px 0 rgba(255, 255, 255, 0.6) inset',
        polaroid: '0 2px 4px rgba(0,0,0,0.08), 0 18px 40px -8px rgba(0,0,0,0.35)',
        glow: '0 0 0 1px rgba(255,255,255,0.08), 0 10px 40px -6px rgba(139,92,246,0.55)'
      },
      keyframes: {
        'pulse-done': {
          '0%, 100%': { backgroundColor: '#ECFBF2' },
          '50%': { backgroundColor: '#A9EAC4' }
        },
        'fade-up': {
          '0%': { opacity: 0, transform: 'translateY(8px)' },
          '100%': { opacity: 1, transform: 'translateY(0)' }
        },
        'pop-in': {
          '0%': { opacity: 0, transform: 'translateY(10px) scale(0.92)', filter: 'blur(6px)' },
          '60%': { opacity: 1, transform: 'translateY(-2px) scale(1.02)', filter: 'blur(0)' },
          '100%': { opacity: 1, transform: 'translateY(0) scale(1)', filter: 'blur(0)' }
        },
        'polaroid-in': {
          '0%': { opacity: 0, transform: 'translateY(24px) rotate(-9deg) scale(0.88)' },
          '100%': { opacity: 1, transform: 'translateY(0) rotate(-2deg) scale(1)' }
        },
        flash: {
          '0%': { opacity: 0.95 },
          '100%': { opacity: 0 }
        },
        'scan-beam': {
          '0%': { top: '-12%' },
          '100%': { top: '104%' }
        },
        'spin-slow': {
          to: { transform: 'rotate(360deg)' }
        },
        shimmer: {
          '0%': { backgroundPosition: '200% 50%' },
          '100%': { backgroundPosition: '-200% 50%' }
        },
        twinkle: {
          '0%, 100%': { opacity: 0, transform: 'scale(0.3) rotate(0deg)' },
          '50%': { opacity: 1, transform: 'scale(1) rotate(45deg)' }
        },
        caret: {
          '0%, 49%': { opacity: 1 },
          '50%, 100%': { opacity: 0 }
        },
        drift: {
          '0%, 100%': { transform: 'translate(0, 0) scale(1)' },
          '33%': { transform: 'translate(8%, -6%) scale(1.08)' },
          '66%': { transform: 'translate(-6%, 5%) scale(0.95)' }
        },
        'check-pop': {
          '0%': { transform: 'scale(0.5)' },
          '60%': { transform: 'scale(1.18)' },
          '100%': { transform: 'scale(1)' }
        },
        'focus-pulse': {
          '0%, 100%': { transform: 'scale(1)', opacity: 0.55 },
          '50%': { transform: 'scale(0.9)', opacity: 1 }
        },
        'success-ring': {
          '0%': { transform: 'scale(0.6)', opacity: 0 },
          '50%': { opacity: 1 },
          '100%': { transform: 'scale(1.6)', opacity: 0 }
        }
      },
      animation: {
        'pulse-done': 'pulse-done 0.9s ease-in-out 2',
        'fade-up': 'fade-up 0.35s cubic-bezier(0.2, 0.8, 0.2, 1) both',
        'pop-in': 'pop-in 0.5s cubic-bezier(0.2, 0.8, 0.2, 1) both',
        'polaroid-in': 'polaroid-in 0.6s cubic-bezier(0.2, 0.9, 0.25, 1.15) both',
        flash: 'flash 0.45s ease-out forwards',
        'scan-beam': 'scan-beam 2.2s cubic-bezier(0.45, 0, 0.55, 1) infinite alternate',
        'spin-slow': 'spin-slow 6s linear infinite',
        shimmer: 'shimmer 3s linear infinite',
        twinkle: 'twinkle 2.4s ease-in-out infinite',
        caret: 'caret 1s steps(1) infinite',
        drift: 'drift 14s ease-in-out infinite',
        'check-pop': 'check-pop 0.32s cubic-bezier(0.2, 0.9, 0.3, 1.3)',
        'focus-pulse': 'focus-pulse 2.4s ease-in-out infinite',
        'success-ring': 'success-ring 0.9s ease-out forwards'
      }
    }
  },
  plugins: []
}
