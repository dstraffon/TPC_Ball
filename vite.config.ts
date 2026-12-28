import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// The build is one self-contained index.html, with only the songs beside it, so it can be hosted anywhere or
// opened straight from disk.
export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
});
