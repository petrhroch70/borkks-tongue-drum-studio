import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://tonguedrum.berthroch.cz',
  output: 'static',
  build: {
    assets: '_assets'
  }
});
