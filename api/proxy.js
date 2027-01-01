const { Readable } = require('stream');

// Inoltra solo API Xtream e liste M3U (non i flussi video)
module.exports = async (req, res) => {
  try {
    const url = new URL(req.query.url);
    const allowed = /^https?:$/.test(url.protocol)
      && !/^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[)/.test(url.hostname)
      && /(player_api\.php|get\.php|\.m3u8?)$/i.test(url.pathname);
    if (!allowed) return res.status(400).send('URL non consentito');
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20000) });
    res.status(r.status);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    Readable.fromWeb(r.body).pipe(res);
  } catch (e) {
    res.status(502).send('Server non raggiungibile');
  }
};
