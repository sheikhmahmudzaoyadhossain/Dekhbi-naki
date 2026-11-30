interface Env {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
}

interface VideoMetaRow {
  id: string;
  title: string;
  thumbnail_url: string;
  slug: string;
}

const DEFAULT_SUPABASE_URL = 'https://davrukfrgzfymxbcvdql.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRhdnJ1a2ZyZ3pmeW14YmN2ZHFsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU5NzE0MTMsImV4cCI6MjExMTU0NzQxM30.HvCaLUFTvib8lttMxiETcJqGtTmdQ9g8UFfPS4bKn2c';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function normalizeImageUrl(rawUrl: string | null | undefined): string {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('http://')) {
    return `https://${trimmed.slice('http://'.length)}`;
  }
  return trimmed;
}

function extractVideoLookup(url: URL): { value: string; forceSlug: boolean } | null {
  const path = url.pathname.replace(/\/+$/, '') || '/';

  if (path.startsWith('/v/')) {
    const id = decodeURIComponent(path.slice('/v/'.length)).split('/')[0]?.trim();
    return id ? { value: id, forceSlug: false } : null;
  }

  if (path.startsWith('/video/')) {
    const slug = decodeURIComponent(path.slice('/video/'.length)).split('/')[0]?.trim();
    return slug ? { value: slug, forceSlug: true } : null;
  }

  if (path === '/') {
    const vParam = url.searchParams.get('v')?.trim();
    if (vParam) {
      return { value: vParam, forceSlug: false };
    }
  }

  return null;
}

export const onRequest: PagesFunction<Env> = async (context) => {
  const url = new URL(context.request.url);
  const lookup = extractVideoLookup(url);

  if (!lookup) {
    return context.next();
  }

  const response = await context.next();
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('text/html')) {
    return response;
  }

  const supabaseUrl = (
    context.env.VITE_SUPABASE_URL ||
    context.env.SUPABASE_URL ||
    DEFAULT_SUPABASE_URL
  ).replace(/\/+$/, '');

  const supabaseKey =
    context.env.VITE_SUPABASE_ANON_KEY ||
    context.env.SUPABASE_ANON_KEY ||
    DEFAULT_SUPABASE_ANON_KEY;

  const isUuid = !lookup.forceSlug && UUID_RE.test(lookup.value);
  const filterParam = isUuid
    ? `id=eq.${encodeURIComponent(lookup.value)}`
    : `slug=eq.${encodeURIComponent(lookup.value)}`;

  const apiUrl = `${supabaseUrl}/rest/v1/videos?${filterParam}&is_published=eq.true&select=id,title,thumbnail_url,slug&limit=1`;

  let video: VideoMetaRow | null = null;
  try {
    const res = await fetch(apiUrl, {
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
        Accept: 'application/json',
      },
    });
    if (res.ok) {
      const rows = (await res.json()) as VideoMetaRow[];
      if (Array.isArray(rows) && rows.length > 0) {
        video = rows[0];
      }
    }
  } catch {
    return response;
  }

  if (!video) {
    return response;
  }

  const imageUrl = escapeAttr(normalizeImageUrl(video.thumbnail_url));

  const metaTags = [
    imageUrl ? `<meta property="og:image" content="${imageUrl}" />` : '',
    imageUrl ? `<meta property="og:image:width" content="1280" />` : '',
    imageUrl ? `<meta property="og:image:height" content="720" />` : '',
    `<meta name="twitter:card" content="summary_large_image" />`,
    imageUrl ? `<meta name="twitter:image" content="${imageUrl}" />` : '',
  ]
    .filter(Boolean)
    .join('\n    ');

  const rewriter = new HTMLRewriter()
    .on('title', {
      element(el) {
        el.setInnerContent('');
      },
    })
    .on('meta[property^="og:"]', {
      element(el) {
        el.remove();
      },
    })
    .on('meta[name^="twitter:"]', {
      element(el) {
        el.remove();
      },
    })
    .on('meta[name="description"]', {
      element(el) {
        el.remove();
      },
    })
    .on('head', {
      element(el) {
        el.append(`\n    ${metaTags}\n  `, { html: true });
      },
    });

  return rewriter.transform(response);
};
