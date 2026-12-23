import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightThemeNova from 'starlight-theme-nova';
import starlightAutoSidebar from 'starlight-auto-sidebar';
import starlightLinksValidator from 'starlight-links-validator';

export default defineConfig({
  site: 'https://docs.closm.llc',
  compressHTML: true,
  server: {
    port: 6300,
    host: true,
  },
  integrations: [
    starlight({
      title: {
        en: 'CLOSM Docs',
        ja: 'CLOSM Docs',
      },
      defaultLocale: 'root',
      locales: {
        root: {
          label: 'English',
          lang: 'en',
        },
        ja: {
          label: '日本語',
        },
      },
      social: [],
      sidebar: [
        {
          label: 'CLOSM i',
          items: [{ autogenerate: { directory: 'i' } }],
        },
      ],
      plugins: [starlightAutoSidebar(), starlightThemeNova(), starlightLinksValidator()],
      customCss: [
        '@fontsource-variable/inter',
        '@fontsource-variable/noto-sans-jp',
        './src/styles/custom.css',
      ],
    }),
  ],
});
