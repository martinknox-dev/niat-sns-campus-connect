import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { DRIVE_ID_REGEX } from '@/lib/validations';
import { getErrorMessage } from '@/lib/utils';
import {
  assertDriveFileInRootWithMetadata,
  canModerateResourcesServer,
  deleteDriveFile,
  DRIVE_FOLDER_MIME,
  fetchDriveFileStream,
  getDriveBucketRootFolderId,
  getDriveRootFolderId,
  getUserMediaAccessServer,
  isCampusMediaAuthority,
  isDriveConfigured,
  isDriveItemInBucket,
  isGlobalMediaAdminServer,
} from '@/lib/googleDrive';

function escapeSqlLikePattern(val: string): string {
  return val.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/**
 * Authenticated media stream proxy so Drive images/files render reliably even if Drive thumbnail URLs fail.
 */
export async function GET(
  _request: NextRequest,
  context: { params: { fileId: string } }
) {
  try {
    if (!isDriveConfigured()) {
      return NextResponse.json(
        { error: 'Google Drive is not configured.' },
        { status: 503 }
      );
    }

    const supabase = createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const fileId = context.params?.fileId?.trim();
    if (!fileId || !DRIVE_ID_REGEX.test(fileId)) {
      return NextResponse.json({ error: 'Invalid file ID.' }, { status: 400 });
    }

    const [metadata, inCampusMedia] = await Promise.all([
      assertDriveFileInRootWithMetadata(fileId),
      isDriveItemInBucket(fileId, 'campus-media'),
    ]);
    if (!metadata) {
      return NextResponse.json({ error: 'File not found.' }, { status: 404 });
    }

    if (inCampusMedia) {
      const access = await getUserMediaAccessServer(supabase, user.id);
      if (!access.gallery && !access.drive && !access.manage) {
        return NextResponse.json(
          { error: 'You do not have permission to view Campus Media files.' },
          { status: 403 }
        );
      }
    }

    const upstream = await fetchDriveFileStream(fileId);
    if (!upstream.ok || !upstream.body) {
      return NextResponse.json(
        { error: 'Unable to stream file from Google Drive.' },
        { status: upstream.status || 502 }
      );
    }

    const headers = new Headers();
    const contentType = metadata.mimeType || 'application/octet-stream';
    headers.set('Content-Type', contentType);
    headers.set('Content-Disposition', 'inline');
    if (metadata.size) {
      headers.set('Content-Length', metadata.size);
    }
    headers.set('Cache-Control', 'private, max-age=3600');
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set(
      'Content-Security-Policy',
      contentType === 'application/pdf'
        ? "default-src 'none'; object-src 'self'"
        : "sandbox; default-src 'none'"
    );

    return new NextResponse(upstream.body, { status: 200, headers });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: getErrorMessage(err, 'Failed to read Drive file.') },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: { fileId: string } }
) {
  try {
    if (!isDriveConfigured()) {
      return NextResponse.json(
        { error: 'Google Drive is not configured on the server.' },
        { status: 503 }
      );
    }

    const supabase = createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Authentication required.' },
        { status: 401 }
      );
    }

    const fileId = context.params?.fileId?.trim();
    if (!fileId || !DRIVE_ID_REGEX.test(fileId)) {
      return NextResponse.json(
        { error: 'Invalid Google Drive file ID.' },
        { status: 400 }
      );
    }

    const [campusMediaRootId, learningResourcesRootId] = await Promise.all([
      getDriveBucketRootFolderId('campus-media'),
      getDriveBucketRootFolderId('learning-resources'),
    ]);

    if (
      fileId === getDriveRootFolderId() ||
      fileId === campusMediaRootId ||
      fileId === learningResourcesRootId
    ) {
      return NextResponse.json(
        { error: 'Cannot delete a root Campus Connect Drive folder.' },
        { status: 400 }
      );
    }

    // Verify containment before reading file metadata
    let metadata;
    try {
      metadata = await assertDriveFileInRootWithMetadata(fileId);
    } catch {
      return NextResponse.json(
        { error: 'Item is outside the configured Campus Connect Drive directory.' },
        { status: 403 }
      );
    }

    if (!metadata) {
      return NextResponse.json({ error: 'Drive item not found.' }, { status: 404 });
    }

    const [inCampusMedia, inLearningResources] = await Promise.all([
      isDriveItemInBucket(fileId, 'campus-media'),
      isDriveItemInBucket(fileId, 'learning-resources'),
    ]);

    const isLearningResourceBucket =
      inLearningResources || metadata.appProperties?.bucket === 'learning-resources';

    if (isLearningResourceBucket) {
      const isUploader = metadata.appProperties?.uploadedBy === user.id;
      const canModerateResources = await canModerateResourcesServer(supabase, user.id);

      const escapedId = escapeSqlLikePattern(fileId);
      const { data: existingRows, error: lookupError } = await supabase
        .from('learning_resources')
        .select('id, created_by')
        .ilike('url', `%${escapedId}%`);

      if (lookupError) {
        return NextResponse.json(
          { error: 'Unable to verify learning resource reference state before deletion.' },
          { status: 500 }
        );
      }

      const linkedRows = existingRows || [];
      const ownsAllLinked =
        linkedRows.length > 0 && linkedRows.every((r) => r.created_by === user.id);

      const authorizedForResource =
        canModerateResources ||
        (isUploader && linkedRows.length === 0) ||
        ownsAllLinked;

      if (!authorizedForResource) {
        return NextResponse.json(
          {
            error:
              'Only the resource author or an authorized resource moderator can delete learning resource files.',
          },
          { status: 403 }
        );
      }

      if (linkedRows.length > 0) {
        const { error: dbDelError } = await supabase
          .from('learning_resources')
          .delete()
          .in(
            'id',
            linkedRows.map((r) => r.id)
          );

        if (dbDelError) {
          return NextResponse.json(
            { error: 'Failed to delete linked learning resource database record.' },
            { status: 500 }
          );
        }
      }

      await deleteDriveFile(fileId);
      return NextResponse.json({ deleted: true, fileId });
    }

    if (!inCampusMedia) {
      return NextResponse.json(
        { error: 'Media deletions are strictly scoped to the campus-media folder.' },
        { status: 403 }
      );
    }

    const isAuthority = await isCampusMediaAuthority(supabase, user.id);
    if (!isAuthority) {
      return NextResponse.json(
        {
          error:
            'Students cannot delete uploaded campus media. Please use the Report action instead.',
        },
        { status: 403 }
      );
    }

    const isGlobalAdmin = await isGlobalMediaAdminServer(supabase, user.id);
    const isFolder = metadata.mimeType === DRIVE_FOLDER_MIME;

    if (!isGlobalAdmin) {
      if (isFolder) {
        const { data: ownedEvent } = await supabase
          .from('media_events')
          .select('id, created_by')
          .eq('title', metadata.name)
          .maybeSingle();

        if (!ownedEvent || ownedEvent.created_by !== user.id) {
          return NextResponse.json(
            { error: 'You can only delete event folders that you created.' },
            { status: 403 }
          );
        }
      } else {
        const { data: ownedMedia } = await supabase
          .from('campus_media')
          .select('id, uploaded_by')
          .eq('drive_file_id', fileId)
          .maybeSingle();

        const isOwner =
          metadata.appProperties?.uploadedBy === user.id ||
          ownedMedia?.uploaded_by === user.id;

        if (!isOwner) {
          return NextResponse.json(
            { error: 'You can only delete media items that you uploaded.' },
            { status: 403 }
          );
        }
      }
    }

    // Delete linked campus_media DB row(s) first and verify error before touching Drive
    if (isFolder) {
      if (metadata.name) {
        const { error: folderMediaErr } = await supabase
          .from('campus_media')
          .delete()
          .eq('event_title', metadata.name);

        if (folderMediaErr) {
          return NextResponse.json(
            { error: 'Failed to remove child Campus Media database records before folder deletion.' },
            { status: 500 }
          );
        }
      }
    } else {
      const { error: mediaDbErr } = await supabase
        .from('campus_media')
        .delete()
        .eq('drive_file_id', fileId);

      if (mediaDbErr) {
        return NextResponse.json(
          { error: 'Failed to remove Campus Media database record before Drive deletion.' },
          { status: 500 }
        );
      }
    }

    await deleteDriveFile(fileId);

    return NextResponse.json({ deleted: true, fileId });
  } catch (err: unknown) {
    console.error('Drive delete error:', err);
    return NextResponse.json(
      { error: getErrorMessage(err, 'Failed to delete Drive item.') },
      { status: 500 }
    );
  }
}
