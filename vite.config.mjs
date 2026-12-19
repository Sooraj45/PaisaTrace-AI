import tailwind from '@tailwindcss/vite'
import {viteSingleFile} from 'vite-plugin-singlefile'
const netlifyOps = process.env.NETLIFY === 'true';
export default {
  base: netlifyOps ? '/dist/' : undefined,
  plugins: netlifyOps ? [tailwind()] : [tailwind(), viteSingleFile()],
  build: {target:'es2022'},
};
