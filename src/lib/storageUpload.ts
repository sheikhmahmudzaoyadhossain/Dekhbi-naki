import {
  DeleteObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { supabase } from './supabase';
import type { R2Settings } from '../types/database';

export type UploadFolder = 'thumbnails' | 'videos' | 'logos';

interface ConfiguredR2 {
  bucket: string;
  basePublicUrl: string;
  client: S3Client;
}

const GOOGLE_DRIVE_HOSTS = ['drive.google.com', 'docs.google.com'];

const MIME_TO_EXT: Record<string, string> = {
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

function isGoogleDriveUrl(rawUrl: string): boolean {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    return GOOGLE_DRIVE_HOSTS.some(
      (domain) => host === domain || host.endsWith(`.${domain}`)
    );
  } catch {
    return false;
  }
}

function inferExtension(
  contentType: string | null,
  rawUrl: string,
  folder: 'thumbnails' | 'videos'
): string {
  if (contentType) {
    const mime = contentType.split(';')[0].trim().toLowerCase();
    if (MIME_TO_EXT[mime]) {
      return MIME_TO_EXT[mime];
    }
  }

  try {
    const pathname = new URL(rawUrl).pathname;
    const lastSeg = pathname.split('/').pop() || '';
    const extMatch = lastSeg.match(/\.([a-zA-Z0-9]{2,5})$/);
    if (extMatch?.[1]) {
      return extMatch[1].toLowerCase();
    }
  } catch {
    // Ignore URL parse error
  }

  return folder === 'videos' ? 'mp4' : 'jpg';
}

async function getConfiguredR2(): Promise<ConfiguredR2 | null> {
  const { data: r2Data } = await supabase
    .from('r2_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  const r2 = r2Data as R2Settings | null;

  if (
    !r2 ||
    !r2.enabled ||
    !r2.account_id?.trim() ||
    !r2.access_key_id?.trim() ||
    !r2.secret_access_key?.trim() ||
    !r2.bucket_name?.trim() ||
    !r2.public_url?.trim()
  ) {
    return null;
  }

  const client = new S3Client({
    region: 'auto',
    endpoint: `https://${r2.account_id.trim()}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: r2.access_key_id.trim(),
      secretAccessKey: r2.secret_access_key.trim(),
    },
  });

  return {
    bucket: r2.bucket_name.trim(),
    basePublicUrl: r2.public_url.trim().replace(/\/$/, ''),
    client,
  };
}

/**
 * Uploads a file to Cloudflare R2 if enabled and configured in `r2_settings`,
 * otherwise falls back to Supabase Storage (`thumbnails` or `videos` bucket).
 */
export async function uploadMediaFile(
  file: File,
  folder: UploadFolder = 'thumbnails'
): Promise<string> {
  const ext = file.name.split('.').pop() || 'bin';
  const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const fileKey = `${folder}/${fileName}`;

  const configuredR2 = await getConfiguredR2();

  if (configuredR2) {
    const body = new Uint8Array(await file.arrayBuffer());

    await configuredR2.client.send(
      new PutObjectCommand({
        Bucket: configuredR2.bucket,
        Key: fileKey,
        Body: body,
        ContentType: file.type || 'application/octet-stream',
      })
    );

    return `${configuredR2.basePublicUrl}/${fileKey}`;
  }

  // Fallback to Supabase Storage
  const bucket = folder === 'videos' ? 'videos' : 'thumbnails';
  const storagePath = folder === 'logos' ? `logos/${fileName}` : fileName;

  const { error } = await supabase.storage
    .from(bucket)
    .upload(storagePath, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type || undefined,
    });

  if (error) {
    throw new Error(error.message);
  }

  const { data: publicData } = supabase.storage
    .from(bucket)
    .getPublicUrl(storagePath);

  return publicData.publicUrl;
}

export interface MirrorResult {
  url: string;
  mirrored: boolean;
  error?: string;
}

/**
 * Mirrors an external image or video URL to Cloudflare R2 via /api/proxy-media,
 * returning both the resulting URL and any failure reason for diagnostics.
 */
export async function mirrorExternalUrlToR2WithResult(
  url: string,
  folder: 'thumbnails' | 'videos'
): Promise<MirrorResult> {
  const trimmed = url.trim();
  if (!trimmed) return { url, mirrored: false };

  try {
    const configuredR2 = await getConfiguredR2();
    if (!configuredR2) return { url: trimmed, mirrored: false, error: 'R2 not configured' };

    if (isGoogleDriveUrl(trimmed) || trimmed.startsWith(configuredR2.basePublicUrl)) {
      return { url: trimmed, mirrored: false };
    }

    let response: Response | null = null;
    let proxyHandled = false;
    let failureReason: string | undefined;

    try {
      const proxyRes = await fetch(
        `/api/proxy-media?url=${encodeURIComponent(trimmed)}`
      );
      const proxyType = (proxyRes.headers.get('content-type') || '').toLowerCase();

      if (
        proxyRes.ok &&
        !proxyType.includes('text/html') &&
        !proxyType.includes('application/json')
      ) {
        response = proxyRes;
        proxyHandled = true;
      } else if (proxyRes.status !== 404 && !proxyType.includes('text/html')) {
        proxyHandled = true;
        let detail = `${proxyRes.status} ${proxyRes.statusText}`.trim();
        if (proxyType.includes('application/json')) {
          try {
            const json = (await proxyRes.json()) as { error?: string };
            if (json.error) detail = `${proxyRes.status} ${json.error}`;
          } catch {
            // Ignore JSON parse error
          }
        }
        failureReason = detail;
      }
    } catch (proxyErr) {
      failureReason = proxyErr instanceof Error ? proxyErr.message : 'Proxy fetch error';
    }

    if (!response && !proxyHandled) {
      const directRes = await fetch(trimmed);
      const directType = (directRes.headers.get('content-type') || '').toLowerCase();
      if (directRes.ok && !directType.includes('text/html')) {
        response = directRes;
      } else {
        failureReason = `${directRes.status} ${directRes.statusText || 'HTML/Blocked'}`.trim();
      }
    }

    if (!response) {
      const reason = failureReason || 'Unable to fetch remote media';
      console.warn(`R2 mirror failed (${reason}): ${trimmed}`);
      return { url: trimmed, mirrored: false, error: `${reason} on ${trimmed}` };
    }

    const contentType = response.headers.get('content-type');
    const isImage = Boolean(contentType?.toLowerCase().startsWith('image/'));
    const effectiveFolder = isImage ? 'thumbnails' : folder;
    const ext = inferExtension(contentType, trimmed, effectiveFolder);
    const fileKey = `${effectiveFolder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const body = new Uint8Array(await response.arrayBuffer());

    await configuredR2.client.send(
      new PutObjectCommand({
        Bucket: configuredR2.bucket,
        Key: fileKey,
        Body: body,
        ContentType: contentType || (effectiveFolder === 'videos' ? 'video/mp4' : 'image/jpeg'),
      })
    );

    return { url: `${configuredR2.basePublicUrl}/${fileKey}`, mirrored: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn('R2 mirroring failed, falling back to original URL:', msg);
    return { url: trimmed, mirrored: false, error: `${msg} on ${trimmed}` };
  }
}

/**
 * Mirrors an external image or video URL to Cloudflare R2 via /api/proxy-media
 * (falling back to direct fetch locally). Skips empty URLs, disabled R2,
 * Google Drive links, and URLs already hosted on the configured R2 public_url.
 */
export async function mirrorExternalUrlToR2(
  url: string,
  folder: 'thumbnails' | 'videos'
): Promise<string> {
  const result = await mirrorExternalUrlToR2WithResult(url, folder);
  return result.url;
}

/**
 * Permanently deletes an object from Cloudflare R2 if R2 is enabled and the URL
 * belongs to the configured R2 public_url. Silently ignores non-R2 URLs.
 */
export async function deleteFileFromR2(
  fileUrl: string | null | undefined
): Promise<void> {
  const trimmed = fileUrl?.trim();
  if (!trimmed) return;

  try {
    const configuredR2 = await getConfiguredR2();
    if (!configuredR2) return;

    if (!trimmed.startsWith(configuredR2.basePublicUrl)) {
      return;
    }

    const rawKey = trimmed
      .slice(configuredR2.basePublicUrl.length)
      .split('?')[0]
      .split('#')[0]
      .replace(/^\/+/, '');

    if (!rawKey) return;

    const key = decodeURIComponent(rawKey);

    await configuredR2.client.send(
      new DeleteObjectCommand({
        Bucket: configuredR2.bucket,
        Key: key,
      })
    );
  } catch (err) {
    console.warn('Failed to delete object from R2:', err);
  }
}

export const deleteFromR2IfManaged = deleteFileFromR2;

export interface R2StorageUsage {
  connected: boolean;
  totalFiles: number;
  totalBytes: number;
  basePublicUrl: string | null;
}

/**
 * Queries Cloudflare R2 using ListObjectsV2Command (paginated) to compute
 * exact total files and bytes used.
 */
export async function getR2StorageUsage(): Promise<R2StorageUsage> {
  const configuredR2 = await getConfiguredR2();
  if (!configuredR2) {
    return {
      connected: false,
      totalFiles: 0,
      totalBytes: 0,
      basePublicUrl: null,
    };
  }

  let totalFiles = 0;
  let totalBytes = 0;
  let continuationToken: string | undefined;

  do {
    const res = await configuredR2.client.send(
      new ListObjectsV2Command({
        Bucket: configuredR2.bucket,
        ContinuationToken: continuationToken,
      })
    );

    if (res.Contents) {
      for (const obj of res.Contents) {
        totalFiles += 1;
        totalBytes += obj.Size ?? 0;
      }
    }

    continuationToken = res.IsTruncated ? res.NextContinuationToken : undefined;
  } while (continuationToken);

  return {
    connected: true,
    totalFiles,
    totalBytes,
    basePublicUrl: configuredR2.basePublicUrl,
  };
}

export function isExternalMirrorableUrl(
  rawUrl: string | null | undefined,
  r2PublicUrl: string | null
): boolean {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return false;
  if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) return false;
  if (isGoogleDriveUrl(trimmed)) return false;
  if (r2PublicUrl && trimmed.startsWith(r2PublicUrl)) return false;
  return true;
}
