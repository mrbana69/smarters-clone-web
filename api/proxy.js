export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(204).end();

  const target = req.query.url;
  if (!target) return res.status(400).send('URL mancante');

  try {
    const headers = {
      'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
    };
    if (req.headers.range) headers.Range = req.headers.range;

    const upstream = await fetch(target, { headers, redirect: 'follow' });
    const finalUrl = upstream.url || target;
    const contentType = upstream.headers.get('content-type') || '';

    // Se è un manifest HLS (.m3u8), riscrivi ogni riga dei chunk .ts per farli passare da /api/proxy
    if (finalUrl.includes('.m3u8') || target.includes('.m3u8') || contentType.includes('mpegurl')) {
      const text = await upstream.text();
      const base = new URL(finalUrl);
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
