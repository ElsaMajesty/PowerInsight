// 本地语法自检：npm run check
// 逐个用 node --check 解析 src/ 与 App.js，顺便校验 mock JSON 能否解析。
// 不依赖任何第三方包，CI 里也能直接跑。
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');

function walk(dir, out = []) {
  fs.readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  });
  return out;
}

const files = [path.join(root, 'App.js'), ...walk(path.join(root, 'src'))].filter((f) => f.endsWith('.js'));
let failed = 0;

files.forEach((file) => {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
    console.log(`ok   ${path.relative(root, file)}`);
  } catch (e) {
    failed += 1;
    console.error(`FAIL ${path.relative(root, file)}`);
    console.error(String(e.stderr || e.message));
  }
});

walk(path.join(root, 'src', 'mock'))
  .filter((f) => f.endsWith('.json'))
  .forEach((file) => {
    try {
      JSON.parse(fs.readFileSync(file, 'utf8'));
      console.log(`ok   ${path.relative(root, file)}`);
    } catch (e) {
      failed += 1;
      console.error(`FAIL ${path.relative(root, file)}: ${e.message}`);
    }
  });

if (failed) {
  console.error(`\n${failed} 个文件有问题`);
  process.exit(1);
}
console.log(`\n全部通过（${files.length} 个 js）`);
