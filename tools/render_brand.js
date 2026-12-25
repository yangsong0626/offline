// Usage: NODE_PATH=$(npm root -g) node tools/render_brand.js docs   (needs Playwright and network access to Google Fonts)
// Renders the C logo ("周末" seal) to every icon size, and the share images (og/*.png), with Noto Sans SC from Google Fonts.
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const DOCS = process.argv[2], data = JSON.parse(fs.readFileSync(path.join(DOCS, 'events.json'), 'utf8'));
const sky = (() => { const window = {}; eval(fs.readFileSync(path.join(DOCS, 'sky.js'), 'utf8')); return window.SKY; })();
const GRAD = '<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FF8A5B"/><stop offset=".55" stop-color="#E8553A"/><stop offset="1" stop-color="#C92F5E"/></linearGradient>';
// rx: corner radius (0 = full bleed for iOS / maskable); k: content scale (maskable safe zone); small: drop 「不无聊」 for favicons
function mark({ rx = 116, k = 1, small = false } = {}) {
  const t = `translate(256 256) scale(${k}) translate(-256 -256)`;
  const body = small
    ? `<text x="256" y="330" text-anchor="middle" font-family="Noto Sans SC" font-weight="900" font-size="236" fill="#FFF6EA" letter-spacing="-10">周末</text>`
    : `<text x="256" y="300" text-anchor="middle" font-family="Noto Sans SC" font-weight="900" font-size="196" fill="#FFF6EA" letter-spacing="-6">周末</text>
       <text x="256" y="404" text-anchor="middle" font-family="Noto Sans SC" font-weight="700" font-size="64" fill="#FFF6EA" opacity=".9" letter-spacing="14">不无聊</text>
       <path d="M412 70l12 28 28 12-28 12-12 28-12-28-28-12 28-12z" fill="#FFE07A"/><circle cx="96" cy="430" r="10" fill="#FFE07A"/>`;
  return `<svg viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg"><defs>${GRAD}</defs><rect width="512" height="512" rx="${rx}" fill="url(#g)"/><g transform="${t}">${body}</g></svg>`;
}
const FONT = '<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@500;700;900&display=swap" rel="stylesheet">';
function og(title, city) {
  const s = sky[city] || sky.nyc;
  return `<!doctype html><html><head><meta charset="utf-8">${FONT}<style>
  body{margin:0;width:1200px;height:630px;background:#FFF7EE;font-family:'Noto Sans SC',sans-serif;color:#2B2118;position:relative;overflow:hidden}
  .brand{position:absolute;left:72px;top:56px;display:flex;align-items:center;gap:16px}.brand svg{width:68px;height:68px}
  .brand b{font-size:30px;font-weight:900;display:block;line-height:1.1}.brand small{font-size:15px;letter-spacing:.12em;color:#7A6A5B}
  h1{position:absolute;left:72px;top:150px;margin:0;font-size:96px;line-height:1.12;font-weight:900;letter-spacing:-2px}h1 em{font-style:normal;color:#C4472A}
  .sub{position:absolute;left:76px;top:392px;font-size:30px;font-weight:700;color:#C4472A}
  .pills{position:absolute;left:72px;top:448px;display:flex;gap:12px}.pills span{background:#fff;border-radius:99px;padding:8px 20px;font-size:22px;font-weight:700;box-shadow:0 3px 12px rgba(80,50,20,.08)}
  .tiles{position:absolute;right:72px;top:96px;display:grid;grid-template-columns:repeat(2,120px);gap:18px;transform:rotate(-4deg)}
  .tiles i{display:grid;place-items:center;height:120px;border-radius:34px;font-size:60px;font-style:normal}
  svg.sky{position:absolute;left:0;bottom:0;width:1200px;height:220px}.far{fill:#FBE6D3;stroke:#FBE6D3}.near{fill:#F6D6BC;stroke:#F6D6BC}
  </style></head><body><svg class="sky" viewBox="0 0 1200 220" preserveAspectRatio="xMidYMax meet"><g class="far">${s.far}</g><g class="near">${s.near}</g></svg>
  <div class="brand">${mark({ small: true })}<div><b>周末不无聊</b><small>NO BORING WEEKENDS</small></div></div>
  <h1>${title}</h1><div class="sub">亲子 + 大人活动 · 每周五更新</div>
  <div class="pills"><span>华人活动优先</span><span>帮我排一天</span><span>免费活动多</span></div>
  <div class="tiles"><i style="background:#FDECEC">🎉</i><i style="background:#E5F3EA">🌲</i><i style="background:#F0EAFB">🎭</i><i style="background:#E6EFFB">📚</i></div></body></html>`;
}
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ deviceScaleFactor: 1 });
  const shot = async (html, w, h, file) => { await p.setViewportSize({ width: w, height: h });
    await p.setContent(html.startsWith('<!doctype') ? html : `<!doctype html><html><head><meta charset="utf-8">${FONT}<style>body{margin:0;background:transparent}svg{display:block;width:${w}px;height:${h}px}</style></head><body>${html}</body></html>`);
    await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
    await p.screenshot({ path: file, omitBackground: true }); console.log('wrote', path.relative(DOCS, file)); };
  const I = f => path.join(DOCS, 'icons', f);
  await shot(mark(), 512, 512, I('icon-512.png'));
  await shot(mark(), 192, 192, I('icon-192.png'));
  await shot(mark({ rx: 0 }), 180, 180, I('icon-180.png'));             // iOS rounds the corners itself
  await shot(mark({ rx: 0, k: .8 }), 512, 512, I('icon-maskable.png'));   // Android masks to its own shape; keep 80% safe zone
  await shot(mark({ small: true, rx: 110 }), 48, 48, I('favicon-48.png'));
  await shot(mark({ small: true, rx: 110 }), 96, 96, I('logo-96.png'));   // site header
  for (const cid of Object.keys(data.cities))
    await shot(og(`<em>${data.cities[cid].zh}</em><br>周末去哪儿`, cid), 1200, 630, path.join(DOCS, 'og', cid + '.png'));
  await shot(og('北美华人<br><em>周末去哪儿</em>', 'nyc'), 1200, 630, path.join(DOCS, 'og', 'default.png'));
  await b.close();
})();
