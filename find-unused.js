// find-unused.js  ->  node find-unused.js          (dry run)
//                     node find-unused.js --move   (moves to _backup, same folder structure)
const fs = require("fs");
const path = require("path");
const ROOT = __dirname;
const MOVE = process.argv.includes("--move");
const SKIP = new Set(["node_modules", ".git", ".expo", "android", "ios", "_backup", "patches"]);
const CODE = [".ts", ".tsx", ".js", ".jsx", ".json"];

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = path.join(dir, e.name);
    e.isDirectory() ? walk(p, out) : out.push(p);
  }
  return out;
}
const all = walk(ROOT);
const rel = (p) => path.relative(ROOT, p).replace(/\\/g, "/");
const read = (p) => { try { return fs.readFileSync(p, "utf8"); } catch { return ""; } };

function resolve(from, spec) {
  let base;
  if (spec.startsWith("@/")) base = path.join(ROOT, "src", spec.slice(2));
  else if (spec.startsWith(".")) base = path.resolve(path.dirname(from), spec);
  else return null;
  const tries = [base, ...CODE.map((e) => base + e), ...CODE.map((e) => path.join(base, "index" + e))];
  return tries.find((t) => fs.existsSync(t) && fs.statSync(t).isFile()) || null;
}

// 1. Reachability from entry points + config roots
const roots = ["App.tsx", "index.js", "babel.config.js", "metro.config.js", "tailwind.config.js",
  "plugins/withNotificationIcons.js"].map((r) => path.join(ROOT, r)).filter(fs.existsSync);
const live = new Set(), queue = [...roots];
const re = /(?:from\s+|import\s*\(?\s*|require\s*\(\s*)["']([^"']+)["']/g;
while (queue.length) {
  const f = queue.pop();
  if (live.has(f)) continue;
  live.add(f);
  if (!/\.(tsx?|jsx?)$/.test(f)) continue;
  let m; const src = read(f); re.lastIndex = 0;
  while ((m = re.exec(src))) { const r = resolve(f, m[1]); if (r && !live.has(r)) queue.push(r); }
}

// 2. Text corpus of live code + app.json + plugins + scripts for asset lookups
const corpusFiles = [...live, path.join(ROOT, "app.json"), ...all.filter((p) => /[\\/](plugins|scripts)[\\/]/.test(p) && /\.(js|ts|tsx)$/.test(p))];
const corpus = corpusFiles.map(read).join("\n");

const unused = [];
for (const f of all) {
  const r = rel(f);
  if (r.startsWith("node_modules") || live.has(f)) continue;
  const ext = path.extname(f).toLowerCase();
  if (r.endsWith(".bak") || r === "ALL-CODE.txt") { unused.push([r, "backup/generated"]); continue; }
  if (/^src\/.*\.(tsx?|jsx?|css)$/.test(r)) { unused.push([r, "never imported"]); continue; }
  if (r.startsWith("assets/")) {
    const name = path.basename(f), dir = path.basename(path.dirname(f));
    if (!corpus.includes(name) && !corpus.includes(`${dir}/`) && !corpus.includes(`'${dir}'`) && !corpus.includes(`"${dir}"`))
      unused.push([r, "asset not referenced"]);
  }
}

console.log(unused.length ? "UNUSED:" : "Nothing unused found.");
unused.forEach(([r, why]) => console.log(`  ${r}   (${why})`));

if (MOVE) {
  for (const [r] of unused) {
    const dest = path.join(ROOT, "_backup", r);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.renameSync(path.join(ROOT, r), dest);
  }
  console.log(`\nMoved ${unused.length} files to _backup/`);
} else console.log("\nDry run. Re-run with --move to apply.");