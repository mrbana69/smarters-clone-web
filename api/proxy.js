export default async function handler(req, res) {
  const target = req.query.url;
  if (!target) {
    return res.status(400).send('Missing ?url=');
  }

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    let currentUrl = target;
    let upstream = null;

    // Segue i redirect 302 mantenendo User-Agent VLC
    for (let i = 0; i < 5; i++) {
      upstream = await fetch(currentUrl, {
        headers: { 'User-Agent': 'VLC/3.0.18', 'Accept': '*/*' },
        redirect: 'manual',
      });
      if (upstream.status >= 300 && upstream.status < 400) {
        const loc = upstream.headers.get('location');
        if (!loc) break;
        currentUrl = new URL(loc, currentUrl).toString();
        continue;
      }
      break;
    }

    const ct = upstream.headers.get('content-type') || '';
    const isM3u8 = /mpegurl/i.test(ct) || /\.m3u8(\?|$)/i.test(currentUrl);

    if (upstream.ok && isM3u8) {
      const text = await upstream.text();
      const wrap = (u) => `/api/proxy?url=${encodeURIComponent(new URL(u, currentUrl).toString())}`;
      const rewritten = text
        .split('\n')
        .map((line) => {
          const t = line.trim();
          if (!t) return line;
          if (t.startsWith('#')) return line.replace(/URI="([^"]+)"/g, (_, uri) => `URI="${wrap(uri)}"`);
          return wrap(t);
        })
        .join('\n');

      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
      return res.status(200).send(rewritten);
    }

    res.setHeader('Content-Type', ct || 'application/octet-stream');
    const buf = Buffer.from(await upstream.arrayBuffer());
    return res.status(upstream.status).send(buf);
  } catch (e) {
    return res.status(502).send(e.message);
  }
}
