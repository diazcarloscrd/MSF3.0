export type MsfNewsCategory = 'Emergencias' | 'Argentina' | 'Salud & Crisis' | 'Institucional';

export interface MsfNewsItem {
  id: string;
  title: string;
  link: string;
  publishedAt: string | null;
  source: string;
  category: MsfNewsCategory;
}

export interface MsfNewsCachePayload {
  items: MsfNewsItem[];
  fetchedAt: string;
}

const MSF_NEWS_CACHE_KEY = 'msf_news_cache_v1';

export function decodeHtmlEntities(input: string): string {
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

export function cleanMsfTitle(rawTitle: string): string {
  return decodeHtmlEntities(rawTitle)
    .replace(/\s*[-–—|]\s*Médicos Sin Fronteras(?:\s+Argentina)?\s*$/i, '')
    .trim();
}

export function classifyMsfNews(title: string): MsfNewsCategory {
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

export function parseMsfRssXml(xml: string, limit = 15): MsfNewsItem[] {
  const itemRegex = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  const items: MsfNewsItem[] = [];
  const seenTitles = new Set<string>();

  let match: RegExpExecArray | null;
  while ((match = itemRegex.exec(xml)) !== null) {
    const block = match[1];
    const title = cleanMsfTitle(extractTag(block, 'title'));
    const link = decodeHtmlEntities(extractTag(block, 'link'));
    const pubDateRaw = decodeHtmlEntities(extractTag(block, 'pubDate'));
    const sourceRaw = decodeHtmlEntities(extractTag(block, 'source')) || 'Médicos Sin Fronteras Argentina';

    if (!title || !link) continue;
    const dedupKey = title.toLowerCase();
    if (seenTitles.has(dedupKey)) continue;
    seenTitles.add(dedupKey);

    let publishedAt: string | null = null;
    if (pubDateRaw) {
      const parsedDate = new Date(pubDateRaw);
      if (!Number.isNaN(parsedDate.getTime())) {
        publishedAt = parsedDate.toISOString();
      }
    }

    items.push({
      id: `${items.length}-${dedupKey.slice(0, 32)}`,
      title,
      link,
      publishedAt,
      source: sourceRaw,
      category: classifyMsfNews(title),
    });
  }

  items.sort((a, b) => {
    const ta = a.publishedAt ? Date.parse(a.publishedAt) : 0;
    const tb = b.publishedAt ? Date.parse(b.publishedAt) : 0;
    return tb - ta;
  });

  return items.slice(0, limit);
}

export function loadCachedMsfNews(): MsfNewsCachePayload | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(MSF_NEWS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MsfNewsCachePayload;
    if (!parsed || !Array.isArray(parsed.items)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveCachedMsfNews(payload: MsfNewsCachePayload): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(MSF_NEWS_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignorar cuota llena de localStorage
  }
}

export interface SpeechBlock {
  id: string;
  step: string;
  title: string;
  summary: string;
  example: string;
}

export interface ObjectionTip {
  id: string;
  objection: string;
  response: string;
}

export const MSF_CORE_FACTS: Array<{ label: string; value: string; detail: string }> = [
  {
    label: 'Independencia financiera',
    value: '+90 % fondos privados',
    detail: 'Más del 90 % proviene de socios y donantes particulares: no dependemos de gobiernos ni partidos políticos.',
  },
  {
    label: 'Presencia global',
    value: '+70 países',
    detail: 'Equipos médicos y logísticos asistiendo en conflictos armados, epidemias, desastres naturales y exclusión sanitaria.',
  },
  {
    label: 'Reconocimiento',
    value: 'Premio Nobel de la Paz',
    detail: 'Organización médico-humanitaria internacional (1999) guiada por ética médica, neutralidad e imparcialidad.',
  },
];

export const SPEECH_STRUCTURE: SpeechBlock[] = [
  {
    id: 'paso-1',
    step: '1. Apertura',
    title: 'Conexión humana y cercanía (10 seg)',
    summary: 'Rompé el hielo con una sonrisa, contacto visual y una pregunta simple sin sonar robótico.',
    example:
      '«Hola, ¿cómo estás? ¿Tenés un minutito? Estamos hoy acá representando a Médicos Sin Fronteras para contarte en qué emergencias estamos trabajando ahora mismo.»',
  },
  {
    id: 'paso-2',
    step: '2. Sensibilización',
    title: 'Una emergencia concreta de hoy',
    summary: 'Usá una noticia real de la pestaña Noticias MSF para bajar la misión a personas reales y urgentes.',
    example:
      '«Hoy nuestros equipos están atendiendo familias desplazadas y chicos sin acceso a hospitales. Llegamos donde casi nadie más llega porque somos independientes.»',
  },
  {
    id: 'paso-3',
    step: '3. Propuesta',
    title: 'Aporte mensual previsible',
    summary: 'Explicá por qué un aporte mensual pequeño vale más que una donación aislada y sugerí $ 12.000, $ 15.000 o $ 18.000.',
    example:
      '«Lo que permite salir en menos de 48 horas ante una emergencia es el aporte mensual de socios como vos. Hoy la mayoría se suma con $ 12.000, $ 15.000 o $ 18.000 por mes, y podés modificarlo o darlo de baja cuando quieras.»',
  },
];

export const OBJECTION_RESPONSES: ObjectionTip[] = [
  {
    id: 'obj-plata',
    objection: '«¿Cómo sé que la plata llega realmente a la gente?»',
    response:
      'MSF publica sus balances auditados todos los años en msf.org.ar y más del 80 % de los recursos se destina directamente a la misión médico-humanitaria en terreno.',
  },
  {
    id: 'obj-unica',
    objection: '«Prefiero colaborar una sola vez y no comprometerme todos los meses»',
    response:
      'El aporte mensual es lo que nos permite tener medicamentos y equipos listos antes de que estalle una crisis; igual no tiene permanencia mínima y lo podés pausar o cancelar con un llamado o mail cuando quieras.',
  },
  {
    id: 'obj-ahora-no',
    objection: '«Está difícil la situación económica ahora»',
    response:
      'Se entiende totalmente, por eso el aporte es flexible y arrancamos desde $ 7.000 mensuales (menos que un café por semana). Lo importante es sumar constancia dentro de lo que a vos te quede cómodo.',
  },
  {
    id: 'obj-tarjeta',
    objection: '«Me da desconfianza pasar los datos de la tarjeta en la calle»',
    response:
      'Es súper lógico cuidarse: nunca tocamos ni sacamos foto a tu tarjeta, la carga va por sistema oficial encriptado de MSF, te llega confirmación oficial por mail y podés verificar nuestra credencial en msf.org.ar.',
  },
];
