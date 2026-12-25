import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { docsSchema } from '@astrojs/starlight/schema';
import { autoSidebarLoader } from 'starlight-auto-sidebar/loader';
import { autoSidebarSchema } from 'starlight-auto-sidebar/schema';

export const collections = {
  docs: defineCollection({
    // docsLoader() can't exclude files. CLAUDE.md is generated next to the pages by local tools
    loader: glob({
      base: './src/content/docs',
      pattern: ['**/[^_]*.{md,mdx}', '!**/CLAUDE.md'],
    }),
    schema: docsSchema(),
  }),
  autoSidebar: defineCollection({
    loader: autoSidebarLoader(),
    schema: autoSidebarSchema(),
  }),
};
