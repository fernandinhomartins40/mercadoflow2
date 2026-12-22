// Compara a cascata: lista de regras por camada (na ordem) de "antes" x "depois".
// Uso: node cmp.js "a1.css,a2.css" "b1.css,b2.css"
const fs = require('fs');
const postcss = require('C:/FuseDev/mercadoflow2/frontend/node_modules/postcss');
function flat(files) {
  const out = {};
  for (const f of files.split(',')) {
    postcss.parse(fs.readFileSync(f, 'utf8')).walk((n) => {
      if (n.type !== 'rule' && !(n.type === 'atrule' && ['keyframes', 'property', 'font-face'].includes(n.name))) return;
      let p = n.parent, layer = 'unlayered', ctx = [];
      let inKf = false;
      while (p && p.type !== 'root') {
        if (p.type === 'atrule' && p.name === 'layer') layer = p.params; else if (p.type === 'atrule') { ctx.unshift('@' + p.name + ' ' + p.params); if (p.name === 'keyframes') inKf = true; }
        p = p.parent;
      }
      if (inKf) return;
      const key = ctx.join(' ') + ' ' + (n.type === 'rule' ? n.selector : '@' + n.name + ' ' + n.params) + '{' + (n.type === 'rule' ? n.nodes.map(String).join(';') : n.toString().length) + '}';
      (out[layer] ||= []).push(key);
    });
  }
  return out;
}
const a = flat(process.argv[2]), b = flat(process.argv[3]);
for (const layer of new Set([...Object.keys(a), ...Object.keys(b)])) {
  const A = a[layer] || [], B = b[layer] || [];
  const same = A.length === B.length && A.every((x, i) => x === B[i]);
  const setA = new Set(A), setB = new Set(B);
  const onlyA = A.filter((x) => !setB.has(x)), onlyB = B.filter((x) => !setA.has(x));
  // Ordem relativa dos comuns
  const commonA = A.filter((x) => setB.has(x)), commonB = B.filter((x) => setA.has(x));
  let firstDiff = -1; for (let i = 0; i < Math.max(commonA.length, commonB.length); i++) if (commonA[i] !== commonB[i]) { firstDiff = i; break; }
  console.log(`[${layer}] antes=${A.length} depois=${B.length} identico=${same} soAntes=${onlyA.length} soDepois=${onlyB.length} ordemComunsDifereEm=${firstDiff}`);
  if (firstDiff >= 0) console.log('   antes:', commonA[firstDiff]?.slice(0, 160), '\n   depois:', commonB[firstDiff]?.slice(0, 160));
  for (const x of onlyA.slice(0, 5)) console.log('   -', x.slice(0, 160));
  for (const x of onlyB.slice(0, 5)) console.log('   +', x.slice(0, 160));
}
