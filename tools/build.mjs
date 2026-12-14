import { build } from 'esbuild';
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';
const assets = gzipSync(fs.readFileSync('art/models.json'), { level: 9 }).toString('base64');
const js = (
  await build({
    entryPoints: ['src/main.js'],
    bundle: true,
    minify: true,
    write: false,
    define: { MODEL_DATA: JSON.stringify(assets) },
    target: 'es2022',
    legalComments: 'inline',
  })
).outputFiles[0].text.replace(/[ \t]+$/gm, '');
fs.mkdirSync('dist', { recursive: true });
const license = fs.readFileSync('node_modules/three/LICENSE', 'utf8');
const html = fs
  .readFileSync('src/index.html', 'utf8')
  .replace('</head>', '<!-- ' + license + ' --></head>')
  .replace('/*style*/', fs.readFileSync('src/style.css', 'utf8'))
  .replace('/*game*/', () => js.replaceAll('</script', '<' + String.fromCharCode(92) + '/script'));
fs.writeFileSync('dist/index.html', html);
console.log('Standalone HTML', html.length, 'characters');
