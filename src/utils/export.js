// CSV download and printing.
const cell = (v) => {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+@\t\r]/.test(s) || /^-[^\d.]/.test(s)) s = `'${s}`; // neutralise spreadsheet formulas
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const toCSV = (headers, rows) => [headers, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');

export function download(filename, text, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([type.startsWith('text/csv') ? `﻿${text}` : text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Prints only the element passed in (invoice or report). */
export function printElement(el) {
  if (!el) return;
  const root = document.createElement('div');
  root.id = 'print-root';
  root.appendChild(el.cloneNode(true));
  document.body.appendChild(root);
  const done = () => {
    root.remove();
    window.removeEventListener('afterprint', done);
  };
  window.addEventListener('afterprint', done);
  window.print();
  setTimeout(done, 60000);
}
