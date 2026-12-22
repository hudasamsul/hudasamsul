// Renders the profile SVGs from public repository data.
// Usage: GITHUB_TOKEN=... node scripts/generate.mjs
import { mkdir, readFile, writeFile } from "node:fs/promises";

const LOGIN = "hudasamsul";
const TOKEN = process.env.GITHUB_TOKEN;
if (!TOKEN) throw new Error("GITHUB_TOKEN is required");

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const WIB = 7 * 3600 * 1000;
const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace";
const SANS = "-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif";

const THEMES = {
  light: { bg: "#f3f7f5", line: "#cfdbd5", text: "#12241d", muted: "#4a6157", accent: "#1f7a56" },
  dark: { bg: "#13211c", line: "#2c4138", text: "#f1f7f4", muted: "#a9beb4", accent: "#5cc79a" },
};

// Logo shapes come from Simple Icons (CC0).
const ICONS = JSON.parse(await readFile(new URL("./icons.json", import.meta.url), "utf8"));

// Brand colors as [light, dark], adjusted where the original would fade into the background.
const LOGO_COLORS = {
  PHP: ["#5f649c", "#8b8fc9"],
  Laravel: ["#e5281c", "#ff4b40"],
  TypeScript: ["#3178c6", "#3f8ae0"],
  JavaScript: ["#f7df1e", "#f7df1e"],
  React: ["#087ea4", "#61dafb"],
  "Next.js": ["#12241d", "#f1f7f4"],
  Vue: ["#2c8a62", "#4fc08d"],
  "Tailwind CSS": ["#0b7f98", "#38bdf8"],
  "Three.js": ["#12241d", "#f1f7f4"],
  "Framer Motion": ["#0055ff", "#5c97ff"],
  GSAP: ["#0b8a35", "#0ae448"],
  CSS: ["#663399", "#a57fd6"],
  HTML: ["#d9431c", "#f0653a"],
};
// These logos are squares with cut-out letters, so the letters need a fill behind them.
const LOGO_BACKING = { JavaScript: "#12241d", TypeScript: "#ffffff" };
// Wide, flat logos are enlarged to match the visual weight of the others.
const LOGO_SCALE = { PHP: 1.35, GSAP: 1.6, "Tailwind CSS": 1.2 };
// GitHub reports Blade separately; it is Laravel's template language.
const LOGO_ALIAS = { Blade: "Laravel" };

function logo(t, name, x, y, size) {
  const key = LOGO_ALIAS[name] ?? name;
  if (!ICONS[key]) return null;
  const color = LOGO_COLORS[key][t === THEMES.dark ? 1 : 0];
  const back = LOGO_BACKING[key] ? `<path d="M1 1H23V23H1Z" fill="${LOGO_BACKING[key]}"/>` : "";
  return `<g transform="translate(${x} ${y}) scale(${(size / 24).toFixed(4)})"><title>${esc(name)}</title>${back}<path fill="${color}" d="${ICONS[key]}"/></g>`;
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

async function api(path) {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: { authorization: `Bearer ${TOKEN}`, accept: "application/vnd.github+json" },
  });
  // An empty repository answers 409 when its commits are listed.
  if (res.status === 409) return [];
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
}

async function all(path) {
  const items = [];
  for (let page = 1; ; page += 1) {
    const batch = await api(`${path}${path.includes("?") ? "&" : "?"}per_page=100&page=${page}`);
    items.push(...batch);
    if (batch.length < 100) return items;
  }
}

async function collect() {
  // The profile repository is left out so this script's own commits are not counted.
  const repos = (await all(`/users/${LOGIN}/repos?type=owner`)).filter(
    (r) => !r.private && !r.fork && r.name !== LOGIN,
  );

  const now = new Date(Date.now() + WIB);
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + i, 1));
    return { key: d.toISOString().slice(0, 7), label: MONTHS[d.getUTCMonth()], count: 0 };
  });
  const since = new Date(Date.parse(`${months[0].key}-01T00:00:00Z`) - WIB).toISOString();

  const [commits, languages] = await Promise.all([
    Promise.all(repos.map((r) => all(`/repos/${LOGIN}/${r.name}/commits?since=${since}`))),
    Promise.all(repos.map((r) => api(`/repos/${LOGIN}/${r.name}/languages`))),
  ]);

  for (const commit of commits.flat()) {
    if (commit.author?.type === "Bot" || commit.commit.author.name.endsWith("[bot]")) continue;
    const key = new Date(Date.parse(commit.commit.author.date) + WIB).toISOString().slice(0, 7);
    const month = months.find((m) => m.key === key);
    if (month) month.count += 1;
  }

  const bytes = {};
  for (const repo of languages) for (const [name, size] of Object.entries(repo)) bytes[name] = (bytes[name] ?? 0) + size;
  const total = Object.values(bytes).reduce((a, b) => a + b, 0);
  const share = Object.entries(bytes)
    .map(([name, size]) => ({ name, percent: (size / total) * 100 }))
    .sort((a, b) => b.percent - a.percent)
    .slice(0, 6);

  const updated = `${now.getUTCDate()} ${MONTHS[now.getUTCMonth()]} ${now.getUTCFullYear()}`;
  return { months, share, updated, repos: repos.length };
}

function frame(t, height, title, css, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 ${height}" width="800" height="${height}" role="img" aria-label="${esc(title)}">
<title>${esc(title)}</title>
<style>
${css}
@media (prefers-reduced-motion: reduce) { * { animation: none !important; } }
</style>
<rect x=".5" y=".5" width="799" height="${height - 1}" rx="10" fill="${t.bg}" stroke="${t.line}"/>
${body}
</svg>
`;
}

function header(t) {
  const CW = 10.8;
  const X = 76;
  const Y = 176;
  const LH = 44;
  const SIZE = 30;
  const GAP = 18;
  const k = t.muted;
  const s = t.accent;
  // Each line is a list of [text, color, weight] segments, optionally with logos before the closing text.
  const lines = [
    { parts: [["const ", k], ["stack", t.text, 600], [" = {", k]] },
    { parts: [["  backend:", k], ["   [", k]], logos: ["PHP", "Laravel"] },
    { parts: [["  frontend:", k], ["  [", k]], logos: ["TypeScript", "JavaScript", "React", "Next.js", "Vue", "Tailwind CSS"] },
    { parts: [["  animation:", k], [" [", k]], logos: ["Three.js", "Framer Motion", "GSAP"] },
    { parts: [["};", k]] },
  ];
  const projects = ["photobooth di browser", "catatan keuangan harian", "aplikasi pemungutan suara", "pengelola tugas"];

  const segments = (parts, y) => {
    let col = 0;
    return parts
      .map(([text, fill, weight]) => {
        const lead = text.length - text.trimStart().length;
        const body = text.trim();
        const x = X + (col + lead) * CW;
        col += text.length;
        if (!body) return "";
        return `<text x="${x.toFixed(1)}" y="${y}" textLength="${(body.length * CW).toFixed(1)}" fill="${fill}"${weight ? ` font-weight="${weight}"` : ""}>${esc(body)}</text>`;
      })
      .join("");
  };

  const css = [
    ".cover{transform-box:fill-box;transform-origin:100% 50%;transform:scaleX(0)}",
    "@keyframes type{from{transform:scaleX(1)}to{transform:scaleX(0)}}",
    "@keyframes blink{50%{opacity:0}}",
    ".caret{animation:blink 1.1s steps(1) infinite}",
    ".pop,.hop{transform-box:fill-box;transform-origin:50% 50%}",
    "@keyframes pop{from{opacity:0;transform:scale(.3)}70%{transform:scale(1.12)}}",
    "@keyframes hop{0%,8%,100%{transform:none}4%{transform:translateY(-6px)}}",
  ];
  let body = `<text x="32" y="76" font-family="${SANS}" font-size="46" font-weight="700" letter-spacing="-1" fill="${t.text}">Samsul Huda</text>
<text x="34" y="110" font-family="${SANS}" font-size="20" fill="${t.muted}">Web developer</text>
<path d="M32 136H768" stroke="${t.line}"/>
<g font-family="${MONO}" font-size="18">`;

  let delay = 0.3;
  let order = 0;
  lines.forEach(({ parts, logos = [] }, i) => {
    const y = Y + i * LH;
    const chars = parts.reduce((n, [text]) => n + text.length, 0);
    const time = chars * 0.028;
    body += `<text x="46" y="${y}" text-anchor="end" fill="${t.muted}">${i + 1}</text>${segments(parts, y)}`;
    body += `<rect class="cover" x="${X - 2}" y="${y - 20}" width="${(chars * CW + 4).toFixed(1)}" height="27" fill="${t.bg}" style="animation:type ${time.toFixed(2)}s steps(${chars}) ${delay.toFixed(2)}s both"/>`;
    delay += time + 0.08;
    if (!logos.length) return;
    let x = X + chars * CW + 10;
    for (const name of logos) {
      const size = SIZE * (LOGO_SCALE[name] ?? 1);
      body += `<g class="hop" style="animation:hop 7s ease-in-out ${(5 + order * 0.14).toFixed(2)}s infinite"><g class="pop" style="animation:pop .45s ${delay.toFixed(2)}s both">${logo(t, name, x.toFixed(1), (y - 6 - size / 2).toFixed(1), size)}</g></g>`;
      x += size + GAP;
      delay += 0.1;
      order += 1;
    }
    body += `<text x="${(x - GAP + 10).toFixed(1)}" y="${y}" fill="${k}" style="animation:pop .2s ${delay.toFixed(2)}s both">],</text>`;
    delay += 0.12;
  });

  // The last line cycles through project names: type, hold, clear, next.
  const y = Y + lines.length * LH + 4;
  const slot = 4;
  const cycle = slot * projects.length;
  const pct = (sec) => ((sec / cycle) * 100).toFixed(2);
  const call = "build(";
  body += `<text x="46" y="${y}" text-anchor="end" fill="${t.muted}">${lines.length + 1}</text>${segments([[call, t.text, 600]], y)}`;
  projects.forEach((name, i) => {
    const chars = name.length + 4;
    const start = X + call.length * CW;
    const typed = 1.3;
    css.push(
      `@keyframes show${i}{0%{opacity:1}${pct(slot)}%{opacity:0}100%{opacity:0}}`,
      `@keyframes move${i}{0%{transform:translateX(0);animation-timing-function:steps(${chars})}${pct(typed)}%{transform:translateX(${(chars * CW).toFixed(1)}px)}100%{transform:translateX(${(chars * CW).toFixed(1)}px)}}`,
      `.p${i}{opacity:${i === 0 ? 1 : 0};animation:show${i} ${cycle}s steps(1) ${(delay + i * slot).toFixed(2)}s infinite backwards}`,
      `.m${i}{transform:translateX(${(chars * CW).toFixed(1)}px);animation:move${i} ${cycle}s ${(delay + i * slot).toFixed(2)}s infinite backwards}`,
    );
    const col = call.length;
    body += `<g class="p${i}">${segments([[" ".repeat(col), k], [`"${name}"`, s], [");", k]], y)}<g class="m${i}"><rect x="${(start - 1).toFixed(1)}" y="${y - 20}" width="${(chars * CW + 2).toFixed(1)}" height="27" fill="${t.bg}"/><rect class="caret" x="${(start + 1).toFixed(1)}" y="${y - 16}" width="9" height="20" fill="${t.accent}"/></g></g>`;
  });
  // Later names wait hidden until their first turn.
  css.push(...projects.slice(1).map((_, i) => `.p${i + 1}{animation-fill-mode:none}`));
  body += "</g>";
  const names = lines.flatMap((l) => l.logos ?? []).join(", ");
  return frame(t, 430, `Samsul Huda, web developer. ${names}.`, css.join("\n"), body);
}

function commitsChart(t, { months, repos, updated }) {
  const total = months.reduce((n, m) => n + m.count, 0);
  const max = Math.max(...months.map((m) => m.count), 1);
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000].find((v) => max / v <= 4) ?? Math.ceil(max / 4);
  const top = Math.ceil(max / step) * step;
  const base = 264;
  const plot = 150;
  const left = 72;
  const slot = (768 - left) / 12;
  const peak = months.findIndex((m) => m.count === max);
  const css = [
    ".bar{transform-box:fill-box;transform-origin:50% 100%;animation:grow .7s cubic-bezier(.2,.8,.2,1) both}",
    "@keyframes grow{from{transform:scaleY(0)}}",
    ".val{animation:fade .4s 1.3s both}",
    "@keyframes fade{from{opacity:0}}",
  ].join("\n");
  let body = `<g font-family="${SANS}"><text x="32" y="46" font-size="22" font-weight="600" fill="${t.text}">Commit per bulan</text>
<text x="32" y="74" font-size="16" fill="${t.muted}">${total} commit di ${repos} repositori publik, 12 bulan terakhir</text>`;
  for (let v = 0; v <= top; v += step) {
    const y = base - (v / top) * plot;
    body += `<path d="M${left} ${y}H768" stroke="${t.line}"/><text x="${left - 12}" y="${y + 5}" font-size="15" text-anchor="end" fill="${t.muted}">${v}</text>`;
  }
  months.forEach((m, i) => {
    const cx = left + slot * (i + 0.5);
    const h = (m.count / top) * plot;
    const w = 24;
    const r = Math.min(4, h);
    if (h > 0) {
      body += `<path class="bar" style="animation-delay:${(0.2 + i * 0.07).toFixed(2)}s" fill="${t.accent}" d="M${cx - w / 2} ${base}V${base - h + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${base}Z"/>`;
    }
    if (m.count > 0 && (i === peak || i === 11)) {
      body += `<text class="val" x="${cx}" y="${base - h - 8}" font-size="16" font-weight="600" text-anchor="middle" fill="${t.text}" stroke="${t.bg}" stroke-width="6" paint-order="stroke">${m.count}</text>`;
    }
    body += `<text x="${cx}" y="${base + 24}" font-size="15" text-anchor="middle" fill="${t.muted}">${m.label}</text>`;
  });
  body += `<text x="768" y="46" font-size="15" text-anchor="end" fill="${t.muted}">Diperbarui ${updated}</text></g>`;
  const alt = `Commit per bulan: ${months.map((m) => `${m.label} ${m.count}`).join(", ")}.`;
  return frame(t, 310, alt, css, body);
}

function languagesChart(t, { share }) {
  const css = [
    ".bar{transform-box:fill-box;transform-origin:0 50%;animation:grow .9s cubic-bezier(.2,.8,.2,1) both}",
    "@keyframes grow{from{transform:scaleX(0)}}",
  ].join("\n");
  const fmt = (p) => `${p.toFixed(1).replace(".", ",")}%`;
  const max = Math.max(...share.map((l) => l.percent), 1);
  let body = `<g font-family="${SANS}"><text x="32" y="46" font-size="22" font-weight="600" fill="${t.text}">Bahasa yang paling banyak dipakai</text>
<text x="32" y="74" font-size="16" fill="${t.muted}">Berdasarkan ukuran kode di repositori publik</text>`;
  share.forEach((l, i) => {
    const y = 116 + i * 42;
    const w = Math.max((l.percent / max) * 590, 4);
    const size = 26 * (LOGO_SCALE[l.name] ?? 1);
    const label = logo(t, l.name, (49 - size / 2).toFixed(1), (y - size / 2).toFixed(1), size) ?? `<text x="32" y="${y + 5}" font-size="17" fill="${t.text}">${esc(l.name)}</text>`;
    body += `${label}
<path class="bar" style="animation-delay:${(0.2 + i * 0.1).toFixed(1)}s" fill="${t.accent}" d="M88 ${y - 8}h${(w - 4).toFixed(1)}q4 0 4 4v8q0 4 -4 4h${(4 - w).toFixed(1)}Z"/>
<text x="${(88 + w + 12).toFixed(1)}" y="${y + 5}" font-size="16" fill="${t.muted}">${fmt(l.percent)}</text>`;
  });
  body += "</g>";
  const alt = `Bahasa: ${share.map((l) => `${l.name} ${fmt(l.percent)}`).join(", ")}.`;
  return frame(t, 116 + share.length * 42 - 4, alt, css, body);
}

const data = await collect();
await mkdir("assets", { recursive: true });
for (const [name, theme] of Object.entries(THEMES)) {
  await writeFile(`assets/header-${name}.svg`, header(theme));
  await writeFile(`assets/commits-${name}.svg`, commitsChart(theme, data));
  await writeFile(`assets/languages-${name}.svg`, languagesChart(theme, data));
}
console.log(JSON.stringify(data));
