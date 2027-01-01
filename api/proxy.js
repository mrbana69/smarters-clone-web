export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(204).end();

  const target = req.query.url;
  if (!target) return res.status(400).send('URL mancante');

  try {
    const headers = {
      'User-Agent': 'IPTVSmartersPlayer',
      'Accept': '*/*'
    };
    if (req.headers.range) headers.Range = req.headers.range;

    let currentUrl = target;
    let upstream;

    // Segue manualmente fino a 5 redirect 301/302/307/308
    for (let i = 0; i < 5; i++) {
      upstream = await fetch(currentUrl, { headers, redirect: 'manual' });
      const loc = upstream.headers.get('location');
      if (upstream.status >= 300 && upstream.status < 400 && loc) {
        currentUrl = new URL(loc, currentUrl).href;
        continue;
      }
      break;
    }

    const contentType = upstream.headers.get('content-type') || '';

    if (!upstream.ok) {
      return res.status(upstream.status).send(`Errore upstream HTTP ${upstream.status} su ${currentUrl}`);
    }

    // Se è un manifest HLS (.m3u8), riscrivi ogni riga dei chunk .ts
    if (currentUrl.includes('.m3u8') || target.includes('.m3u8') || contentType.includes('mpegurl')) {
      const text = await upstream.text();
      if (!text.trim()) {
        return res.status(502).send(`Manifest vuoto (0 byte) ricevuto da ${currentUrl}`);
      }

      const base = new URL(currentUrl);
      const rewritten = text
        .split(/\r?\n/)
        .map(line => {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('#')) return line;
          try {
            const absUrl = new URL(trimmed, base).href;
            return `/api/proxy?url=${encodeURIComponent(absUrl)}`;
          } catch {
            return line;
          }
        })
        .join('\n');

      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
      return res.status(200).send(rewritten);
    }

    // Altrimenti inoltra lo stream binario (segmenti .ts, API Xtream, MP4)
    if (contentType) res.setHeader('Content-Type', contentType);
    if (upstream.headers.get('content-range')) {
      res.setHeader('Content-Range', upstream.headers.get('content-range'));
    }
    if (upstream.headers.get('content-length')) {
      res.setHeader('Content-Length', upstream.headers.get('content-length'));
    }

    res.status(upstream.status);
    const buffer = Buffer.from(await upstream.arrayBuffer());
    return res.send(buffer);
  } catch (err) {
    return res.status(502).send('Errore proxy: ' + err.message);
  }
}
