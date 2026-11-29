// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import {
  cleanMsfTitle,
  classifyMsfNews,
  loadCachedMsfNews,
  parseMsfRssXml,
  saveCachedMsfNews,
} from './msfNews';

describe('msfNews parser & cache', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('limpia sufijos de MSF, decodifica entidades, clasifica y ordena de más nueva a más vieja', () => {
    const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0">
        <channel>
          <item>
            <title>Un mes del terremoto en Venezuela - Médicos Sin Fronteras Argentina</title>
            <link>https://news.google.com/rss/articles/a1</link>
            <pubDate>Fri, 24 Jul 2026 07:00:00 GMT</pubDate>
            <source url="https://www.msf.org.ar">Médicos Sin Fronteras Argentina</source>
          </item>
          <item>
            <title><![CDATA[Así fue la muestra &laquo;Ideales que curan&raquo; en Buenos Aires - Médicos Sin Fronteras Argentina]]></title>
            <link>https://news.google.com/rss/articles/a2</link>
            <pubDate>Mon, 02 Nov 2026 08:00:00 GMT</pubDate>
            <source url="https://www.msf.org.ar">Médicos Sin Fronteras Argentina</source>
          </item>
          <item>
            <title>Campaña de vacunación contra el sarampión &amp; dengue - Médicos Sin Fronteras</title>
            <link>https://news.google.com/rss/articles/a3</link>
            <pubDate>Tue, 01 Sep 2026 10:00:00 GMT</pubDate>
            <source url="https://www.msf.org.ar">Médicos Sin Fronteras Argentina</source>
          </item>
        </channel>
      </rss>`;

    const items = parseMsfRssXml(sampleXml, 10);
    expect(items).toHaveLength(3);

    // Orden descendente por fecha (Nov -> Sep -> Jul)
    expect(items[0].title).toContain('Buenos Aires');
    expect(items[0].title).not.toContain('Médicos Sin Fronteras Argentina');
    expect(items[0].category).toBe('Argentina');

    expect(items[1].title).toBe('Campaña de vacunación contra el sarampión & dengue');
    expect(items[1].category).toBe('Argentina'); // "Campaña" en Argentina

    expect(items[2].title).toBe('Un mes del terremoto en Venezuela');
    expect(items[2].category).toBe('Emergencias');
  });

  it('clasifica correctamente títulos de salud y limpia sufijos variados', () => {
    expect(cleanMsfTitle('Crisis en Gaza – Médicos Sin Fronteras Argentina')).toBe('Crisis en Gaza');
    expect(classifyMsfNews('Crisis en Gaza')).toBe('Emergencias');
    expect(classifyMsfNews('Brote de cólera y falta de vacunas')).toBe('Salud & Crisis');
    expect(classifyMsfNews('Balance anual y transparencia')).toBe('Institucional');
  });

  it('guarda y recupera caché local offline de noticias', () => {
    expect(loadCachedMsfNews()).toBeNull();
    saveCachedMsfNews({
      fetchedAt: '2026-11-29T20:00:00.000Z',
      items: [
        {
          id: '0-test',
          title: 'Nota de prueba',
          link: 'https://www.msf.org.ar/',
          publishedAt: '2026-11-29T18:00:00.000Z',
          source: 'Médicos Sin Fronteras Argentina',
          category: 'Argentina',
        },
      ],
    });
    const loaded = loadCachedMsfNews();
    expect(loaded?.items).toHaveLength(1);
    expect(loaded?.items[0].title).toBe('Nota de prueba');
  });
});
