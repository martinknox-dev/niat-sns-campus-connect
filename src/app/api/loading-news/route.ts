import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const revalidate = 1800; // Cache real-world news digest for 30 minutes

type NewsTopic = 'tech' | 'sports' | 'world' | 'science';

interface FeedSource {
  topic: NewsTopic;
  label: string;
  sourceName: string;
  url: string;
}

const NEWS_FEEDS: FeedSource[] = [
  {
    topic: 'tech',
    label: 'Tech News',
    sourceName: 'BBC Tech',
    url: 'https://feeds.bbci.co.uk/news/technology/rss.xml',
  },
  {
    topic: 'tech',
    label: 'Tech News',
    sourceName: 'Hacker News',
    url: 'https://hnrss.org/frontpage?points=150',
  },
  {
    topic: 'sports',
    label: 'Sports',
    sourceName: 'BBC Sport',
    url: 'https://feeds.bbci.co.uk/sport/rss.xml',
  },
  {
    topic: 'world',
    label: 'World News',
    sourceName: 'BBC World',
    url: 'https://feeds.bbci.co.uk/news/world/rss.xml',
  },
  {
    topic: 'science',
    label: 'Science',
    sourceName: 'BBC Science',
    url: 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml',
  },
];

function decodeSafeCodePoint(code: number): string {
  if (!Number.isInteger(code) || code < 0x20 || code === 0x7f || code > 0x10ffff) {
    return ' ';
  }
  return String.fromCodePoint(code);
}

function stripXmlEntities(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => decodeSafeCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, num: string) => decodeSafeCodePoint(Number.parseInt(num, 10)))
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseRssHeadlines(xml: string, feed: FeedSource, limit = 4) {
  const items: Array<{ id: string; category: string; content: string; authorSource: string }> = [];
  const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];

  for (let i = 0; i < itemMatches.length && items.length < limit; i++) {
    const titleMatch = itemMatches[i].match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    if (!titleMatch?.[1]) continue;
    const cleanTitle = stripXmlEntities(titleMatch[1]);
    if (cleanTitle.length < 12 || cleanTitle.length > 105) continue;

    items.push({
      id: `rss-${feed.topic}-${feed.sourceName.toLowerCase().replace(/\s+/g, '-')}-${i}`,
      category: feed.label,
      content: cleanTitle,
      authorSource: feed.sourceName,
    });
  }

  return items;
}

async function fetchFeedSafe(feed: FeedSource) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(feed.url, {
      signal: controller.signal,
      next: { revalidate: 1800 },
      headers: { Accept: 'application/rss+xml, application/xml, text/xml' },
    });
    if (!res.ok) return [];
    const text = await res.text();
    return parseRssHeadlines(text, feed, 4);
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ enabled: false, topics: [], items: [] }, { status: 401 });
    }

    const { data: config } = await supabase
      .from('loading_feed_config')
      .select('enable_world_news, news_topics')
      .eq('id', true)
      .maybeSingle();

    const enabled = config?.enable_world_news ?? true;
    const topics = (config?.news_topics || ['tech', 'sports']).filter((t): t is NewsTopic =>
      ['tech', 'sports', 'world', 'science'].includes(t)
    );

    if (!enabled || topics.length === 0) {
      return NextResponse.json({ enabled: false, topics, items: [] });
    }

    const selectedFeeds = NEWS_FEEDS.filter((f) => topics.includes(f.topic));
    const settled = await Promise.all(selectedFeeds.map((f) => fetchFeedSafe(f)));
    const merged = settled.flat();

    return NextResponse.json(
      { enabled: true, topics, items: merged },
      { headers: { 'Cache-Control': 'private, max-age=300, stale-while-revalidate=1800' } }
    );
  } catch {
    return NextResponse.json({ enabled: false, topics: [], items: [] });
  }
}
