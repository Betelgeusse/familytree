// En docker compose el API vive en http://api:3000; fuera de docker, en localhost.
export default {
  '/api': {
    target: process.env.API_PROXY_TARGET ?? 'http://localhost:3000',
    secure: false,
    changeOrigin: false,
    xfwd: true,
  },
};
