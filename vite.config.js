export default {
  base: './', // relative paths let the built game run from any folder
  worker: { format: 'es' },
  resolve: { alias: { fs: '/src/engine/empty.js', path: '/src/engine/empty.js', crypto: '/src/engine/empty.js' } }, // sql.js names these for Node only
};
