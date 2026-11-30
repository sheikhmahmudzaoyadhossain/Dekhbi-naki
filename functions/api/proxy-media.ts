const GOOGLE_DRIVE_HOSTS = ['drive.google.com', 'docs.google.com'];

const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function isGoogleDriveUrl(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return GOOGLE_DRIVE_HOSTS.some(
    (domain) => lower === domain || lower.endsWith(`.${domain}`)
  );
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function unescapeUrl(raw: string): string {
  return raw
    .replace(/\\u0026/gi, '&')
    .replace(/\\u003d/gi, '=')
    .replace(/\\u002f/gi, '/')
    .replace(/\\\//g, '/')
    .replace(/&amp;/g, '&')
    .trim();
}

function extractBloggerVideoUrl(html: string): string | null {
  // 1. Try parsing VIDEO_CONFIG = {...}
  const configMatch = html.match(/VIDEO_CONFIG\s*=\s*(\{[\s\S]*?\})\s*;?\s*(?:<\/script>|$)/i);
  if (configMatch?.[1]) {
    try {
      const config = JSON.parse(configMatch[1]) as {
        streams?: Array<{ play_url?: string; format_id?: number }>;
      };
      if (Array.isArray(config.streams) && config.streams.length > 0) {
        // Prefer highest format_id (usually 22 = 720p MP4, 18 = 360p MP4)
        const sorted = [...config.streams]
          .filter((s) => typeof s.play_url === 'string' && s.play_url.length > 0)
          .sort((a, b) => (b.format_id ?? 0) - (a.format_id ?? 0));
        if (sorted[0]?.play_url) {
          return unescapeUrl(sorted[0].play_url);
        }
      }
    } catch {
      // Fallback to regex extraction below
    }
  }

  // 2. Fallback: extract play_url or googlevideo.com/videoplayback directly
  const playUrlMatch = html.match(/"play_url"\s*:\s*"([^"]+)"/i);
  if (playUrlMatch?.[1]) {
    return unescapeUrl(playUrlMatch[1]);
  }

  const googleVideoMatch = html.match(
    /https?:\\?\/\\?\/[^"'\s<>]*googlevideo\.com\\?\/videoplayback[^"'\s<>]*/i
  );
  if (googleVideoMatch?.[0]) {
    return unescapeUrl(googleVideoMatch[0]);
  }

  return null;
}

function extractGenericHtml5VideoUrl(html: string, baseUrl: string): string | null {
  const candidates: string[] = [];

  // <source src="..."> or <video src="...">
  const tagRegex = /<(?:video|source)\b[^>]*?\bsrc=["']([^"']+)["']/gi;
  let match: RegExpExecArray | null;
  while ((match = tagRegex.exec(html)) !== null) {
    if (match[1]) candidates.push(match[1]);
  }

  // Direct .mp4 / .webm / .mov URLs anywhere in HTML/scripts
  const directRegex = /https?:\/\/[^"'\s<>\\]+\.(?:mp4|webm|mov)(?:\?[^"'\s<>\\]*)?/gi;
  while ((match = directRegex.exec(html)) !== null) {
    if (match[0]) candidates.push(match[0]);
  }

  for (const raw of candidates) {
    try {
      const resolved = new URL(unescapeUrl(raw), baseUrl).toString();
      if (resolved.startsWith('http://') || resolved.startsWith('https://')) {
        return resolved;
      }
    } catch {
      // Ignore invalid URL candidate
    }
  }

  return null;
}

function streamUpstreamResponse(upstream: Response, fallbackContentType?: string): Response {
  const headers = new Headers(CORS_HEADERS);
  const contentType = upstream.headers.get('content-type') || fallbackContentType;
  if (contentType) {
    headers.set('Content-Type', contentType);
  }
  const contentLength = upstream.headers.get('content-length');
  if (contentLength) {
    headers.set('Content-Length', contentLength);
  }

  return new Response(upstream.body, {
    status: 200,
    headers,
  });
}

export async function onRequest(context: { request: Request }): Promise<Response> {
  const { request } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (request.method !== 'GET') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  const reqUrl = new URL(request.url);
  const targetParam = reqUrl.searchParams.get('url')?.trim();

  if (!targetParam) {
    return new Response(JSON.stringify({ error: 'Missing url parameter' }), {
      status: 400,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  let parsedTarget: URL;
  try {
    parsedTarget = new URL(targetParam);
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid URL' }), {
      status: 400,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  if (parsedTarget.protocol !== 'http:' && parsedTarget.protocol !== 'https:') {
    return new Response(JSON.stringify({ error: 'Only HTTP/HTTPS URLs are allowed' }), {
      status: 400,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  if (isGoogleDriveUrl(parsedTarget.hostname)) {
    return new Response(JSON.stringify({ error: 'Google Drive URLs are not proxied' }), {
      status: 400,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  try {
    const upstream = await fetch(parsedTarget.toString(), {
      method: 'GET',
      redirect: 'follow',
      headers: {
        'User-Agent': BROWSER_USER_AGENT,
        Accept: '*/*',
      },
    });

    if (!upstream.ok || !upstream.body) {
      return new Response(
        JSON.stringify({ error: `Upstream returned ${upstream.status}` }),
        {
          status: upstream.status || 502,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        }
      );
    }

    const contentType = (upstream.headers.get('content-type') || '').toLowerCase();

    // Direct media stream (image/*, video/*, application/octet-stream)
    if (
      contentType.startsWith('image/') ||
      contentType.startsWith('video/') ||
      contentType.includes('application/octet-stream')
    ) {
      return streamUpstreamResponse(upstream);
    }

    // HTML embed page -> attempt Blogger or generic HTML5 video extraction
    if (contentType.includes('text/html')) {
      const html = await upstream.text();
      const extractedUrl =
        extractBloggerVideoUrl(html) ||
        extractGenericHtml5VideoUrl(html, parsedTarget.toString());

      if (!extractedUrl) {
        return new Response(
          JSON.stringify({ error: 'No extractable video stream found' }),
          {
            status: 422,
            headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
          }
        );
      }

      const mediaRes = await fetch(extractedUrl, {
        method: 'GET',
        redirect: 'follow',
        headers: {
          'User-Agent': BROWSER_USER_AGENT,
          Referer: parsedTarget.origin,
          Accept: '*/*',
        },
      });

      if (!mediaRes.ok || !mediaRes.body) {
        return new Response(
          JSON.stringify({ error: `Extracted stream returned ${mediaRes.status}` }),
          {
            status: mediaRes.status || 502,
            headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
          }
        );
      }

      const mediaType = (mediaRes.headers.get('content-type') || '').toLowerCase();
      if (mediaType.includes('text/html')) {
        return new Response(
          JSON.stringify({ error: 'No extractable video stream found' }),
          {
            status: 422,
            headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
          }
        );
      }

      return streamUpstreamResponse(mediaRes, 'video/mp4');
    }

    // Other non-HTML binary responses
    return streamUpstreamResponse(upstream);
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : 'Failed to fetch remote media',
      }),
      {
        status: 502,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      }
    );
  }
}
