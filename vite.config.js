import {defineConfig} from 'vite';
import {viteSingleFile} from 'vite-plugin-singlefile';
export default defineConfig({
 base:'./',
 plugins:[viteSingleFile(),{
  name:'offline-content-security-policy',apply:'build',
  transformIndexHtml:{order:'post',handler(){return [{tag:'meta',attrs:{'http-equiv':'Content-Security-Policy',content:"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; worker-src blob:; img-src data: blob:; connect-src 'none'; base-uri 'none'; form-action 'none'"},injectTo:'head-prepend'}];}}
 }],
 esbuild:{jsx:'automatic'},
 build:{target:'es2022',sourcemap:false}
});
