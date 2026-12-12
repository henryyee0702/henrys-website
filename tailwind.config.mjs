import typography from '@tailwindcss/typography';

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"SF Pro Display"', '"PingFang TC"', '"Hiragino Sans GB"', '"Microsoft JhengHei"', 'sans-serif'],
      },
      colors: {
        subtle: '#898c96',
        background: '#050505',
        foreground: '#F5F5F7',
        muted: '#A1A1AA',
      }
    },
  },
  plugins: [typography],
}
