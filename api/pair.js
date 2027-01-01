// Store in memoria (valido per test / singola istanza; in produzione su Vercel usa Vercel KV / Upstash Redis)
const store = globalThis.__tvPairStore || (globalThis.__tvPairStore = new Map());

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();

  const code = String(req.query.code || req.body?.code || '').replace(/\D/g, '').slice(0, 6);
  if (code.length < 4) return res.status(400).json({ error: 'Codice non valido' });

  if (req.method === 'POST') {
    const profiles = Array.isArray(req.body?.profiles) ? req.body.profiles : [];
    store.set(code, { profiles, updatedAt: Date.now() });
    return res.status(200).json({ ok: true, count: profiles.length });
  }

  if (req.method === 'GET') {
    const entry = store.get(code);
    if (!entry) return res.status(404).json({ error: 'Nessun profilo trovato per il codice ' + code });
    return res.status(200).json(entry);
  }

  return res.status(405).end();
}
