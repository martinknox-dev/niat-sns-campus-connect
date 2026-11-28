import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { driveItemPatchSchema } from '@/lib/validations';
import {
  DRIVE_FOLDER_MIME,
  getDriveFileMetadata,
  isCampusMediaAuthority,
  isDriveConfigured,
  moveDriveItem,
  renameDriveItem,
} from '@/lib/googleDrive';

const DRIVE_ID_REGEX = /^[a-zA-Z0-9_-]{10,120}$/;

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

    const beforeMeta = await getDriveFileMetadata(itemId);
    if (!beforeMeta) {
      return NextResponse.json({ error: 'Drive item not found.' }, { status: 404 });
    }

    let updated = beforeMeta;

    if (parsed.data.newName) {
      updated = await renameDriveItem({
        itemId,
        newName: parsed.data.newName,
      });

      if (beforeMeta.mimeType === DRIVE_FOLDER_MIME) {
        await supabase
          .from('campus_media')
          .update({ event_title: updated.name })
          .eq('event_title', beforeMeta.name);
      } else {
        await supabase
          .from('campus_media')
          .update({ title: updated.name })
          .eq('drive_file_id', itemId);
      }
    }

    if (parsed.data.targetFolderId) {
      updated = await moveDriveItem({
        itemId,
        targetFolderId: parsed.data.targetFolderId,
        removeParentId: parsed.data.removeParentId,
      });

      if (beforeMeta.mimeType !== DRIVE_FOLDER_MIME) {
        const targetFolderMeta = await getDriveFileMetadata(parsed.data.targetFolderId);
        if (targetFolderMeta && targetFolderMeta.name !== 'campus-media') {
          await supabase
            .from('campus_media')
            .update({ event_title: targetFolderMeta.name })
            .eq('drive_file_id', itemId);
        }
      }
    }

    return NextResponse.json({ item: updated });
  } catch (err: any) {
    console.error('Drive item PATCH error:', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to update Drive item.' },
      { status: 500 }
    );
  }
}
