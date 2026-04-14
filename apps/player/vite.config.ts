import { defineConfig } from 'vite';

function collectAllowedHosts() {
  const hosts = new Set([
    'localhost',
    '127.0.0.1',
    'app.example.com',
    'api.example.com',
    'player.example.com',
    'media.example.com',
    'example.com',
    'www.example.com',
  ]);
  const domain = process.env.APP_DOMAIN?.trim().toLowerCase();
  if (domain) {
    hosts.add(domain);
    hosts.add(`app.${domain}`);
    hosts.add(`api.${domain}`);
    hosts.add(`player.${domain}`);
    hosts.add(`media.${domain}`);
    hosts.add(`www.${domain}`);
  }

  for (const raw of [process.env.WEB_PUBLIC_URL, process.env.API_PUBLIC_URL, process.env.PLAYER_PUBLIC_URL, process.env.MEDIA_PUBLIC_URL]) {
    if (!raw) {
      continue;
    }
    try {
      hosts.add(new URL(raw).hostname.toLowerCase());
    } catch {
      continue;
    }
  }

  return Array.from(hosts);
}

const allowedHosts = collectAllowedHosts();

export default defineConfig({
  server: {
    host: '0.0.0.0',
    port: 3001,
    allowedHosts,
  },
  preview: {
    host: '0.0.0.0',
    port: 3001,
    allowedHosts,
  },
});
