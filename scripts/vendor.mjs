// Copia bibliotecas do node_modules para public/vendor e gera o pacote de ícones.
// Os arquivos gerados já vêm no projeto; rode `npm run vendor` só se quiser
// atualizar versões ou adicionar ícones (edite a lista ICONS abaixo).
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const nm = (...p) => path.join(root, 'node_modules', ...p);
const out = (...p) => path.join(root, 'public', ...p);

export const ICONS = [
  'layout-dashboard', 'users', 'graduation-cap', 'school', 'clipboard-list', 'notebook-pen', 'calendar-check', 'heart-handshake',
  'file-text', 'scroll-text', 'file-chart-column', 'book-open', 'library', 'calendar-days', 'user-cog', 'shield-check', 'history',
  'settings', 'gauge', 'log-out', 'menu', 'x', 'search', 'plus', 'pencil', 'trash-2', 'eye', 'eye-off', 'chevron-right',
  'chevron-left', 'chevron-down', 'download', 'printer', 'filter', 'check', 'circle-check', 'triangle-alert', 'info', 'lock',
  'key-round', 'mail', 'user-plus', 'user-round', 'arrow-left', 'arrow-right', 'save', 'refresh-cw', 'ellipsis', 'loader-circle',
  'sun', 'bell', 'phone', 'map-pin', 'cake', 'timer', 'smile', 'activity', 'layers', 'list-checks', 'sparkles', 'upload', 'image',
  'copy', 'external-link', 'palette', 'sliders-horizontal', 'file-down', 'send', 'clock', 'user-check', 'user-x', 'list',
  'circle-alert', 'circle-x', 'hand-heart', 'shield', 'list-plus', 'book-marked', 'award', 'target', 'trending-up',
  'clipboard-check', 'badge-check', 'house', 'circle-help', 'lock-keyhole', 'log-in', 'user', 'calendar', 'chart-column', 'square-pen',
  'grip-vertical', 'arrow-up', 'arrow-down', 'wand-sparkles', 'unlock', 'link', 'moon',
];

mkdirSync(out('vendor', 'fonts'), { recursive: true });
copyFileSync(nm('jspdf', 'dist', 'jspdf.umd.min.js'), out('vendor', 'jspdf.umd.min.js'));
copyFileSync(nm('jspdf-autotable', 'dist', 'jspdf.plugin.autotable.min.js'), out('vendor', 'jspdf.plugin.autotable.min.js'));

const fonts = [['nunito', [600, 700, 800, 900]], ['inter', [400, 500, 600, 700]]];
let css = '/* Fontes locais (fontsource, licença OFL) */\n';
for (const [fam, weights] of fonts) {
  for (const w of weights) {
    const file = `${fam}-latin-${w}-normal.woff2`;
    copyFileSync(nm('@fontsource', fam, 'files', file), out('vendor', 'fonts', file));
    css += `@font-face{font-family:'${fam === 'nunito' ? 'Nunito' : 'Inter'}';font-style:normal;font-weight:${w};font-display:swap;src:url(./fonts/${file}) format('woff2');}\n`;
  }
}
writeFileSync(out('vendor', 'fonts.css'), css);

const map = {};
for (const name of ICONS) {
  const file = nm('lucide-static', 'icons', `${name}.svg`);
  if (!existsSync(file)) { console.warn('ícone não encontrado:', name); continue; }
  const svg = readFileSync(file, 'utf8');
  map[name] = svg.slice(svg.indexOf('>', svg.indexOf('<svg')) + 1, svg.lastIndexOf('</svg>')).replace(/\s*\n\s*/g, '').trim();
}
writeFileSync(out('js', 'core', 'icons.js'),
  `// Ícones Lucide (ISC) — gerado por scripts/vendor.mjs\nconst I = ${JSON.stringify(map)};\n` +
  `export function icon(name, cls = '') {\n  const body = I[name] || I['circle-help'];\n  return \`<svg class="ic \${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">\${body}</svg>\`;\n}\n`);
console.log(`ok: ${Object.keys(map).length} ícones, jsPDF, autotable e fontes copiados.`);
