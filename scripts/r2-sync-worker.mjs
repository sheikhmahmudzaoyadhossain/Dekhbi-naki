import { createClient } from '@supabase/supabase-js';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables.');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const GOOGLE_DRIVE_HOSTS = ['drive.google.com', 'docs.google.com'];
const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const MIME_TO_EXT = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'image/avif': 'avif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/ogg': 'ogv',
  'video/quicktime': 'mov',
  'application/x-mpegurl': 'm3u8',
  'application/vnd.apple.mpegurl': 'm3u8',
};

function isGoogleDriveUrl(rawUrl) {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    return GOOGLE_DRIVE_HOSTS.some(
      (domain) => host === domain || host.endsWith(`.${domain}`)
    );
  } catch {
    return false;
  }
}

function isImageLikeUrl(url) {
  const clean = url.toLowerCase().split('?')[0].split('#')[0];
  return /\.(jpg|jpeg|png|webp|gif|avif|bmp)$/i.test(clean) || clean.includes('/thumbnails/');
}

function isExternalMirrorableUrl(rawUrl, r2PublicUrl) {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return false;
  if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) return false;
  if (isGoogleDriveUrl(trimmed)) return false;
  if (r2PublicUrl && trimmed.startsWith(r2PublicUrl)) return false;
  return true;
}

function unescapeUrl(raw) {
  return raw
    .replace(/\\u0026/gi, '&')
    .replace(/\\u003d/gi, '=')
    .replace(/\\u002f/gi, '/')
    .replace(/\\\//g, '/')
    .replace(/&amp;/g, '&')
    .trim();
}

function extractSetCookieHeader(headers) {
  if (typeof headers.getSetCookie === 'function') {
    const list = headers.getSetCookie();
    if (list.length > 0) {
      return list.map((c) => c.split(';')[0]).join('; ');
    }
  }
  const single = headers.get('set-cookie');
  if (!single) return '';
  return single
    .split(/,(?=[^;]+?=)/)
    .map((c) => c.split(';')[0].trim())
    .filter(Boolean)
    .join('; ');
}

function extractBloggerVideoUrl(html) {
  const configMatch = html.match(/VIDEO_CONFIG\s*=\s*(\{[\s\S]*?\})\s*;?\s*(?:<\/script>|$)/i);
  if (configMatch?.[1]) {
    try {
      const config = JSON.parse(configMatch[1]);
      if (Array.isArray(config.streams) && config.streams.length > 0) {
        const sorted = [...config.streams]
          .filter((s) => typeof s.play_url === 'string' && s.play_url.length > 0)
          .sort((a, b) => (b.format_id ?? 0) - (a.format_id ?? 0));
        if (sorted[0]?.play_url) {
          return unescapeUrl(sorted[0].play_url);
        }
      }
    } catch {
      // Continue to modern WIZ/HTML-entity extraction
    }
  }

  const decoded = html.replace(/&quot;/g, '"');
  const rawMatches = [
    ...decoded.matchAll(
      /https?:\\?\/\\?\/[^"'\s<>]*?googlevideo\.com\\?\/videoplayback[^"'\s<>]*/gi
    ),
  ].map((m) => unescapeUrl(m[0]));

  if (rawMatches.length > 0) {
    const mp4Candidates = rawMatches.filter((u) =>
      /[?&]itag=(?:22|37|59|18)\b/.test(u)
    );
    const pool = mp4Candidates.length > 0 ? mp4Candidates : rawMatches;
    const preferHd = pool.find((u) => /[?&]itag=22\b/.test(u));
    return preferHd ?? pool[0];
  }

  const playUrlMatch = decoded.match(/"play_url"\s*:\s*"([^"]+)"/i);
  if (playUrlMatch?.[1]) {
    return unescapeUrl(playUrlMatch[1]);
  }

  return null;
}

function extractGenericHtml5VideoUrl(html, baseUrl) {
  const decoded = html.replace(/&quot;/g, '"');
  const candidates = [];

  const tagRegex = /<(?:video|source)\b[^>]*?\bsrc=["']([^"']+)["']/gi;
  let match;
  while ((match = tagRegex.exec(decoded)) !== null) {
    if (match[1]) candidates.push(match[1]);
  }

  const directRegex = /https?:\/\/[^"'\s<>\\]+\.(?:mp4|webm|mov)(?:\?[^"'\s<>\\]*)?/gi;
  while ((match = directRegex.exec(decoded)) !== null) {
    if (match[0]) candidates.push(match[0]);
  }

  for (const raw of candidates) {
    try {
      const resolved = new URL(unescapeUrl(raw), baseUrl).toString();
      if (resolved.startsWith('http://') || resolved.startsWith('https://')) {
        return resolved;
      }
    } catch {
      // Ignore invalid URL
    }
  }

  return null;
}

function inferExtension(contentType, rawUrl, folder) {
  if (contentType) {
    const mime = contentType.split(';')[0].trim().toLowerCase();
    if (MIME_TO_EXT[mime]) return MIME_TO_EXT[mime];
  }
  try {
    const pathname = new URL(rawUrl).pathname;
    const lastSeg = pathname.split('/').pop() || '';
    const extMatch = lastSeg.match(/\.([a-zA-Z0-9]{2,5})$/);
    if (extMatch?.[1]) return extMatch[1].toLowerCase();
  } catch {
    // Ignore
  }
  return folder === 'videos' ? 'mp4' : 'jpg';
}

async function fetchAndUploadToR2(url, folder, r2Client, bucket, basePublicUrl) {
  const parsedTarget = new URL(url);
  const isBlogger = parsedTarget.hostname.toLowerCase().includes('blogger.com');

  const upstream = await fetch(parsedTarget.toString(), {
    method: 'GET',
    redirect: 'follow',
    headers: {
      'User-Agent': BROWSER_USER_AGENT,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
      Referer: isBlogger ? 'https://www.blogger.com/' : parsedTarget.origin,
    },
  });

  if (!upstream.ok) {
    throw new Error(`${upstream.status} ${upstream.statusText} on ${url}`);
  }

  const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
  let finalRes = upstream;

  if (contentType.includes('text/html')) {
    const cookieHeader = extractSetCookieHeader(upstream.headers);
    const html = await upstream.text();
    const extractedUrl =
      extractBloggerVideoUrl(html) ||
      extractGenericHtml5VideoUrl(html, parsedTarget.toString());

    if (!extractedUrl) {
      throw new Error(`422 No extractable video stream found on ${url}`);
    }

    const mediaHeaders = {
      'User-Agent': BROWSER_USER_AGENT,
      Accept: '*/*',
      'Accept-Language': 'en-US,en;q=0.9',
      Referer: isBlogger ? 'https://www.blogger.com/' : parsedTarget.origin,
    };
    if (cookieHeader) {
      mediaHeaders.Cookie = cookieHeader;
    }

    const mediaRes = await fetch(extractedUrl, {
      method: 'GET',
      redirect: 'follow',
      headers: mediaHeaders,
    });

    if (!mediaRes.ok) {
      throw new Error(`${mediaRes.status} ${mediaRes.statusText} on extracted stream for ${url}`);
    }

    const mediaType = (mediaRes.headers.get('content-type') || '').toLowerCase();
    if (mediaType.includes('text/html')) {
      throw new Error(`422 Extracted stream returned HTML on ${url}`);
    }

    finalRes = mediaRes;
  }

  const finalContentType = finalRes.headers.get('content-type');
  const isImage = Boolean(finalContentType?.toLowerCase().startsWith('image/'));
  const effectiveFolder = isImage ? 'thumbnails' : folder;
  const ext = inferExtension(finalContentType, url, effectiveFolder);
  const fileKey = `${effectiveFolder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const body = new Uint8Array(await finalRes.arrayBuffer());

  await r2Client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: fileKey,
      Body: body,
      ContentType: finalContentType || (effectiveFolder === 'videos' ? 'video/mp4' : 'image/jpeg'),
    })
  );

  return `${basePublicUrl}/${fileKey}`;
}

async function run() {
  // 1. Check latest r2_sync_jobs row
  const { data: job, error: jobErr } = await supabase
    .from('r2_sync_jobs')
    .select('*')
    .order('started_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (jobErr) {
    console.error('Failed to query r2_sync_jobs:', jobErr.message);
    process.exit(1);
  }

  if (!job || job.status !== 'running') {
    console.log(`No active running sync job (latest status: ${job?.status ?? 'none'}). Exiting cleanly.`);
    process.exit(0);
  }

  // 2. Read r2_settings
  const { data: r2, error: r2Err } = await supabase
    .from('r2_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  if (
    r2Err ||
    !r2 ||
    !r2.enabled ||
    !r2.account_id?.trim() ||
    !r2.access_key_id?.trim() ||
    !r2.secret_access_key?.trim() ||
    !r2.bucket_name?.trim() ||
    !r2.public_url?.trim()
  ) {
    await supabase
      .from('r2_sync_jobs')
      .update({
        status: 'failed',
        last_error: 'R2 is disabled or credentials are incomplete.',
        updated_at: new Date().toISOString(),
      })
      .eq('id', job.id);
    console.error('R2 is disabled or credentials are incomplete.');
    process.exit(1);
  }

  const basePublicUrl = r2.public_url.trim().replace(/\/$/, '');
  const r2Client = new S3Client({
    region: 'auto',
    endpoint: `https://${r2.account_id.trim()}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: r2.access_key_id.trim(),
      secretAccessKey: r2.secret_access_key.trim(),
    },
  });
  const bucket = r2.bucket_name.trim();

  // 3. Fetch all pending media
  const [{ data: vids }, { data: subs }] = await Promise.all([
    supabase.from('videos').select('id, thumbnail_url'),
    supabase.from('sub_videos').select('id, video_url, thumbnail_url'),
  ]);

  const tasks = [];
  for (const v of vids ?? []) {
    if (isExternalMirrorableUrl(v.thumbnail_url, basePublicUrl)) {
      tasks.push({
        table: 'videos',
        id: v.id,
        column: 'thumbnail_url',
        url: v.thumbnail_url,
        folder: 'thumbnails',
      });
    }
  }

  for (const s of subs ?? []) {
    if (isExternalMirrorableUrl(s.video_url, basePublicUrl)) {
      tasks.push({
        table: 'sub_videos',
        id: s.id,
        column: 'video_url',
        url: s.video_url,
        folder: isImageLikeUrl(s.video_url) ? 'thumbnails' : 'videos',
      });
    }
    if (s.thumbnail_url && isExternalMirrorableUrl(s.thumbnail_url, basePublicUrl)) {
      tasks.push({
        table: 'sub_videos',
        id: s.id,
        column: 'thumbnail_url',
        url: s.thumbnail_url,
        folder: 'thumbnails',
      });
    }
  }

  if (tasks.length === 0) {
    await supabase
      .from('r2_sync_jobs')
      .update({
        status: 'completed',
        updated_at: new Date().toISOString(),
      })
      .eq('id', job.id);
    console.log('No pending items remaining. Marked job as completed.');
    process.exit(0);
  }

  console.log(`Found ${tasks.length} pending items for job ${job.id}.`);
  let synced = job.synced_count || 0;
  let failed = job.failed_count || 0;
  let lastError = job.last_error || null;
  const BATCH_SIZE = 2;

  for (let i = 0; i < tasks.length; i += BATCH_SIZE) {
    // Re-check status before each batch
    const { data: freshJob } = await supabase
      .from('r2_sync_jobs')
      .select('status')
      .eq('id', job.id)
      .maybeSingle();

    if (!freshJob || freshJob.status !== 'running') {
      console.log(`Job status changed to ${freshJob?.status ?? 'unknown'}. Stopping worker.`);
      process.exit(0);
    }

    const batch = tasks.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map(async (task) => {
        try {
          const newUrl = await fetchAndUploadToR2(
            task.url,
            task.folder,
            r2Client,
            bucket,
            basePublicUrl
          );

          const updatePayload = { [task.column]: newUrl };
          if (
            task.table === 'sub_videos' &&
            task.column === 'video_url' &&
            !isImageLikeUrl(newUrl)
          ) {
            updatePayload.video_type = 'direct';
          }

          const { error: updateErr } = await supabase
            .from(task.table)
            .update(updatePayload)
            .eq('id', task.id);

          if (updateErr) {
            throw new Error(`DB update failed: ${updateErr.message}`);
          }

          synced += 1;
          console.log(`[SYNCED] ${task.table}:${task.id} -> ${newUrl}`);
        } catch (err) {
          failed += 1;
          lastError = err instanceof Error ? err.message : String(err);
          console.warn(`[FAILED] ${task.table}:${task.id} -> ${lastError}`);
        }

        await supabase
          .from('r2_sync_jobs')
          .update({
            synced_count: synced,
            failed_count: failed,
            last_error: lastError,
            updated_at: new Date().toISOString(),
          })
          .eq('id', job.id);
      })
    );
  }

  await supabase
    .from('r2_sync_jobs')
    .update({
      status: 'completed',
      synced_count: synced,
      failed_count: failed,
      last_error: lastError,
      updated_at: new Date().toISOString(),
    })
    .eq('id', job.id);

  console.log(`Job ${job.id} completed. Synced=${synced}, Failed=${failed}`);
}

run().catch((err) => {
  console.error('Worker fatal error:', err);
  process.exit(1);
});
