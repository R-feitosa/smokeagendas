const { chromium } = require('playwright');
const path = require('path'); const fs = require('fs');
const [modo, saida] = [process.argv[2], process.argv[3]];
(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const erros = []; p.on('pageerror', (e) => erros.push(e.message)); p.on('requestfailed', (r) => erros.push('falhou ' + r.url()));
  await p.goto('file://' + path.resolve('composicao.html')); await p.evaluate(() => window.pronto);
  fs.mkdirSync(saida, { recursive: true });
  const tempos = modo === 'todos' ? Array.from({ length: Math.round(23.5 * 30) }, (_, i) => i / 30) : modo.split(',').map(Number);
  for (let i = 0; i < tempos.length; i++) {
    await p.evaluate((t) => window.render(t), tempos[i]);
    await p.screenshot({ path: `${saida}/${modo === 'todos' ? String(i).padStart(4, '0') : 't' + tempos[i].toFixed(2)}.png` });
  }
  console.log('quadros', tempos.length, 'erros', erros);
  await b.close();
})();
