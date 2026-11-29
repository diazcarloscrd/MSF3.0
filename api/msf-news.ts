import type { IncomingMessage, ServerResponse } from 'node:http';

interface ParsedItem {
  id: string;
  title: string;
  link: string;
  publishedAt: string | null;
  source: string;
  category: 'Emergencias' | 'Argentina' | 'Salud & Crisis' | 'Institucional';
}

const MSF_RSS_URL =
  'https://news.google.com/rss/search?q=site:msf.org.ar&hl=es-419&gl=AR&ceid=AR:es-419';

function decodeEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanTitle(rawTitle: string): string {
  return decodeEntities(rawTitle)
    .replace(/\s*[-–—|]\s*Médicos Sin Fronteras(?:\s+Argentina)?\s*$/i, '')
    .trim();
}

function classify(title: string): ParsedItem['category'] {
  const lower = title.toLowerCase();
  if (
    /argentina|buenos aires|córdoba|cordoba|rosario|mendoza|muestra|charla|campaña|colaborador/.test(
      lower
    )
  ) {
    return 'Argentina';
  }
  if (
    /gaza|sudán|sudan|ucrania|terremoto|conflicto|guerra|bombardeo|emergencia|desplazad|refugiad|haití|haiti|congo|yemen|siria|líbano|libano|venezuela|inundaci/.test(
      lower
    )
  ) {
    return 'Emergencias';
  }
  if (
    /vacuna|dengue|cólera|colera|sarampión|sarampion|malaria|salud|hospital|clínica|clinica|desnutrici|materno|pediatr|epidem|virus|medic/.test(
      lower
    )
  ) {
    return 'Salud & Crisis';
  }
  return 'Institucional';
}

function extractTag(block: string, tag: string): string {
  const regex = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const match = regex.exec(block);
  return match?.[1] ?? '';
}

function parseXml(xml: string, limit = 15): ParsedItem[] {
  const itemRegex = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  const items: ParsedItem[] = [];
  const seen = new Set<string>();

  let match: RegExpExecArray | null;
  while ((match = itemRegex.exec(xml)) !== null) {
    const block = match[1];
    const title = cleanTitle(extractTag(block, 'title'));
    const link = decodeEntities(extractTag(block, 'link'));
    const pubDateRaw = decodeEntities(extractTag(block, 'pubDate'));
    const source = decodeEntities(extractTag(block, 'source')) || 'Médicos Sin Fronteras Argentina';

    if (!title || !link) continue;
    const key = title.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    let publishedAt: string | null = null;
    if (pubDateRaw) {
      const d = new Date(pubDateRaw);
      if (!Number.isNaN(d.getTime())) {
        publishedAt = d.toISOString();
      }
    }

    items.push({
      id: `${items.length}-${key.slice(0, 32)}`,
      title,
      link,
      publishedAt,
      source,
      category: classify(title),
    });
  }

  items.sort((a, b) => {
    const ta = a.publishedAt ? Date.parse(a.publishedAt) : 0;
    const tb = b.publishedAt ? Date.parse(b.publishedAt) : 0;
    return tb - ta;
  });

  return items.slice(0, limit);
}

async function fetchRssWithRetry(): Promise<Response | null> {
  const headers = {
    'User-Agent': 'MSF-Argentina-Jornada-App/3.3',
    Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
  };

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(MSF_RSS_URL, { headers });
      if (response.ok) return response;
    } catch {
      // Reintentar una vez ante error transitorio de red / cold start
    }
    if (attempt === 0) {
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
  }
  return null;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Método no permitido' }));
    return;
  }

  try {
    const response = await fetchRssWithRetry();

    if (!response) {
      res.statusCode = 502;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'No se pudo obtener el feed oficial de MSF.' }));
      return;
    }

    const xml = await response.text();
    const items = parseXml(xml, 15);

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=3600');
    res.end(
      JSON.stringify({
        items,
        fetchedAt: new Date().toISOString(),
        source: 'msf.org.ar',
      })
    );
  } catch {
    res.statusCode = 502;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Error de red consultando noticias de MSF.' }));
  }
}
