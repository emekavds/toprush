// Pruebas del guardado y de los pagos de TopRush. No las carga el juego.
// Uso, desde la carpeta del juego, con Node y Playwright instalados:  node pruebas/guardado.js [carpeta] [texto]
// Cada prueba abre el juego en un navegador limpio. Una prueba pasa si todo lo que devuelve es true.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const DIR = path.resolve(process.argv[2] || path.join(__dirname, '..')), FILTRO = process.argv[3] || '';
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
const pedidos = [];
const srv = http.createServer((q, r) => {
  const u = q.url.split('?')[0]; pedidos.push(u); const f = path.join(DIR, u === '/' ? 'index.html' : u);
  if (!f.startsWith(DIR) || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', TIPOS[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f));
});
const P = [], prueba = (n, f, o) => { if (n.includes(FILTRO)) P.push([n, f, o || {}]); };
const pausa = ms => new Promise(r => setTimeout(r, ms));
let URL_;
const abre = async c => { const p = await c.newPage(); await p.goto(URL_); await p.waitForFunction(() => typeof reset === 'function' && !!car); await pausa(300); return p; };
const recarga = async p => { await p.reload(); await p.waitForFunction(() => typeof reset === 'function' && !!car); await pausa(300); };
const otra = async (c, f) => { const q = await abre(c); await q.evaluate(f); await q.close(); await pausa(200); };
const gana = () => { totalCoins = 5000; owned.add('rx7'); save(); };

// --- dos pestañas
prueba('pestaña vieja no pisa el progreso nuevo', async (p, c) => { await otra(c, gana); const v = () => p.evaluate(() => totalCoins === 5000 && owned.has('rx7')); const vivo = await p.waitForFunction(() => totalCoins === 5000 && owned.has('rx7'), null, { timeout: 5000 }).then(() => true, () => false); await recarga(p); return { vivo, tras: await v() }; });
prueba('cambio de otra pestaña sin aviso', async p => { await p.evaluate(() => { const d = snapshot(); d.coins = 7000; localStorage.setItem(SAVE_KEY, JSON.stringify(d)); }); await recarga(p); return { ok: await p.evaluate(() => totalCoins === 7000) }; });
prueba('en plena partida se suma a lo de la otra', async (p, c) => { await p.evaluate(() => { startM = 0; reset(); state = 'pause'; runCoins = 100; }); await otra(c, gana); return p.evaluate(() => { const sigue = state === 'pause' && runCoins === 100; state = 'play'; die('barrera'); return { sigue, suma: JSON.parse(localStorage.getItem(SAVE_KEY)).coins === 5100 }; }); });
prueba('partida en pausa cobrada en otra pestaña no se cobra dos veces', async (p, c) => { await p.evaluate(() => { startM = 0; reset(); state = 'play'; runCoins = 100; pauseGame(); }); await otra(c, () => {}); await p.evaluate(() => { if (state === 'pause') abandonRun(); }); return { una: await p.evaluate(() => totalCoins === 100), menu: await p.evaluate(() => state === 'menu') }; });
prueba('modo admin no toca la partida real', async (p, c) => { await p.evaluate(() => enterAdmin()); await otra(c, gana); return p.evaluate(() => { const a = ADMIN && owned.size === CARS.length; exitAdmin(); return { a, ok: totalCoins === 5000 && owned.has('rx7') && !owned.has('f1') }; }); });

// --- pagos de la partida
prueba('la meta se paga una vez aunque abandones', p => p.evaluate(() => { startM = 30000; reset(); state = 'play'; runCoins = 100; startFinish(); const k = () => [totalCoins, xp, stats.runs, stats.m].join(), a = k(); pauseGame(); const s = state === 'pause'; abandonRun(); return { s, igual: a === k(), pagado: totalCoins === 2600, menu: state === 'menu', fin: !finishing }; }));
prueba('la meta se paga una vez aunque recargues', async p => { await p.evaluate(() => { startM = 30000; reset(); state = 'play'; runCoins = 100; startFinish(); runCoins = 105; }); await recarga(p); return { ok: await p.evaluate(() => totalCoins === 2600) }; });
for (const [n, st] of [['desde el principio', 0], ['desde el checkpoint', 20000]]) prueba('cerrar a medias paga igual que abandonar, ' + n, async p => {   // misma partida por los dos caminos
  const corre = st => { MI.q.forEach(q => { q.c = 0; q.p = Array.isArray(q.p) ? [] : 0; }); setLevel(2); CP.run = !!st; CP.t0 = st ? 300 : 0; startM = st; reset(); state = 'play'; carIdx = 0; base = Math.round((st + 1920) * 10 / STEP); time = 400; runCoins = 77; DR.tot = 20000; };
  const mira = () => JSON.stringify([totalCoins, xp, best2, ptsBest, stats.runs, stats.m, Math.round(stats.sec), stats.coins, stats.maxRunCoins, stats.cars, MI.a.runs, [...owned].sort()]);
  const ini = await p.evaluate(() => JSON.stringify(snapshot())); await p.evaluate(`(${corre})(${st});pauseGame();abandonRun()`); const A = await p.evaluate(mira);
  await p.evaluate(d => { applyData(JSON.parse(d)); save(); }, ini); await p.evaluate(`(${corre})(${st});pauseGame()`); await recarga(p); const B = await p.evaluate(mira);
  const xp0 = JSON.parse(ini).xp; return { igual: A === B || A + ' ≠ ' + B, gana: JSON.parse(B)[1] > xp0, menu: await p.evaluate(() => state === 'menu' && LEVEL === 1 && startM === 0 && runCoins === 0) };
});
prueba('partida a medias guardada por una versión anterior', async p => { await p.evaluate(() => { addEventListener('pagehide', () => localStorage.setItem(RUN_KEY, '{"coins":50,"m":1234,"lv":1}')); }); await recarga(p); return p.evaluate(() => ({ monedas: totalCoins >= 50, record: best === 1234 })); });
prueba('partida a medias con datos rotos', async p => { const r = {}; for (const [i, t] of ['nada', '7', '{"m":"x","coins":-5,"lv":9}', '[]'].entries()) { await p.evaluate(t => { totalCoins = 10; addEventListener('pagehide', () => localStorage.setItem(RUN_KEY, t)); }, t); await recarga(p); r[i] = await p.evaluate(() => totalCoins === 10 && state === 'menu'); } return r; });

// --- códigos de copia
prueba('código de ida y vuelta', p => p.evaluate(() => { let mal = 0; for (let i = 0; i < 100; i++) { totalCoins = Math.random() * 1e6 | 0; for (const c of CARS) if (Math.random() < 0.5) { owned.add(c.id); tn(c.id).col = PAINTS[Math.random() * 17 | 0]; } const s = JSON.stringify({ ...JSON.parse(JSON.stringify(snapshot())), t: 0 }), q = readCode(exportCode()); if (q.err || q.cut || JSON.stringify({ ...q.d, t: 0 }) !== s) mal++; } return { ok: mal === 0 }; }));
prueba('código cortado conserva lo que no trae', p => p.evaluate(() => {
  for (const id of ['rx7', 'r32', 'golf', 'tt']) owned.add(id); totalCoins = 4000; best = 30000; bestTime = 500; wins2 = 2; best2 = 30000; xp = 9000; curId = 'rx7'; const full = snapshot(), c = exportCode();
  totalCoins = 1; owned = new Set(['s15', 'ae86']); curId = 's15'; best = 100; bestTime = 0; best2 = 222; wins2 = 1; xp = 500; stats.runs = 9; tn('s15').col = '#d92b2b'; misSuma('m', 50000); save(); const ini = JSON.stringify(snapshot()); let n = 0; const mal = [];
  for (let k = 8; k < c.length - 1; k++) {
    applyData(JSON.parse(ini)); const q = readCode(c.slice(0, k)); if (q.err) continue; n++; loadCode(q);
    if (!q.d.keep) { if (wins2 !== 2 || xp !== 9000 || best2 !== 30000) mal.push(k); continue; }   // solo faltaba la comprobación final
    if (totalCoins !== 4000 || best !== 30000 || wins2 < 1 || xp < 500 || stats.runs !== 9 || !MI.a.m || (tune.s15 || {}).col !== '#d92b2b' || (q.d.falta ? !owned.has('ae86') : !owned.has('rx7'))) mal.push(k);
  }
  loadCode(readCode(c)); return { probados: n > 20, ok: mal.length === 0 || mal.join(), entero: totalCoins === 4000 && wins2 === 2 && full.owned.every(i => owned.has(i)) && !owned.has('ae86') };
}));
prueba('deshacer una carga después de cerrar', async p => {
  const code = await p.evaluate(() => { totalCoins = 9000; const c = exportCode(); totalCoins = 1234; owned.add('golf'); save(); openBackup(); return c; });
  await p.fill('#bk-code', code); await p.click('#bk-load'); const carga = await p.evaluate(() => totalCoins === 9000); await p.click('#bk-close'); await recarga(p); await p.evaluate(() => openBackup()); await p.click('#bk-undo');
  const vuelve = await p.evaluate(() => totalCoins === 1234 && owned.has('golf')); await recarga(p); return { carga, vuelve, guardado: await p.evaluate(() => totalCoins === 1234) };
});
prueba('sin sitio donde guardar, el menú avisa', async p => { const antes = await p.evaluate(() => sinGuardar === false); return { antes, avisa: await p.evaluate(() => { const g = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw 1; }; save(); const a = sinGuardar; Storage.prototype.setItem = g; save(); return a && !sinGuardar; }) }; });

// --- torneo
prueba('torneo: solo paga monedas, no toca récords, misiones ni niveles', p => p.evaluate(() => {
  setLevel(2); CP.v = [0, 300, 0]; const k = () => JSON.stringify([best, best2, best3, bestTime, bestTime2, wins2, xp, ptsBest, stats.runs, stats.m, stats.crash, stats.cars, CP.v, MI.a, MI.q, curId]); const a = k(), c0 = totalCoins, r = {};
  torCorre(); state = 'play'; runCoins = 10; die('barrera'); r.choque = k() === a && totalCoins === c0 + 10 && !TO.ms;
  torCorre(); state = 'play'; runCoins = 20; time = 90.5; startFinish(); r.meta = k() === a && totalCoins === c0 + 30 && TO.ms === 90500;
  torCorre(); state = 'play'; time = 99; startFinish(); r.peor = TO.ms === 90500; torCorre(); state = 'play'; runCoins = 5; pauseGame(); abandonRun(); r.abandona = totalCoins === c0 + 35 && state === 'torneo' && k() === a;
  toMenu(); r.vuelve = LEVEL === 2 && FINISH_M === 30000 && !TOR.on && cpHay() && Math.random !== undefined && Math.random() !== Math.random(); return r; }));
prueba('torneo: misma pista en cada intento y mejor tiempo guardado al recargar', async p => {
  const pista = () => p.evaluate(() => { torCorre(); const s = JSON.stringify([pts.map(q => [q.x, q.y]), barriers, cones, oils, coins, pads]); time = 91; state = 'play'; startFinish(); toMenu(); return s; }); const a = await pista(); await recarga(p); const b = await pista(); return { igual: a === b, largo: a.length > 1000, tiempo: await p.evaluate(() => TO.ms === 91000) }; });
prueba('torneo: al cambiar de semana se empieza de cero y el tiempo viejo no cuenta', p => p.evaluate(() => { const D = Date.now, w = torSemana(); torCorre(); state = 'play'; time = 80; startFinish(); const a = TO.ms === 80000; torCorre(); state = 'play'; Date.now = () => D() + 7 * 864e5; time = 70; startFinish(); const no = !TOR.res.vale && TO.ms !== 70000; toMenu(); openTorneo(); const r = { a, no, nueva: TO.w === w + 1 && TO.ms === 0 && torMio() === 0 && TOR.w === w + 1 }; Date.now = D; return r; }));

// --- misiones y fechas
const reloj = d => { const D = Date; window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + d * 864e5); } }; };
prueba('lo completado y sin cobrar se paga al cambiar de día', async p => { await p.evaluate(`window.__r=${reloj}`); return p.evaluate(() => {
  misDia(); const c0 = totalCoins, x0 = xp, dia = MI.d, q = MI.q[0]; q.p = Array.isArray(q.p) || M_SET[q.k] ? ['s15', 'ae86', 'golf', 'tt'] : 1e6; const habia = misListas() > 0; __r(1); openMisiones();
  const una = totalCoins === c0 + 120 && xp === x0 + 100, aviso = !!(MI.gan && MI.gan.tarde), nuevas = MI.d !== dia && MI.q.every(q => !q.c), guardado = JSON.parse(localStorage.getItem(SAVE_KEY)).coins === totalCoins; openMisiones(); return { habia, una, aviso, nuevas, guardado, nomas: totalCoins === c0 + 120, dias: MI.a.dias === 1 };
}); });
prueba('las tres completadas pagan también el extra y la racha', async p => { await p.evaluate(`window.__r=${reloj}`); return p.evaluate(() => { misDia(); const c0 = totalCoins; MI.r = 3; MI.ult = misHoy(-1); MI.q.forEach(q => { q.p = M_SET[q.k] ? ['s15', 'ae86', 'golf', 'tt'] : 1e6; }); __r(1); misDia(); return { paga: totalCoins === c0 + 120 + 220 + 400 + 300, racha: MI.r === 4 }; }); });
prueba('premio pendiente al abrir el juego otro día', async p => { await p.evaluate(() => { misDia(); const q = MI.q[0]; q.p = M_SET[q.k] ? ['s15', 'ae86', 'golf', 'tt'] : 1e6; const d = new Date(Date.now() - 864e5); MI.d = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); totalCoins = 10; }); await recarga(p); const v = await p.evaluate(() => totalCoins === 130 && MI.d === misHoy()); await recarga(p); return { v, unavez: await p.evaluate(() => totalCoins === 130) }; });
prueba('reloj adelantado por error no bloquea las diarias', p => p.evaluate(() => { MI.d = '2099-01-01'; misDia(); const a = MI.d === misHoy(); MI.d = misHoy(1); misDia(); return { a, atraso: MI.d === misHoy(1) }; }));
prueba('abrir Ajustes en pausa no corta la racha sin golpes', p => p.evaluate(() => { startM = 0; reset(); state = 'play'; misTick(0.1); misTrofeo.lim = 2800; pauseGame(); misTick(0.1); openAjustes(true); misTick(0.1); closeAjustes(); state = 'play'; misTick(0.1); const ok = misTrofeo.lim >= 2800; toMenu(); misTick(0.1); return { ok, fin: misTrofeo.ini === false }; }));

// --- teclado y descargas
prueba('las teclas no se quedan pulsadas', async p => { await p.evaluate(() => { startM = 0; reset(); state = 'play'; invul = 1e9; }); const L = () => p.evaluate(() => [left, right, keyBrake].join()); await p.keyboard.down('a'); const a = await L(); await p.keyboard.down('Shift'); await p.evaluate(() => dispatchEvent(new KeyboardEvent('keyup', { key: 'A' }))); const b = await L(); await p.keyboard.up('Shift'); await p.keyboard.down('ArrowRight'); await p.keyboard.down(' '); const c = await L(); await p.evaluate(() => dispatchEvent(new Event('blur'))); return { a: a === 'true,false,false', b: b === 'false,false,false', c: c === 'false,true,true', d: await L() === 'false,false,false' }; });
prueba('un audio que falla no se pide sin parar', async p => { const n = await p.evaluate(async () => { const f = window.fetch; let n = 0; window.fetch = u => /audio/.test(u) ? (n++, Promise.reject(1)) : f(u); SND.arranca(); SND.lista = true; await new Promise(r => setTimeout(r, 4000)); return n; }); return { pide: n > 0 || n, pocas: n <= 6 || n }; });
prueba('el gigante solo se baja en el nivel 3', async p => { await pausa(3500); const l = await p.evaluate(() => performance.getEntriesByType('resource').filter(e => /gigante/.test(e.name)).length); await p.evaluate(() => { wins2 = 1; stats.wins = 1; pickLevel(3); }); await p.waitForFunction(() => GIG_K.every(k => GIG[k]), null, { timeout: 15000 }); return { antes: l === 0, llega: await p.evaluate(() => GIG.t.w === 600 && GIG.t.c.width > 100) }; });

srv.listen(0, async () => {
  URL_ = 'http://localhost:' + srv.address().port + '/'; const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); let mal = 0; const cola = P.slice();
  await Promise.all([0, 1, 2].map(async () => { for (let q; (q = cola.shift());) {
    const [n, f] = q, c = await b.newContext({ viewport: { width: 390, height: 780 } }), err = []; let r;
    try { c.on('weberror', e => err.push(e.error().message)); const p = await abre(c); p.setDefaultTimeout(8000); r = await f(p, c); } catch (e) { err.push(String(e.message).split('\n')[0]); }
    const ok = !err.length && Object.values(r).every(v => v === true); if (!ok) mal++; console.log(ok ? 'BIEN ' : 'FALLA', n, ok ? '' : JSON.stringify(r) + ' ' + err.join(' | ').slice(0, 300)); await c.close();
  } }));
  console.log(mal ? mal + ' de ' + P.length + ' fallan' : 'Las ' + P.length + ' pasan'); await b.close(); srv.close(); process.exit(mal ? 1 : 0);
});
