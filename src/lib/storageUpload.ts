import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { supabase } from './supabase';
import type { R2Settings } from '../types/database';

export type UploadFolder = 'thumbnails' | 'videos' | 'logos';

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

  // 1. Check private admin-only r2_settings
  const { data: r2Data } = await supabase
    .from('r2_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  const r2 = r2Data as R2Settings | null;

  if (
    r2 &&
    r2.enabled &&
    r2.account_id?.trim() &&
    r2.access_key_id?.trim() &&
    r2.secret_access_key?.trim() &&
    r2.bucket_name?.trim() &&
    r2.public_url?.trim()
  ) {
    const client = new S3Client({
      region: 'auto',
      endpoint: `https://${r2.account_id.trim()}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: r2.access_key_id.trim(),
        secretAccessKey: r2.secret_access_key.trim(),
      },
    });

    const body = new Uint8Array(await file.arrayBuffer());

    await client.send(
      new PutObjectCommand({
        Bucket: r2.bucket_name.trim(),
        Key: fileKey,
        Body: body,
        ContentType: file.type || 'application/octet-stream',
      })
    );

    const basePublicUrl = r2.public_url.trim().replace(/\/$/, '');
    return `${basePublicUrl}/${fileKey}`;
  }

  // 2. Fallback to Supabase Storage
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
