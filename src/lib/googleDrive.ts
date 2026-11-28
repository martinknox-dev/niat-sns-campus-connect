import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';
import {
  evaluateUserMediaAccess,
  isMediaClubIdentity,
  MediaAccessRule,
  normalizeMediaAccessConfig,
} from '@/lib/mediaAccess';

export type DriveBucketName = 'campus-media' | 'learning-resources';
export const DRIVE_FOLDER_MIME = 'application/vnd.google-apps.folder';

interface CachedToken {
  accessToken: string;
  expiresAtMs: number;
}

let cachedToken: CachedToken | null = null;
const folderCache = new Map<string, string>();
const folderUsageCache = new Map<
  string,
  { folderBytes: number; fileCount: number; expiresAtMs: number }
>();

export function clearDriveFolderCache() {
  folderCache.clear();
  folderUsageCache.clear();
}

function getOAuthRefreshConfig() {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim();
  const refreshToken = process.env.GOOGLE_OAUTH_REFRESH_TOKEN?.trim();
  const rootFolderId = process.env.GOOGLE_DRIVE_SHARED_FOLDER_ID?.trim();

  if (clientId && clientSecret && refreshToken && rootFolderId) {
    return { clientId, clientSecret, refreshToken, rootFolderId };
  }
  return null;
}

function getServiceAccountConfig() {
  const clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
  const rawPrivateKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.trim();
  const rootFolderId = process.env.GOOGLE_DRIVE_SHARED_FOLDER_ID?.trim();

  if (clientEmail && rawPrivateKey && rootFolderId) {
    return {
      clientEmail,
      privateKey: rawPrivateKey.replace(/\\n/g, '\n'),
      rootFolderId,
    };
  }
  return null;
}

export function getDriveRootFolderId(): string {
  const rootFolderId = process.env.GOOGLE_DRIVE_SHARED_FOLDER_ID?.trim();
  if (!rootFolderId) {
    throw new Error(
      'Google Drive is not configured. Set GOOGLE_DRIVE_SHARED_FOLDER_ID along with either OAuth2 credentials (GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, GOOGLE_OAUTH_REFRESH_TOKEN) or Service Account credentials.'
    );
  }
  return rootFolderId;
}

export function isDriveConfigured(): boolean {
  return Boolean(getOAuthRefreshConfig() || getServiceAccountConfig());
}

/**
 * Checks whether the signed-in user is a campus authority allowed to manage/delete/move/rename Drive media.
 * Students are strictly blocked from destructive or organizational Drive operations.
 */
export async function getUserMediaAccessServer(
  supabase: SupabaseClient<Database>,
  userId: string
): Promise<MediaAccessRule> {
  const [
    seasonRes,
    profileRes,
    clubsRes,
    membershipsRes,
    classRepRes,
    customRolesRes,
  ] = await Promise.all([
    supabase
      .from('media_season_config')
      .select('access_config')
      .eq('id', true)
      .maybeSingle(),
    supabase
      .from('profiles')
      .select('system_role')
      .eq('id', userId)
      .maybeSingle(),
    supabase
      .from('clubs')
      .select('id, name, slug, president_id, vice_president_id'),
    supabase
      .from('club_memberships')
      .select('club_id, role')
      .eq('user_id', userId),
    supabase
      .from('class_representatives')
      .select('id')
      .eq('student_id', userId)
      .limit(1),
    supabase
      .from('user_custom_roles')
      .select('role_key')
      .eq('user_id', userId),
  ]);

  const clubs = clubsRes.data || [];
  const memberships = membershipsRes.data || [];
  const mediaClub = clubs.find((c) => isMediaClubIdentity(c));

  const isMediaClubPresident = Boolean(
    mediaClub &&
      (mediaClub.president_id === userId ||
        memberships.some(
          (m) => m.club_id === mediaClub.id && m.role === 'president'
        ))
  );

  const isMediaClubVP = Boolean(
    mediaClub &&
      (mediaClub.vice_president_id === userId ||
        memberships.some(
          (m) => m.club_id === mediaClub.id && m.role === 'vice_president'
        ))
  );

  const isMediaClubMember = Boolean(
    mediaClub &&
      memberships.some(
        (m) =>
          m.club_id === mediaClub.id &&
          m.role !== 'president' &&
          m.role !== 'vice_president'
      )
  );

  const systemRole = profileRes.data?.system_role ?? null;

  const isAnyPresident =
    systemRole === 'president' ||
    clubs.some(
      (c) => c.id !== mediaClub?.id && c.president_id === userId
    ) ||
    memberships.some(
      (m) => m.club_id !== mediaClub?.id && m.role === 'president'
    );

  const isAnyVicePresident =
    !isMediaClubVP &&
    (systemRole === 'vice_president' ||
      clubs.some(
        (c) => c.id !== mediaClub?.id && c.vice_president_id === userId
      ) ||
      memberships.some(
        (m) => m.club_id !== mediaClub?.id && m.role === 'vice_president'
      ));

  const isClassRep = (classRepRes.data?.length ?? 0) > 0;
  const customRoles = (customRolesRes.data || []).map((r) => r.role_key);

  const config = normalizeMediaAccessConfig(seasonRes.data?.access_config);

  return evaluateUserMediaAccess(config, {
    isMediaClubPresident,
    systemRole,
    isMediaClubVP,
    isMediaClubMember,
    isAnyPresident,
    isAnyVicePresident,
    isClassRep,
    customRoles,
  });
}

export async function isCampusMediaAuthority(
  supabase: SupabaseClient<Database>,
  userId: string
): Promise<boolean> {
  const access = await getUserMediaAccessServer(supabase, userId);
  return access.manage;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function getDriveAccessToken(): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expiresAtMs - 5 * 60 * 1000) {
    return cachedToken.accessToken;
  }

  const oauth = getOAuthRefreshConfig();
  if (oauth) {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: oauth.clientId,
        client_secret: oauth.clientSecret,
        refresh_token: oauth.refreshToken,
        grant_type: 'refresh_token',
      }).toString(),
      cache: 'no-store',
    });

    if (!tokenRes.ok) {
      const detail = await tokenRes.text();
      throw new Error(`Failed to refresh Google OAuth2 access token: ${detail}`);
    }

    const data = (await tokenRes.json()) as { access_token: string; expires_in?: number };
    cachedToken = {
      accessToken: data.access_token,
      expiresAtMs: Date.now() + (data.expires_in ?? 3600) * 1000,
    };
    return cachedToken.accessToken;
  }

  const sa = getServiceAccountConfig();
  if (!sa) {
    throw new Error(
      'Google Drive is not configured. Set OAuth2 credentials (GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, GOOGLE_OAUTH_REFRESH_TOKEN) or Service Account credentials in your environment.'
    );
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: sa.clientEmail,
      scope: 'https://www.googleapis.com/auth/drive',
      aud: 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );

  const signingInput = `${header}.${payload}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = base64UrlEncode(signer.sign(sa.privateKey));
  const assertion = `${signingInput}.${signature}`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }).toString(),
    cache: 'no-store',
  });

  if (!tokenRes.ok) {
    const detail = await tokenRes.text();
    throw new Error(`Failed to authenticate Google Service Account: ${detail}`);
  }

  const data = (await tokenRes.json()) as { access_token: string; expires_in?: number };
  cachedToken = {
    accessToken: data.access_token,
    expiresAtMs: Date.now() + (data.expires_in ?? 3600) * 1000,
  };
  return cachedToken.accessToken;
}

export function sanitizeDriveFolderName(raw: string): string {
  return raw
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

function escapeDriveQueryValue(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

async function findOrCreateSubfolder(
  parentId: string,
  folderName: string,
  accessToken: string
): Promise<string> {
  const cleanName = sanitizeDriveFolderName(folderName);
  if (!cleanName) return parentId;

  const cacheKey = `${parentId}::${cleanName}`;
  const cached = folderCache.get(cacheKey);
  if (cached) return cached;

  const q = [
    `name = '${escapeDriveQueryValue(cleanName)}'`,
    `mimeType = '${DRIVE_FOLDER_MIME}'`,
    `'${escapeDriveQueryValue(parentId)}' in parents`,
    'trashed = false',
  ].join(' and ');

  const searchUrl = new URL('https://www.googleapis.com/drive/v3/files');
  searchUrl.searchParams.set('q', q);
  searchUrl.searchParams.set('fields', 'files(id,name)');
  searchUrl.searchParams.set('supportsAllDrives', 'true');
  searchUrl.searchParams.set('includeItemsFromAllDrives', 'true');

  const searchRes = await fetch(searchUrl.toString(), {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: 'no-store',
  });

  if (searchRes.ok) {
    const searchData = (await searchRes.json()) as { files?: Array<{ id: string }> };
    if (searchData.files && searchData.files.length > 0) {
      const folderId = searchData.files[0].id;
      folderCache.set(cacheKey, folderId);
      return folderId;
    }
  }

  const createRes = await fetch(
    'https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: cleanName,
        mimeType: DRIVE_FOLDER_MIME,
        parents: [parentId],
      }),
      cache: 'no-store',
    }
  );

  if (!createRes.ok) {
    return parentId;
  }

  const created = (await createRes.json()) as { id: string };
  folderCache.set(cacheKey, created.id);
  return created.id;
}

async function resolveUploadFolderId(
  bucket: DriveBucketName,
  accessToken: string,
  eventTitle?: string
): Promise<string> {
  const rootFolderId = getDriveRootFolderId();
  const bucketFolderId = await findOrCreateSubfolder(rootFolderId, bucket, accessToken);

  if (bucket === 'campus-media' && eventTitle) {
    const cleanEvent = sanitizeDriveFolderName(eventTitle);
    if (cleanEvent) {
      return findOrCreateSubfolder(bucketFolderId, cleanEvent, accessToken);
    }
  }

  return bucketFolderId;
}

export async function ensureCampusMediaEventFolder(eventTitle: string): Promise<string> {
  const accessToken = await getDriveAccessToken();
  return resolveUploadFolderId('campus-media', accessToken, eventTitle);
}

export function getDriveUrls(fileId: string) {
  return {
    viewUrl: `https://drive.google.com/file/d/${fileId}/view`,
    previewUrl: `https://drive.google.com/file/d/${fileId}/preview`,
    thumbnailUrl: `https://drive.google.com/thumbnail?id=${fileId}&sz=w1200`,
  };
}

export interface DriveFileMetadata {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
  parents?: string[];
  appProperties?: Record<string, string>;
}

export async function getDriveFileMetadata(
  fileId: string
): Promise<DriveFileMetadata | null> {
  const accessToken = await getDriveAccessToken();
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?supportsAllDrives=true&fields=id,name,mimeType,size,modifiedTime,webViewLink,parents,appProperties`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: 'no-store',
  });

  if (res.status === 404) return null;
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`Failed to inspect Google Drive file: ${detail}`);
  }

  return (await res.json()) as DriveFileMetadata;
}

export interface DriveBreadcrumb {
  id: string;
  name: string;
}

/**
 * Verifies that an item lies within the configured root folder tree and returns its breadcrumb path.
 */
async function resolveRootLineage(
  targetId: string,
  accessToken: string,
  customRootId?: string
): Promise<DriveBreadcrumb[] | null> {
  const rootId = customRootId || getDriveRootFolderId();
  const chain: DriveBreadcrumb[] = [];
  let cursor: string | undefined = targetId;

  for (let depth = 0; depth < 10 && cursor; depth++) {
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(cursor)}?supportsAllDrives=true&fields=id,name,parents`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: 'no-store',
      }
    );

    if (!res.ok) return null;
    const node = (await res.json()) as { id: string; name: string; parents?: string[] };
    chain.unshift({ id: node.id, name: node.name });

    if (node.id === rootId) {
      return chain;
    }

    cursor = node.parents?.[0];
  }

  return null;
}

export async function assertDriveItemInRoot(itemId: string): Promise<DriveBreadcrumb[]> {
  const accessToken = await getDriveAccessToken();
  const lineage = await resolveRootLineage(itemId, accessToken);
  if (!lineage) {
    throw new Error('Item is outside the configured Campus Connect Drive folder.');
  }
  return lineage;
}

export async function initiateDriveResumableUpload(params: {
  fileName: string;
  mimeType: string;
  fileSize: number;
  bucket: DriveBucketName;
  eventTitle?: string;
  origin: string | null;
  uploadedBy: string;
}): Promise<{ uploadUrl: string }> {
  const accessToken = await getDriveAccessToken();
  const folderId = await resolveUploadFolderId(
    params.bucket,
    accessToken,
    params.eventTitle
  );

  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json; charset=UTF-8',
    'X-Upload-Content-Type': params.mimeType,
    'X-Upload-Content-Length': String(params.fileSize),
  };

  if (params.origin) {
    headers.Origin = params.origin;
  }

  const initRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true',
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: `${Date.now()}-${params.fileName}`,
        mimeType: params.mimeType,
        parents: [folderId],
        appProperties: {
          uploadedBy: params.uploadedBy,
          bucket: params.bucket,
        },
      }),
      cache: 'no-store',
    }
  );

  if (!initRes.ok) {
    const detail = await initRes.text();
    throw new Error(`Failed to initiate Google Drive upload session: ${detail}`);
  }

  const uploadUrl = initRes.headers.get('location');
  if (!uploadUrl) {
    throw new Error('Google Drive did not return a resumable upload Location URL.');
  }

  return { uploadUrl };
}

export async function finalizeDriveUpload(params: { fileId: string }) {
  const accessToken = await getDriveAccessToken();
  const metadata = await getDriveFileMetadata(params.fileId);
  if (!metadata) {
    throw new Error('Uploaded file was not found in Google Drive.');
  }

  const permRes = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(params.fileId)}/permissions?supportsAllDrives=true`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        role: 'reader',
        type: 'anyone',
      }),
      cache: 'no-store',
    }
  );

  if (!permRes.ok) {
    const detail = await permRes.text();
    throw new Error(
      `Failed to set public viewer permission on Drive file: ${detail}`
    );
  }

  clearDriveFolderCache();

  return {
    fileId: metadata.id,
    name: metadata.name,
    mimeType: metadata.mimeType,
    sizeBytes: Number(metadata.size || 0),
    ...getDriveUrls(metadata.id),
  };
}

export async function deleteDriveFile(fileId: string): Promise<void> {
  const accessToken = await getDriveAccessToken();
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?supportsAllDrives=true`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    }
  );

  if (!res.ok && res.status !== 404) {
    const detail = await res.text();
    throw new Error(`Failed to delete Google Drive item: ${detail}`);
  }

  clearDriveFolderCache();
}

export async function fetchDriveFileStream(fileId: string) {
  const accessToken = await getDriveAccessToken();
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    }
  );

  return res;
}

export interface DriveStorageQuota {
  limitBytes: number | null;
  usageBytes: number;
  usageInDriveBytes: number;
  usageInTrashBytes: number;
  folderBytes: number;
  folderFileCount: number;
  accountEmail: string | null;
}

async function computeDriveFolderUsage(
  rootId: string,
  accessToken: string
): Promise<{ folderBytes: number; folderFileCount: number }> {
  const cached = folderUsageCache.get(rootId);
  if (cached && Date.now() < cached.expiresAtMs) {
    return { folderBytes: cached.folderBytes, folderFileCount: cached.fileCount };
  }

  let folderBytes = 0;
  let folderFileCount = 0;
  const visited = new Set<string>([rootId]);
  const queue: string[] = [rootId];

  // Safety guard to avoid unbounded traversal on huge trees
  let batchCount = 0;
  while (queue.length > 0 && batchCount < 30) {
    batchCount += 1;
    const batch = queue.splice(0, 12);
    const parentExpr = batch
      .map((id) => `'${escapeDriveQueryValue(id)}' in parents`)
      .join(' or ');

    let pageToken: string | undefined;
    do {
      const listUrl = new URL('https://www.googleapis.com/drive/v3/files');
      listUrl.searchParams.set('q', `(${parentExpr}) and trashed = false`);
      listUrl.searchParams.set('fields', 'nextPageToken,files(id,mimeType,size)');
      listUrl.searchParams.set('pageSize', '1000');
      listUrl.searchParams.set('supportsAllDrives', 'true');
      listUrl.searchParams.set('includeItemsFromAllDrives', 'true');
      if (pageToken) {
        listUrl.searchParams.set('pageToken', pageToken);
      }

      const res = await fetch(listUrl.toString(), {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: 'no-store',
      });

      if (!res.ok) {
        break;
      }

      const data = (await res.json()) as {
        nextPageToken?: string;
        files?: Array<{ id: string; mimeType: string; size?: string }>;
      };

      for (const item of data.files || []) {
        if (item.mimeType === DRIVE_FOLDER_MIME) {
          if (!visited.has(item.id)) {
            visited.add(item.id);
            queue.push(item.id);
          }
        } else {
          folderBytes += Number(item.size || 0);
          folderFileCount += 1;
        }
      }

      pageToken = data.nextPageToken;
    } while (pageToken);
  }

  folderUsageCache.set(rootId, {
    folderBytes,
    fileCount: folderFileCount,
    expiresAtMs: Date.now() + 60 * 1000,
  });

  return { folderBytes, folderFileCount };
}

export async function getDriveStorageQuota(): Promise<DriveStorageQuota> {
  const accessToken = await getDriveAccessToken();
  const res = await fetch(
    'https://www.googleapis.com/drive/v3/about?fields=storageQuota,user(emailAddress)',
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    }
  );

  if (!res.ok) {
    return {
      limitBytes: null,
      usageBytes: 0,
      usageInDriveBytes: 0,
      usageInTrashBytes: 0,
      folderBytes: 0,
      folderFileCount: 0,
      accountEmail: null,
    };
  }

  const data = (await res.json()) as {
    storageQuota?: {
      limit?: string;
      usage?: string;
      usageInDrive?: string;
      usageInDriveTrash?: string;
    };
    user?: { emailAddress?: string };
  };

  return {
    limitBytes: data.storageQuota?.limit ? Number(data.storageQuota.limit) : null,
    usageBytes: Number(data.storageQuota?.usage || 0),
    usageInDriveBytes: Number(data.storageQuota?.usageInDrive || 0),
    usageInTrashBytes: Number(data.storageQuota?.usageInDriveTrash || 0),
    folderBytes: 0,
    folderFileCount: 0,
    accountEmail: data.user?.emailAddress || null,
  };
}

export interface DriveExplorerItem {
  id: string;
  name: string;
  mimeType: string;
  isFolder: boolean;
  sizeBytes: number;
  modifiedTime: string;
  webViewLink: string;
  parents: string[];
}

export async function listDriveFolderContents(
  requestedFolderId?: string | null,
  scopeBucket?: DriveBucketName
) {
  const accessToken = await getDriveAccessToken();
  const baseRootId = getDriveRootFolderId();
  const rootFolderId = scopeBucket
    ? await findOrCreateSubfolder(baseRootId, scopeBucket, accessToken)
    : baseRootId;
  const targetFolderId = requestedFolderId?.trim() || rootFolderId;

  const breadcrumbs = await resolveRootLineage(
    targetFolderId,
    accessToken,
    rootFolderId
  );
  if (!breadcrumbs) {
    throw new Error('Requested folder is outside the Campus Media Drive directory.');
  }

  const listUrl = new URL('https://www.googleapis.com/drive/v3/files');
  listUrl.searchParams.set(
    'q',
    `'${escapeDriveQueryValue(targetFolderId)}' in parents and trashed = false`
  );
  listUrl.searchParams.set(
    'fields',
    'files(id,name,mimeType,size,modifiedTime,webViewLink,parents)'
  );
  listUrl.searchParams.set('orderBy', 'folder,name');
  listUrl.searchParams.set('pageSize', '200');
  listUrl.searchParams.set('supportsAllDrives', 'true');
  listUrl.searchParams.set('includeItemsFromAllDrives', 'true');

  const [listRes, quota, folderUsage] = await Promise.all([
    fetch(listUrl.toString(), {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    }),
    getDriveStorageQuota(),
    computeDriveFolderUsage(rootFolderId, accessToken),
  ]);

  const scopedQuota: DriveStorageQuota = {
    ...quota,
    folderBytes: folderUsage.folderBytes,
    folderFileCount: folderUsage.folderFileCount,
  };

  if (!listRes.ok) {
    const detail = await listRes.text();
    throw new Error(`Failed to list Google Drive folder: ${detail}`);
  }

  const listData = (await listRes.json()) as {
    files?: Array<{
      id: string;
      name: string;
      mimeType: string;
      size?: string;
      modifiedTime?: string;
      webViewLink?: string;
      parents?: string[];
    }>;
  };

  const items: DriveExplorerItem[] = (listData.files || []).map((f) => ({
    id: f.id,
    name: f.name,
    mimeType: f.mimeType,
    isFolder: f.mimeType === DRIVE_FOLDER_MIME,
    sizeBytes: Number(f.size || 0),
    modifiedTime: f.modifiedTime || '',
    webViewLink:
      f.webViewLink ||
      (f.mimeType === DRIVE_FOLDER_MIME
        ? `https://drive.google.com/drive/folders/${f.id}`
        : `https://drive.google.com/file/d/${f.id}/view`),
    parents: f.parents || [],
  }));

  return {
    rootFolderId,
    currentFolderId: targetFolderId,
    breadcrumbs,
    folders: items.filter((i) => i.isFolder),
    files: items.filter((i) => !i.isFolder),
    quota: scopedQuota,
  };
}

export async function createDriveFolder(params: {
  name: string;
  parentId?: string;
  scopeBucket?: DriveBucketName;
}): Promise<DriveExplorerItem> {
  const accessToken = await getDriveAccessToken();
  const baseRootId = getDriveRootFolderId();
  const rootFolderId = params.scopeBucket
    ? await findOrCreateSubfolder(baseRootId, params.scopeBucket, accessToken)
    : baseRootId;
  const parentId = params.parentId?.trim() || rootFolderId;

  const lineage = await resolveRootLineage(parentId, accessToken, rootFolderId);
  if (!lineage) {
    throw new Error('Target parent folder is outside Campus Connect Drive.');
  }

  const cleanName = sanitizeDriveFolderName(params.name);
  if (!cleanName) {
    throw new Error('Folder name contains no valid characters.');
  }

  const res = await fetch(
    'https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id,name,mimeType,modifiedTime,webViewLink,parents',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: cleanName,
        mimeType: DRIVE_FOLDER_MIME,
        parents: [parentId],
      }),
      cache: 'no-store',
    }
  );

  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`Failed to create folder in Google Drive: ${detail}`);
  }

  const created = (await res.json()) as {
    id: string;
    name: string;
    mimeType: string;
    modifiedTime?: string;
    webViewLink?: string;
    parents?: string[];
  };

  clearDriveFolderCache();

  return {
    id: created.id,
    name: created.name,
    mimeType: created.mimeType,
    isFolder: true,
    sizeBytes: 0,
    modifiedTime: created.modifiedTime || '',
    webViewLink: created.webViewLink || `https://drive.google.com/drive/folders/${created.id}`,
    parents: created.parents || [parentId],
  };
}

export async function renameDriveItem(params: {
  itemId: string;
  newName: string;
}): Promise<DriveFileMetadata> {
  const accessToken = await getDriveAccessToken();
  const rootFolderId = getDriveRootFolderId();
  if (params.itemId === rootFolderId) {
    throw new Error('Cannot rename the root Campus Connect folder.');
  }

  const lineage = await resolveRootLineage(params.itemId, accessToken);
  if (!lineage) {
    throw new Error('Item is outside Campus Connect Drive.');
  }

  const cleanName = sanitizeDriveFolderName(params.newName);
  if (!cleanName) {
    throw new Error('New name is invalid.');
  }

  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(params.itemId)}?supportsAllDrives=true&fields=id,name,mimeType,size,modifiedTime,webViewLink,parents`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: cleanName }),
      cache: 'no-store',
    }
  );

  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`Failed to rename Google Drive item: ${detail}`);
  }

  clearDriveFolderCache();
  return (await res.json()) as DriveFileMetadata;
}

export async function moveDriveItem(params: {
  itemId: string;
  targetFolderId: string;
  removeParentId?: string;
}): Promise<DriveFileMetadata> {
  const accessToken = await getDriveAccessToken();
  const rootFolderId = getDriveRootFolderId();

  if (params.itemId === rootFolderId) {
    throw new Error('Cannot move the root Campus Connect folder.');
  }
  if (params.itemId === params.targetFolderId) {
    throw new Error('Cannot move a folder into itself.');
  }

  const [itemLineage, targetLineage] = await Promise.all([
    resolveRootLineage(params.itemId, accessToken),
    resolveRootLineage(params.targetFolderId, accessToken),
  ]);

  if (!itemLineage || !targetLineage) {
    throw new Error('Source or target folder is outside Campus Connect Drive.');
  }

  // Prevent moving a folder into one of its own descendants
  if (targetLineage.some((node) => node.id === params.itemId)) {
    throw new Error('Cannot move a folder inside one of its own subfolders.');
  }

  const currentMeta = await getDriveFileMetadata(params.itemId);
  if (!currentMeta) {
    throw new Error('Item not found in Google Drive.');
  }

  const previousParents =
    params.removeParentId || (currentMeta.parents || []).join(',');

  const patchUrl = new URL(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(params.itemId)}`
  );
  patchUrl.searchParams.set('addParents', params.targetFolderId);
  if (previousParents) {
    patchUrl.searchParams.set('removeParents', previousParents);
  }
  patchUrl.searchParams.set('supportsAllDrives', 'true');
  patchUrl.searchParams.set(
    'fields',
    'id,name,mimeType,size,modifiedTime,webViewLink,parents'
  );

  const res = await fetch(patchUrl.toString(), {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: 'no-store',
  });

  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`Failed to move Google Drive item: ${detail}`);
  }

  clearDriveFolderCache();
  return (await res.json()) as DriveFileMetadata;
}
