import tailwind from '@tailwindcss/vite'
import {viteSingleFile} from 'vite-plugin-singlefile'
export default {plugins:[tailwind(),viteSingleFile()],build:{target:'es2022'}}
