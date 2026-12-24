import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'SARGOW_');
  const proxy = {
    '/api/v1': {
      target: env.SARGOW_API_TARGET || 'http://localhost:3000',
      changeOrigin: true,
      ws: true,
    },
  };
  return {
    base: './',
    server: { port: 5175, strictPort: true, proxy },
    preview: { port: 4175, strictPort: true, proxy },
  };
});
