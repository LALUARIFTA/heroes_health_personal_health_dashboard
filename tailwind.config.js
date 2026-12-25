import colors from 'tailwindcss/colors';

export default {
  content: ['./index.html', './src/**/*.js'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Plus Jakarta Sans Variable', 'Inter Variable', 'system-ui', 'sans-serif'],
        body: ['Inter Variable', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: colors.indigo,
        accent: colors.amber,
        mint: colors.emerald,
        obsidian: '#0F172A',
      },
      boxShadow: {
        soft: '0 8px 30px -12px rgba(15, 23, 42, 0.08)',
        card: '0 2px 14px -4px rgba(15, 23, 42, 0.05)',
        float: '0 16px 40px -12px rgba(15, 23, 42, 0.16)',
      },
    },
  },
};
