const fs = require('fs');
const path = require('path');

// The built-in dx.bi plugin is the one at the repository root
const pluginSrc = path.join(__dirname, '..', 'dxbi.plugin.js');
fs.mkdirSync(path.join(__dirname, 'static'), { recursive: true });
fs.copyFileSync(pluginSrc, path.join(__dirname, 'static', 'dxbi.plugin.js'));
console.log(`Copied: ${pluginSrc} to static/dxbi.plugin.js`);
if (process.argv.includes('--plugin-only')) process.exit(0);

// Copy .html and .js files from src/components/** to dist/components/**
function copyFiles(srcDir, destDir) {
    if (!fs.existsSync(destDir)) {
        fs.mkdirSync(destDir, { recursive: true });
    }
    
    const items = fs.readdirSync(srcDir);
    
    items.forEach(item => {
        const srcPath = path.join(srcDir, item);
        const destPath = path.join(destDir, item);
        
        const stat = fs.statSync(srcPath);
        
        if (stat.isDirectory()) {
            copyFiles(srcPath, destPath);
        } else if (stat.isFile() && !srcPath.endsWith('.ts')) {
            fs.copyFileSync(srcPath, destPath);
            console.log(`Copied: ${srcPath} to ${destPath}`);
        }
    });
}

// Copy the 'version' file from the root directory
const versionFileSrc = path.join(__dirname, 'version');
const versionFileDest = path.join(__dirname, 'dist', 'version');

if (fs.existsSync(versionFileSrc)) {
    fs.copyFileSync(versionFileSrc, versionFileDest);
    console.log(`Copied: ${versionFileSrc} to ${versionFileDest}`);
} else {
    console.log('No version file found in the root directory.');
}

const srcDir = 'src/components';
const destDir = 'dist/components';

copyFiles(srcDir, destDir);

// Every template in one file (utils/templateCache.ts)
const templates = {};
for (const dir of fs.readdirSync(srcDir)) {
    for (const f of fs.readdirSync(path.join(srcDir, dir)).filter((n) => n.endsWith('.html'))) {
        templates[path.basename(f, '.html')] = fs.readFileSync(path.join(srcDir, dir, f), 'utf8');
    }
}
fs.writeFileSync(path.join(destDir, 'templates.json'), JSON.stringify(templates));

// The preload as one file: a sandboxed preload can only require these, not its own modules.
// Anything else it would need stops the build here instead of the app when it starts.
const SANDBOX_MODULES = new Set(['electron', 'events', 'timers', 'url']);
const modules = new Map();
(function add(file) {
    if (modules.has(file)) return;
    modules.set(file, ''); // (two files that require each other)
    const code = fs.readFileSync(file, 'utf8');
    if (file.endsWith('.json')) return modules.set(file, `module.exports = ${code};`);
    modules.set(file, code.replace(/^\/\/# sourceMappingURL=.*$/m, '').replace(/\brequire\("([^"]+)"\)/g, (all, id) => {
        if (SANDBOX_MODULES.has(id)) return all;
        const base = path.resolve(path.dirname(file), id);
        const found = id.startsWith('.') && [base, `${base}.js`, path.join(base, 'index.js')].find((p) => fs.existsSync(p) && fs.statSync(p).isFile());
        if (!found) throw new Error(`${path.relative('dist', file)} needs "${id}", which a sandboxed preload can't load`);
        add(found);
        return `__load(${JSON.stringify(path.relative('dist', found).split(path.sep).join('/'))})`;
    }));
})(path.resolve('dist/preload/index.js'));
const bundle = [...modules].map(([file, code]) => `${JSON.stringify(path.relative('dist', file).split(path.sep).join('/'))}: function (module, exports) {\n${code}\n}`);
fs.writeFileSync('dist/preload.js', `const __cache = {};
function __load(id) {
    if (!__cache[id]) { const m = __cache[id] = { exports: {} }; __files[id](m, m.exports); }
    return __cache[id].exports;
}
const __files = {
${bundle.join(',\n')}
};
__load("preload/index.js");
`);
console.log(`Bundled the preload: ${modules.size} files in dist/preload.js`);
