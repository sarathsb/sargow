import type { ObjectStorage } from './storage.types';

/**
 * With a private bucket the stored object URL is not readable. Platform images
 * (blog covers, banners) get a permanent API link instead, which redirects to a
 * signed URL; everything else is signed when it is shown.
 */
const IMAGE_ROUTE = '/media/images/';
const VIEW_SECONDS = 3600;

export function publicImageUrl(
  storage: Pick<ObjectStorage, 'isPrivate'>,
  assetId: string,
  mimeType: string,
): string | null {
  const origin = process.env.PUBLIC_API_URL?.replace(/\/$/, '');
  if (!storage.isPrivate || !origin || !mimeType.startsWith('image/')) {
    return null;
  }
  const prefix = process.env.API_PREFIX ?? 'api/v1';
  return `${origin}/${prefix}${IMAGE_ROUTE}${assetId}`;
}

/** The link an admin screen should show for a stored file. */
export async function viewUrl(
  storage: Pick<ObjectStorage, 'isPrivate' | 'getSignedUrl'>,
  asset: { key: string; url: string | null },
  usedByMaterial: boolean,
): Promise<string | null> {
  if (!storage.isPrivate) return asset.url;
  // The public image route refuses files that study materials use.
  if (!usedByMaterial && asset.url?.includes(IMAGE_ROUTE)) return asset.url;
  return storage.getSignedUrl(asset.key, VIEW_SECONDS);
}
