import fs from 'node:fs';
import path from 'node:path';
import { stripTypeScriptTypes } from 'node:module';

const SRC_DIR = path.resolve('src');
const DIST_DIR = path.resolve('dist');

// Files needed by the Node.js Bot-Hosting.net runner (skip Worker-only index.ts)
const SKIP_FILES = new Set([path.join(SRC_DIR, 'index.ts')]);

function collectTsFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.ts') && !SKIP_FILES.has(full)) {
      results.push(full);
    }
  }
  return results;
}

fs.rmSync(DIST_DIR, { recursive: true, force: true });
fs.mkdirSync(DIST_DIR, { recursive: true });

const files = collectTsFiles(SRC_DIR);
for (const srcFile of files) {
  const rel = path.relative(SRC_DIR, srcFile);
  const outRel = rel.replace(/\.ts$/, '.js');
  const outFile = path.join(DIST_DIR, outRel);

  const source = fs.readFileSync(srcFile, 'utf8');
  let js = stripTypeScriptTypes(source, { mode: 'strip', sourceUrl: srcFile });

  // Rewrite relative .ts import/export specifiers to .js for plain Node ESM
  js = js.replace(/(from\s+['"]\.{1,2}\/[^'"]+?)\.ts(['"])/g, '$1.js$2');
  js = js.replace(/(import\s+['"]\.{1,2}\/[^'"]+?)\.ts(['"])/g, '$1.js$2');

  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, js, 'utf8');
}

console.log(`Built ${files.length} plain JS files into dist/`);
