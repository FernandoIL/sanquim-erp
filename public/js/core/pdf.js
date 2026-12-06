// Geração de PDF no navegador (jsPDF + AutoTable, servidos localmente em /vendor).
import { school, store } from './store.js';
import { fmtDateTime } from './format.js';

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const s = document.createElement('script');
    s.src = src; s.onload = resolve; s.onerror = () => reject(new Error('Não foi possível carregar o gerador de PDF.'));
    document.head.append(s);
  });
}

let logoCache;
async function logoData() {
  if (logoCache !== undefined) return logoCache;
  try {
    const src = school().logo || '/img/logo.png';
    if (src.startsWith('data:image/png') || src.startsWith('data:image/jpeg')) return (logoCache = src);
    const blob = await fetch(src).then((r) => r.blob());
    if (!/png|jpe?g/.test(blob.type)) return (logoCache = null);
    logoCache = await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); });
  } catch { logoCache = null; }
  return logoCache;
}

const hex = (h) => { const n = parseInt(String(h || '#2C7A7A').slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

/**
 * Cria um documento com cabeçalho institucional.
 * Retorna { doc, y, autoTable, finish(filename) }
 */
export async function createPdf({ title, subtitle = '', orientation = 'portrait' }) {
  if (!window.jspdf) await loadScript('/vendor/jspdf.umd.min.js');
  if (!window.jspdf?.jsPDF?.API?.autoTable) await loadScript('/vendor/jspdf.plugin.autotable.min.js');
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const sc = school();
  const theme = store.meta?.settings?.theme || {};
  const accent = hex(theme.accent || '#FFC544');
  const primary = hex(theme.primary || '#2C7A7A');
  const logo = await logoData();

  let y = 0;
  /** Desenha o cabeçalho institucional na página atual. */
  const header = (t, sub) => {
    doc.setFillColor(...accent);
    doc.rect(0, 0, W, 4, 'F');
    let x = 14;
    if (logo) { try { doc.addImage(logo, 'PNG', 14, 9, 34, 13.3); x = 54; } catch { /* ignora */ } }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(62, 54, 50);
    doc.text(sc.name || 'Colégio Sanquim', x, 13);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(107, 99, 92);
    doc.text([`${sc.address || ''}${sc.city ? ` – ${sc.city}/${sc.state || ''}` : ''}`, `${sc.phones || ''}${sc.site ? `  ·  ${sc.site}` : ''}`], x, 17.5);
    doc.setDrawColor(232, 228, 224); doc.line(14, 26, W - 14, 26);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(...primary);
    doc.text(t, 14, 34);
    y = 34;
    if (sub) {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(62, 54, 50);
      const lines = doc.splitTextToSize(sub, W - 28);
      y += 6; doc.text(lines, 14, y); y += (lines.length - 1) * 4.6;
    }
    y += 7;
  };
  header(title, subtitle);

  const tableDefaults = {
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 1.8, lineColor: [232, 228, 224], lineWidth: 0.2, textColor: [35, 35, 35] },
    headStyles: { fillColor: primary, textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [252, 251, 250] },
    margin: { left: 14, right: 14, top: 14 },
  };
  const autoTable = (opts) => { doc.autoTable({ ...tableDefaults, ...opts, styles: { ...tableDefaults.styles, ...(opts.styles || {}) }, headStyles: { ...tableDefaults.headStyles, ...(opts.headStyles || {}) } }); return doc.lastAutoTable.finalY; };

  const finish = (filename) => {
    const pages = doc.internal.getNumberOfPages();
    const H = doc.internal.pageSize.getHeight();
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i);
      doc.setFontSize(7.5); doc.setTextColor(140, 132, 124); doc.setFont('helvetica', 'normal');
      doc.text(`${sc.system_name || 'Sanquim ERP'} · Gerado em ${fmtDateTime(new Date().toISOString())} por ${store.user?.name || ''}`, 14, H - 8);
      doc.text(`Página ${i} de ${pages}`, W - 14, H - 8, { align: 'right' });
    }
    doc.save(filename.replace(/[^\w\-. ]+/g, '_'));
  };

  /** Bloco de texto com quebra de página automática. */
  const paragraph = (text, { size = 9.5, bold = false, gap = 4.6, color = [35, 35, 35] } = {}) => {
    const H = doc.internal.pageSize.getHeight();
    doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(...color);
    for (const line of doc.splitTextToSize(String(text || '—'), W - 28)) {
      if (y > H - 18) { doc.addPage(); y = 18; }
      doc.text(line, 14, y);
      y += gap;
    }
    return y;
  };

  return {
    doc, W,
    get y() { return y; },
    set y(v) { y = v; },
    autoTable, finish, paragraph,
    /** Nova página já com o cabeçalho institucional. */
    newPage(t = title, sub = '') { doc.addPage(); header(t, sub); },
    signature(labels) {
      const H = doc.internal.pageSize.getHeight();
      if (y > H - 40) { doc.addPage(); y = 30; }
      y += 22;
      const w = (W - 28 - (labels.length - 1) * 12) / labels.length;
      labels.forEach((l, i) => {
        const x0 = 14 + i * (w + 12);
        doc.setDrawColor(120, 112, 104); doc.line(x0, y, x0 + w, y);
        doc.setFontSize(8.5); doc.setTextColor(62, 54, 50); doc.text(l, x0 + w / 2, y + 4.5, { align: 'center' });
      });
      y += 10;
    },
  };
}
