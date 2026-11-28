// Deterministic check of the entry routes of the web.
//
// The entrance of the app (/login, /admin/login, /register, /forgot-password,
// /reset-password, /verify-email) must hang from the AuthLayout, and the shop
// (/, /catalog, /cart, /checkout, /orders, /two-factor, /nope) must hang from
// the PublicLayout. The panel (/admin/orders, /admin/profile) hangs from the
// StaffRoute group.
//
// The web has no test runner, so this plain Node script is the check: it
// reads the real tree of routes of `src/router.tsx`, resolves every address
// with `matchRoutes` and fails (exit code 1) when an address lands on a
// layout that is not its own.
//
// The router is TypeScript with JSX, so it is transpiled with the
// `typescript` package that the web already has in devDependencies
// (`ts.transpileModule`, jsx: 'react-jsx', module: 'ESNext') and every
// import is stubbed: the pages and the layouts are replaced by their own
// name, so the tree of routes can be evaluated without mounting React.
//
// Usage:
//   node scripts/check-entry-routes.mjs [path/to/router.tsx]
//
// The optional argument points to another router file (the default is
// `src/router.tsx` of the web package), so the same check can run against
// another version of the router without touching the repository.

import { readFileSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import ts from 'typescript';
import { matchRoutes } from 'react-router-dom';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PACKAGE_ROOT = resolve(__dirname, '..');
const DEFAULT_ROUTER = resolve(PACKAGE_ROOT, 'src', 'router.tsx');

// The addresses and the layout each one must land on ------------------------

const EXPECTED = [
  // The entrance: its own layout, with no header nor footer of the shop.
  { path: '/login', layout: 'AuthLayout' },
  { path: '/admin/login', layout: 'AuthLayout' },
  { path: '/register', layout: 'AuthLayout' },
  { path: '/forgot-password', layout: 'AuthLayout' },
  { path: '/reset-password', layout: 'AuthLayout' },
  { path: '/verify-email', layout: 'AuthLayout' },
  // The shop: the public layout.
  { path: '/', layout: 'PublicLayout' },
  { path: '/catalog', layout: 'PublicLayout' },
  { path: '/cart', layout: 'PublicLayout' },
  { path: '/checkout', layout: 'PublicLayout' },
  { path: '/orders', layout: 'PublicLayout' },
  { path: '/two-factor', layout: 'PublicLayout' },
  { path: '/nope', layout: 'PublicLayout' },
  // The panel: the group of the staff route.
  { path: '/admin/orders', layout: 'StaffRoute' },
  { path: '/admin/categories', layout: 'StaffRoute' },
  { path: '/admin/profile', layout: 'StaffRoute' },
];

// Transpile and stub --------------------------------------------------------

const nameOf = (type) =>
  typeof type === 'string' ? type : (type && type.name) || 'Unknown';

// The stub of the JSX runtime: it keeps the name of the component and the
// children, so the element of a group can be read without rendering it.
const JSX_STUB = `
const __nameOf = (type) => (typeof type === 'string' ? type : (type && type.name) || 'Unknown');
const __jsx = (type, props) => ({ __element: true, type: __nameOf(type), props: props || {} });
const __jsxs = __jsx;
const __Fragment = 'Fragment';
`;

/**
 * Removes every import of the transpiled module and replaces it with a stub:
 * the named imports become their own name, so `<AuthLayout />` keeps saying
 * which layout it is.
 */
function stubImports(code) {
  const out = [];
  let last = 0;
  const importRe = /import\s+([^;]*?)\s+from\s+(['"])([^'"]+)\2\s*;?/g;
  let match;

  while ((match = importRe.exec(code)) !== null) {
    const clause = match[1].trim();
    const specifier = match[3];
    out.push(code.slice(last, match.index));
    out.push(stubFor(clause, specifier));
    last = match.index + match[0].length;
  }
  out.push(code.slice(last));

  // Side-effect imports (`import 'x';`) are simply dropped.
  return out.join('').replace(/import\s+['"][^'"]+['"]\s*;?/g, '');
}

function stubFor(clause, specifier) {
  const names = [];
  const namespaceMatch = clause.match(/\*\s+as\s+([\w$]+)/);
  if (namespaceMatch) names.push(namespaceMatch[1]);

  const bracesMatch = clause.match(/\{([^}]*)\}/);
  if (bracesMatch) {
    for (const part of bracesMatch[1].split(',')) {
      const piece = part.trim();
      if (!piece) continue;
      const aliased = piece.split(/\s+as\s+/);
      names.push((aliased[1] || aliased[0]).trim());
    }
  }

  const defaultMatch = clause.match(/^([\w$]+)\s*(,|$)/);
  if (defaultMatch && !clause.startsWith('{') && !clause.startsWith('*')) {
    names.push(defaultMatch[1]);
  }

  const unique = [...new Set(names)];
  if (unique.length === 0) return '';

  if (specifier === 'react-router-dom') {
    return unique
      .map((name) =>
        name === 'createBrowserRouter'
          ? 'const createBrowserRouter = (routes) => routes;'
          : `const ${name} = '${name}';`
      )
      .join('\n');
  }

  if (specifier === 'react/jsx-runtime' || specifier === 'react/jsx-dev-runtime') {
    return unique
      .map((name) => {
        if (/^_?jsx$/.test(name) || /^_?jsxs$/.test(name)) return `const ${name} = __jsx;`;
        if (/^_?Fragment$/.test(name)) return `const ${name} = __Fragment;`;
        return `const ${name} = '${name}';`;
      })
      .join('\n');
  }

  if (specifier === 'react') {
    return unique.map((name) => `const ${name} = '${name}';`).join('\n');
  }

  // Pages, layouts and any other module of the app: the name is the stub.
  return unique.map((name) => `const ${name} = '${name}';`).join('\n');
}

/**
 * Reads the tree of routes of a router file without mounting React.
 */
export function loadRoutes(routerFile) {
  const source = readFileSync(routerFile, 'utf8');

  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      isolatedModules: true,
    },
    fileName: routerFile,
  });

  let code = transpiled.outputText;
  code = stubImports(code);
  code = code.replace(/^export\s+default\s+/gm, 'const __default = ');
  code = code.replace(/^export\s+/gm, '');

  const factory = new Function(
    `${JSX_STUB}\n${code}\n;return typeof router !== 'undefined' ? router : __default;`
  );

  const routes = factory();
  if (!Array.isArray(routes)) {
    throw new Error(`the router file does not export an array of routes: ${routerFile}`);
  }
  return routes;
}

// Reading the layout of an address ------------------------------------------

/**
 * The chain of components of an element, from the outermost one: the group of
 * the panel is `StaffRoute>AdminLayout`.
 */
function elementChain(element) {
  if (!element || element.__element !== true) return null;
  let chain = element.type;
  let child = element.props ? element.props.children : undefined;
  if (Array.isArray(child)) child = child.find((one) => one && one.__element);
  if (child && child.__element === true) chain += `>${elementChain(child)}`;
  return chain;
}

/**
 * The layout of the group that resolves an address: the name of the outermost
 * component of the element of the group.
 */
function layoutOf(routes, path) {
  const matches = matchRoutes(routes, path);
  if (!matches || matches.length === 0) return { chain: null, layout: null };

  // The group is the match whose route has children.
  const groups = matches.filter((one) => Array.isArray(one.route.children));
  const group = groups.length > 0 ? groups[groups.length - 1] : matches[matches.length - 1];

  const chain = elementChain(group.route.element);
  if (!chain) return { chain: null, layout: null };
  return { chain, layout: chain.split('>')[0] };
}

// Main ----------------------------------------------------------------------

function main() {
  const argument = process.argv[2];
  const routerFile = argument
    ? isAbsolute(argument)
      ? argument
      : resolve(process.cwd(), argument)
    : DEFAULT_ROUTER;

  console.log(`check-entry-routes: reading ${routerFile}`);

  let routes;
  try {
    routes = loadRoutes(routerFile);
  } catch (error) {
    console.error(`check-entry-routes: cannot read the routes: ${error.message}`);
    process.exit(1);
  }

  const failures = [];

  for (const { path, layout } of EXPECTED) {
    const { chain, layout: obtained } = layoutOf(routes, path);
    const ok = obtained === layout;
    const detail = chain ? ` element=${chain}` : '';
    console.log(
      `${ok ? 'OK  ' : 'FAIL'} ${path.padEnd(18)} expected=${layout.padEnd(13)} obtained=${
        obtained ?? '(none)'
      }${detail}`
    );
    if (!ok) failures.push({ path, expected: layout, obtained, chain });
  }

  console.log('');
  console.log(
    `check-entry-routes: ${EXPECTED.length - failures.length}/${EXPECTED.length} addresses land on the expected layout`
  );

  if (failures.length > 0) {
    console.log('');
    console.log('check-entry-routes: differences:');
    for (const failure of failures) {
      console.log(
        `  ${failure.path}: expected ${failure.expected}, obtained ${failure.obtained ?? '(none)'}`
      );
    }
    process.exit(1);
  }
}

main();
