// Crea una copia di FlowDesigner in un unico file HTML (tutto incorporato),
// utile per usarla offline o incorporarla in un'altra pagina.
// Uso: node scripts/build-web.js [file di uscita]   (predefinito: dist/flowdesigner.html)
const fs = require('fs');
const path = require('path');
const src = path.join(__dirname, '..', 'docs');
const out = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist', 'flowdesigner.html'));
const read = f => fs.readFileSync(path.join(src, f), 'utf8');

let html = read('index.html');
html = html.replace(/\s*<meta http-equiv="Content-Security-Policy"[^>]*>/, '');
html = html.replace(/\s*<link rel="icon"[^>]*>/, '');
html = html.replace('<link rel="stylesheet" href="style.css">', () => '<style>\n' + read('style.css') + '\n</style>');
html = html.replace(/<script src="([\w.]+)"><\/script>/g, (_, f) => {
  const code = read(f);
  if (/<\/script/i.test(code)) throw new Error(f + ' contiene "</script"');
  return '<script>\n' + code + '\n</script>';
});
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log('Creato', out, Math.round(html.length / 1024) + ' KB');
