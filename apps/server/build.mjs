// Сборка сервера: внутренние пакеты (@echamps/*) собираются в бандл,
// внешние зависимости из node_modules остаются внешними.
import { build } from 'esbuild';

const keepExternal = {
  name: 'external-node-modules',
  setup(b) {
    b.onResolve({ filter: /^[^./]/ }, (args) => {
      if (args.path.startsWith('@echamps/')) return undefined;
      return { path: args.path, external: true };
    });
  },
};

await build({
  entryPoints: { index: 'src/index.ts', 'setup-bots': 'src/scripts/setup-bots.ts' },
  outdir: 'dist',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  sourcemap: true,
  plugins: [keepExternal],
  logLevel: 'info',
});
