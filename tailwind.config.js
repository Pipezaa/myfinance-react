/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // iOS System Colors
        ios: {
          blue: '#007AFF',
          green: '#34C759',
          red: '#FF3B30',
          orange: '#FF9F0A',
          gray: {
            1: '#8E8E93',
            2: '#AEAEB2',
            3: '#C7C7CC',
            4: '#D1D1D6',
            5: '#E5E5EA',
            6: '#F2F2F7',
          },
          background: {
            primary: '#FFFFFF',
            secondary: '#F2F2F7',
            tertiary: '#F2F2F7',
          },
          label: {
            primary: '#000000',
            secondary: '#3C3C43',
            tertiary: '#3C3C4399',
            quaternary: '#3C3C434D',
          },
        },
      },
      fontFamily: {
        sans: ['SF Pro Display', 'system-ui', 'sans-serif'],
        rounded: ['SF Pro Rounded', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        xs: '4px',
        sm: '6px',
        md: '10px',
        lg: '12px',
        xl: '16px',
        '2xl': '20px',
        '3xl': '24px',
        '4xl': '32px',
        'ios': '12px',
        'ios-lg': '16px',
        'ios-xl': '20px',
        'full': '9999px',
      },
      boxShadow: {
        // Reference the theme tokens so per-theme shadows actually apply
        // (hardcoded values here would freeze every theme to one shadow).
        'ios': 'var(--shadow-ios)',
        'ios-lg': 'var(--shadow-ios-lg)',
      },
      spacing: {
        '18': '4.5rem',
        '88': '22rem',
      },
    },
  },
  plugins: [],
}