// Comprobación determinista del destino de una sesión que termina.
//
// El comprador deslogueado vuelve a la web pública (el catálogo); el equipo
// del negocio vuelve a la puerta (el login) con el aviso; el visitante que
// nunca tuvo sesión vuelve a la puerta, sin aviso.
//
// El web no tiene runner de tests, así que esto es un script Node plano: lee
// la regla real de `src/lib/auth.ts` y el store real de `src/store/auth.ts`,
// los carga con `typescript` (que el web ya tiene en devDependencies) y
// comprueba que la regla dé lo mismo en todas partes, que el store guarde lo
// que la regla necesita, y que el copy no tenga voseo.
//
// Uso:
//   node scripts/check-session-destination.mjs [ruta/a/auth.ts]
//
// El argumento opcional apunta a otra copia de la regla, para correr la misma
// comprobación contra otra versión sin tocar el repositorio.

import { readFileSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import ts from 'typescript';
import { create } from 'zustand';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PACKAGE_ROOT = resolve(__dirname, '..');
const DEFAULT_AUTH = resolve(PACKAGE_ROOT, 'src', 'lib', 'auth.ts');

// The stub of the JSX runtime: it keeps the name of the component, so the
// imports of the modules that are not the rule can be evaluated.
const JSX_STUB = `
const __nameOf = (type) => (typeof type === 'string' ? type : (type && type.name) || 'Unknown');
const __jsx = (type, props) => ({ __element: true, type: __nameOf(type), props: props || {} });
const __jsxs = __jsx;
const __Fragment = 'Fragment';
`;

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
  if (defaultMatch && !clause.startsWith('{')) {
    names.push(defaultMatch[1]);
  }

  const unique = [...new Set(names)].filter(Boolean);
  if (unique.length === 0) return '';

  // The store is built with the real `create` of zustand.
  if (specifier === 'zustand') return 'const create = __create;';

  return unique.map((name) => `const ${name} = '${name}';`).join('\n');
}

/**
 * Reads a module of the app without mounting React.
 */
export function loadModule(file, extraGlobals = '') {
  const source = readFileSync(file, 'utf8');

  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      isolatedModules: true,
    },
    fileName: file,
  });

  let code = stubImports(transpiled.outputText);
  code = code.replace(/^export\s+default\s+/gm, 'const __default = ');
  code = code.replace(/^export\s+\{[^}]*\};?$/gm, '');
  code = code.replace(/^export\s+/gm, '');

  const names = [
    'sessionEndedDestination',
    'SESSION_EXPIRED_MESSAGE',
    'SESSION_CLOSED_MESSAGE',
    'useAuth',
  ];
  const returned = names
    .map((name) => `${name}: typeof ${name} !== 'undefined' ? ${name} : undefined`)
    .join(', ');

  return new Function(
    '__create',
    `${JSX_STUB}\n${extraGlobals}\n${code}\n;return { ${returned} };`,
  )(create);
}

const failures = [];

function check(ok, label, detail) {
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${label}${ok || !detail ? '' : ` (${detail})`}`);
  if (!ok) failures.push(label);
}

const sameState = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

function main() {
  const argument = process.argv[2];
  const authFile = argument
    ? isAbsolute(argument)
      ? argument
      : resolve(process.cwd(), argument)
    : DEFAULT_AUTH;

  console.log(`check-session-destination: reading ${authFile}`);

  let mod;
  try {
    mod = loadModule(authFile, '');
  } catch (error) {
    console.error(`check-session-destination: cannot read the rule: ${error.message}`);
    process.exit(1);
  }

  const { sessionEndedDestination, SESSION_EXPIRED_MESSAGE, SESSION_CLOSED_MESSAGE } = mod;

  if (typeof sessionEndedDestination !== 'function') {
    console.error('check-session-destination: `sessionEndedDestination` is not exported');
    process.exit(1);
  }

  // The rule: the buyer goes to the shop, the team to the door, and the
  // visitor who never signed in to the door as well.
  const cases = [
    { role: 'BUYER', reason: 'expired', to: '/catalog', state: { sessionClosed: true } },
    { role: 'BUYER', reason: 'closed', to: '/catalog', state: null },
    { role: 'OWNER', reason: 'expired', to: '/login', state: { message: SESSION_EXPIRED_MESSAGE } },
    { role: 'OWNER', reason: 'closed', to: '/login', state: null },
    { role: 'EMPLOYEE', reason: 'expired', to: '/login', state: { message: SESSION_EXPIRED_MESSAGE } },
    { role: 'EMPLOYEE', reason: 'closed', to: '/login', state: null },
    { role: null, reason: 'expired', to: '/login', state: null },
    { role: null, reason: 'closed', to: '/login', state: null },
  ];

  for (const { role, reason, to, state } of cases) {
    const obtained = sessionEndedDestination(role, reason);
    const ok = obtained.to === to && sameState(obtained.state, state);
    check(
      ok,
      `role=${String(role).padEnd(8)} reason=${reason.padEnd(7)} -> ${to}`,
      ok ? '' : `obtained ${obtained.to} ${JSON.stringify(obtained.state ?? null)}`,
    );
  }

  const byDefault = sessionEndedDestination('BUYER');
  check(
    byDefault.to === '/catalog' && sameState(byDefault.state, { sessionClosed: true }),
    'the default reason is the expired one',
  );

  // Every place that sends the person somewhere uses the rule.
  const callSites = [
    'src/components/layout/public-layout.tsx',
    'src/components/layout/admin-layout.tsx',
    'src/components/layout/auth-layout.tsx',
    'src/components/protected-route.tsx',
    'src/components/staff-route.tsx',
    'src/hooks/use-auth.ts',
  ];
  for (const relative of callSites) {
    let source = '';
    try {
      source = readFileSync(resolve(PACKAGE_ROOT, relative), 'utf8');
    } catch {
      check(false, `${relative} exists`);
      continue;
    }
    const usesTheRule = source.includes('sessionEndedDestination');
    const hardcoded =
      /navigate\(\s*['"]\/login['"]/.test(source) || /<Navigate\s+to=["']\/login["']/.test(source);
    check(
      usesTheRule && !hardcoded,
      `${relative} decides with sessionEndedDestination`,
      !usesTheRule ? 'the function is not used' : hardcoded ? 'it hardcodes /login' : '',
    );
  }

  // The store keeps what the rule needs: the role of the session that ended
  // and how it ended.
  let store = null;
  try {
    store = loadModule(resolve(PACKAGE_ROOT, 'src', 'store', 'auth.ts'), '');
  } catch (error) {
    console.error(`check-session-destination: cannot read the store: ${error.message}`);
  }
  if (store && store.useAuth) {
    const state = store.useAuth.getState();
    state.setContext({ user: { role: 'BUYER' }, business: null, permissions: {} });
    check(
      store.useAuth.getState().expiredRole === null &&
        store.useAuth.getState().expiredReason === null,
      'a new session cleans the ended session',
    );

    state.expireSession();
    check(
      store.useAuth.getState().expiredRole === 'BUYER',
      'the role of the session that ended is kept',
    );
    check(store.useAuth.getState().expired === true, 'the expiry is marked');
    check(
      store.useAuth.getState().expiredReason === 'expired',
      'the expiry is marked as fallen on its own',
    );

    state.acknowledgeExpiry();
    check(
      store.useAuth.getState().expired === false &&
        store.useAuth.getState().expiredRole === 'BUYER',
      'the acknowledgement does not throw the role away',
    );

    state.setContext({ user: { role: 'BUYER' }, business: null, permissions: {} });
    state.endSession();
    check(
      store.useAuth.getState().expiredRole === 'BUYER',
      'an explicit logout keeps the role that decides the destination',
    );
    check(
      store.useAuth.getState().expiredReason === 'closed',
      'an explicit logout is marked as closed on purpose',
    );

    state.setContext({ user: { role: 'BUYER' }, business: null, permissions: {} });
    state.expireSession();
    state.setContext({ user: { role: 'BUYER' }, business: null, permissions: {} });
    check(
      store.useAuth.getState().expiredRole === null,
      'a new session cleans the role of the ended one',
    );
  }

  // The copy of the app is Spanish without voseo.
  const voseo = /\b(Podés|podés|querés|tenés|entrás|comprás|hacés|vos)\b/;
  for (const [name, message] of [
    ['SESSION_EXPIRED_MESSAGE', SESSION_EXPIRED_MESSAGE],
    ['SESSION_CLOSED_MESSAGE', SESSION_CLOSED_MESSAGE],
  ]) {
    check(
      typeof message === 'string' && message.length > 0 && !voseo.test(message),
      `${name} is Spanish without voseo`,
      typeof message === 'string' ? message : 'the message is missing',
    );
  }

  console.log('');
  console.log(
    `check-session-destination: ${failures.length === 0 ? 'the rule is the same everywhere' : `${failures.length} difference(s)`}`,
  );
  if (failures.length > 0) {
    for (const failure of failures) console.log(`  ${failure}`);
    process.exit(1);
  }
}

main();
