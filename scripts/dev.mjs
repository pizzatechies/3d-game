// Dev server with rebuild-on-change: http://localhost:8000
import * as esbuild from 'esbuild';

const ctx = await esbuild.context({
  entryPoints: ['src/main.js'],
  bundle: true,
  sourcemap: true,
  format: 'iife',
  outfile: 'build/main.js',
});
await ctx.watch();
const port = Number(process.env.PORT || 8000);
const { hosts } = await ctx.serve({ servedir: '.', port });
console.log(`Gridhaven dev server: http://${hosts[0] === '0.0.0.0' ? 'localhost' : hosts[0]}:${port}`);
