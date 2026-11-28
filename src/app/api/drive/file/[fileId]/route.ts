import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import {
  assertDriveItemInRoot,
  deleteDriveFile,
  fetchDriveFileStream,
  getDriveFileMetadata,
  getDriveRootFolderId,
  getUserMediaAccessServer,
  isCampusMediaAuthority,
  isDriveConfigured,
} from '@/lib/googleDrive';

const DRIVE_ID_REGEX = /^[a-zA-Z0-9_-]{10,120}$/;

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

    await assertDriveItemInRoot(fileId);
    const metadata = await getDriveFileMetadata(fileId);
    if (!metadata) {
      return NextResponse.json({ error: 'File not found.' }, { status: 404 });
    }

    if (metadata.appProperties?.bucket === 'campus-media') {
      const access = await getUserMediaAccessServer(supabase, user.id);
      if (!access.gallery && !access.drive && !access.upload && !access.manage) {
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
    headers.set('Content-Type', metadata.mimeType || 'application/octet-stream');
    if (metadata.size) {
      headers.set('Content-Length', metadata.size);
    }
    headers.set('Cache-Control', 'private, max-age=3600');

    return new NextResponse(upstream.body, { status: 200, headers });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to read Drive file.' },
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

    if (fileId === getDriveRootFolderId()) {
      return NextResponse.json(
        { error: 'Cannot delete the root Campus Connect Drive folder.' },
        { status: 400 }
      );
    }

    const isAuthority = await isCampusMediaAuthority(supabase, user.id);

    // Allow pre-submit cleanup ONLY for uncommitted learning-resources dropzone replacements,
    // otherwise students cannot delete campus media or folders.
    let authorized = isAuthority;
    if (!authorized) {
      const metadata = await getDriveFileMetadata(fileId);
      if (
        metadata?.appProperties?.uploadedBy === user.id &&
        metadata?.appProperties?.bucket === 'learning-resources'
      ) {
        const { data: existingResource } = await supabase
          .from('learning_resources')
          .select('id')
          .ilike('url', `%${fileId}%`)
          .maybeSingle();

        if (!existingResource) {
          authorized = true;
        }
      }
    }

    if (!authorized) {
      return NextResponse.json(
        {
          error:
            'Students cannot delete uploaded campus media. Please use the Report action instead.',
        },
        { status: 403 }
      );
    }

    await assertDriveItemInRoot(fileId);
    await deleteDriveFile(fileId);

    // Sync deletion to campus_media table if present
    await supabase.from('campus_media').delete().eq('drive_file_id', fileId);

    return NextResponse.json({ deleted: true, fileId });
  } catch (err: any) {
    console.error('Drive delete error:', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to delete Drive item.' },
      { status: 500 }
    );
  }
}
