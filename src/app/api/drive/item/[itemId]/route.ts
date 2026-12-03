import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { DRIVE_ID_REGEX, driveItemPatchSchema } from '@/lib/validations';
import { getErrorMessage } from '@/lib/utils';
import {
  assertDriveFileInRootWithMetadata,
  DRIVE_FOLDER_MIME,
  getDriveBucketRootFolderId,
  getDriveRootFolderId,
  isCampusMediaAuthority,
  isDriveConfigured,
  isGlobalMediaAdminServer,
  moveDriveItem,
  renameDriveItem,
} from '@/lib/googleDrive';

export async function PATCH(
  request: NextRequest,
  context: { params: { itemId: string } }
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
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const isAuthority = await isCampusMediaAuthority(supabase, user.id);
    if (!isAuthority) {
      return NextResponse.json(
        { error: 'Only campus authorities can rename or move Drive items.' },
        { status: 403 }
      );
    }

    const itemId = context.params?.itemId?.trim();
    if (!itemId || !DRIVE_ID_REGEX.test(itemId)) {
      return NextResponse.json({ error: 'Invalid Drive item ID.' }, { status: 400 });
    }

    const body = await request.json().catch(() => null);
    const parsed = driveItemPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid update payload.' },
        { status: 400 }
      );
    }

    const [baseRootId, campusMediaRootId] = await Promise.all([
      Promise.resolve(getDriveRootFolderId()),
      getDriveBucketRootFolderId('campus-media'),
    ]);
    if (itemId === baseRootId || itemId === campusMediaRootId) {
      return NextResponse.json(
        { error: 'Cannot rename or move a Campus Drive root folder.' },
        { status: 400 }
      );
    }

    let beforeMeta;
    try {
      beforeMeta = await assertDriveFileInRootWithMetadata(itemId, 'campus-media');
    } catch {
      return NextResponse.json(
        { error: 'Drive item is outside the Campus Media directory.' },
        { status: 403 }
      );
    }
    if (!beforeMeta) {
      return NextResponse.json({ error: 'Drive item not found.' }, { status: 404 });
    }

    const isGlobalAdmin = await isGlobalMediaAdminServer(supabase, user.id);
    if (!isGlobalAdmin) {
      if (beforeMeta.mimeType === DRIVE_FOLDER_MIME) {
        const { data: ownedEvent } = await supabase
          .from('media_events')
          .select('id, created_by')
          .eq('title', beforeMeta.name)
          .maybeSingle();

        if (!ownedEvent || ownedEvent.created_by !== user.id) {
          return NextResponse.json(
            { error: 'You can only modify event folders that you created.' },
            { status: 403 }
          );
        }
      } else {
        const { data: ownedMedia } = await supabase
          .from('campus_media')
          .select('id, uploaded_by')
          .eq('drive_file_id', itemId)
          .maybeSingle();

        const isOwner =
          beforeMeta.appProperties?.uploadedBy === user.id ||
          ownedMedia?.uploaded_by === user.id;

        if (!isOwner) {
          return NextResponse.json(
            { error: 'You can only rename or move media items that you uploaded.' },
            { status: 403 }
          );
        }
      }
    }

    let updated = beforeMeta;

    if (parsed.data.newName) {
      updated = await renameDriveItem({
        itemId,
        newName: parsed.data.newName,
        scopeBucket: 'campus-media',
      });

      if (beforeMeta.mimeType === DRIVE_FOLDER_MIME) {
        const [mediaUpdateRes, eventUpdateRes] = await Promise.all([
          supabase
            .from('campus_media')
            .update({ event_title: updated.name })
            .eq('event_title', beforeMeta.name),
          supabase
            .from('media_events')
            .update({ title: updated.name })
            .eq('title', beforeMeta.name),
        ]);
        if (mediaUpdateRes.error || eventUpdateRes.error) {
          return NextResponse.json(
            { error: 'Drive folder renamed, but syncing album records failed.' },
            { status: 500 }
          );
        }
      } else {
        const { error: titleUpdateErr } = await supabase
          .from('campus_media')
          .update({ title: updated.name })
          .eq('drive_file_id', itemId);
        if (titleUpdateErr) {
          return NextResponse.json(
            { error: 'Drive file renamed, but syncing media title failed.' },
            { status: 500 }
          );
        }
      }
    }

    if (parsed.data.targetFolderId) {
      if (
        parsed.data.removeParentId &&
        !(beforeMeta.parents || []).includes(parsed.data.removeParentId)
      ) {
        return NextResponse.json(
          { error: 'Invalid removeParentId for this Drive item.' },
          { status: 400 }
        );
      }

      updated = await moveDriveItem({
        itemId,
        targetFolderId: parsed.data.targetFolderId,
        removeParentId: parsed.data.removeParentId,
        scopeBucket: 'campus-media',
      });

      if (beforeMeta.mimeType !== DRIVE_FOLDER_MIME) {
        const targetFolderMeta = await assertDriveFileInRootWithMetadata(
          parsed.data.targetFolderId,
          'campus-media'
        );
        if (targetFolderMeta && targetFolderMeta.name !== 'campus-media') {
          const { error: moveSyncErr } = await supabase
            .from('campus_media')
            .update({ event_title: targetFolderMeta.name })
            .eq('drive_file_id', itemId);
          if (moveSyncErr) {
            return NextResponse.json(
              { error: 'Drive file moved, but syncing album folder record failed.' },
              { status: 500 }
            );
          }
        }
      }
    }

    return NextResponse.json({ item: updated });
  } catch (err: unknown) {
    console.error('Drive item PATCH error:', err);
    return NextResponse.json(
      { error: getErrorMessage(err, 'Failed to update Drive item.') },
      { status: 500 }
    );
  }
}
