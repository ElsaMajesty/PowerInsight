// 本地语法自检：npm run check
// 用 @babel/parser 以 JSX 模式解析 App.js 与 src/**/*.js（node --check 不认 JSX），
// 再校验 mock JSON 能否解析。没装依赖时给出一句安装提示而不是一堆报错。
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');

let parser;
try {
  // eslint-disable-next-line global-require, import/no-unresolved
  parser = require('@babel/parser');
} catch (e) {
  console.error('缺少 @babel/parser，请先执行： npm i --no-save @babel/parser');
  process.exit(2);
}

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  fs.readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules') return;
      walk(full, out);
    } else {
      out.push(full);
    }
  });
  return out;
}

const files = [path.join(root, 'App.js'), ...walk(path.join(root, 'src'))].filter((f) =>
  f.endsWith('.js'),
);

let failed = 0;

files.forEach((file) => {
  const code = fs.readFileSync(file, 'utf8');
  try {
    parser.parse(code, { sourceType: 'module', plugins: ['jsx'] });
    console.log(`ok   ${path.relative(root, file)}`);
  } catch (e) {
    failed += 1;
    console.error(`FAIL ${path.relative(root, file)}: ${e.message}`);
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