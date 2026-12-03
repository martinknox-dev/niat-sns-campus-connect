import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { validateDriveFileSpec } from '@/lib/storage';
import { driveFinalizeSchema } from '@/lib/validations';
import { getErrorMessage } from '@/lib/utils';
import {
  assertDriveItemInRoot,
  deleteDriveFile,
  finalizeDriveUpload,
  getDriveFileMetadata,
  getUserMediaAccessServer,
  isDriveConfigured,
  verifyDriveFileMagicBytes,
} from '@/lib/googleDrive';

export async function POST(request: NextRequest) {
  try {
    if (!isDriveConfigured()) {
      return NextResponse.json(
        { error: 'Google Shared Drive is not configured on the server.' },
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

    const body = await request.json().catch(() => null);
    const parsed = driveFinalizeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid finalize payload.' },
        { status: 400 }
      );
    }

    const { fileId, bucket } = parsed.data;

    try {
      await assertDriveItemInRoot(fileId, bucket);
    } catch {
      return NextResponse.json(
        { error: 'Uploaded file is outside the configured Shared Drive bucket folder.' },
        { status: 403 }
      );
    }

    const metadata = await getDriveFileMetadata(fileId);
    if (!metadata) {
      return NextResponse.json(
        { error: 'Uploaded file could not be found in Shared Drive.' },
        { status: 404 }
      );
    }

    if (
      metadata.appProperties?.uploadedBy !== user.id ||
      metadata.appProperties?.bucket !== bucket
    ) {
      return NextResponse.json(
        { error: 'Permission denied for finalizing this upload.' },
        { status: 403 }
      );
    }

    if (bucket === 'campus-media') {
      const [access, seasonRes] = await Promise.all([
        getUserMediaAccessServer(supabase, user.id),
        supabase
          .from('media_season_config')
          .select('is_open')
          .eq('id', true)
          .maybeSingle(),
      ]);

      if (!access.upload && !access.manage) {
        await deleteDriveFile(fileId).catch(() => {});
        return NextResponse.json(
          { error: 'You do not have permission to upload Campus Media.' },
          { status: 403 }
        );
      }

      if (seasonRes.error || !seasonRes.data?.is_open) {
        await deleteDriveFile(fileId).catch(() => {});
        return NextResponse.json(
          { error: 'Campus Media uploads are currently closed for this season.' },
          { status: 403 }
        );
      }

      const eventTitle = metadata.appProperties?.eventTitle?.trim();
      if (!eventTitle) {
        await deleteDriveFile(fileId).catch(() => {});
        return NextResponse.json(
          { error: 'Missing active event album binding on upload.' },
          { status: 403 }
        );
      }

      const { data: matchingEvents, error: eventErr } = await supabase
        .from('media_events')
        .select('id, is_open, closes_at')
        .eq('title', eventTitle)
        .limit(1);

      const targetEvent = matchingEvents?.[0];
      const isPastClose =
        Boolean(targetEvent?.closes_at) &&
        new Date(targetEvent!.closes_at!).getTime() <= Date.now();
      if (eventErr || !targetEvent || !targetEvent.is_open || isPastClose) {
        await deleteDriveFile(fileId).catch(() => {});
        return NextResponse.json(
          { error: 'Submissions for this event album are closed or unavailable.' },
          { status: 403 }
        );
      }
    }

    const specError = validateDriveFileSpec({
      bucket,
      fileName: metadata.name || '',
      mimeType: metadata.mimeType || '',
      fileSize: Number(metadata.size || 0),
    });

    if (specError) {
      try {
        await deleteDriveFile(fileId);
      } catch (cleanupErr) {
        console.error('Failed to clean up invalid Drive upload:', cleanupErr);
      }
      return NextResponse.json(
        {
          error: `${specError} Uploaded file was removed.`,
        },
        { status: 400 }
      );
    }

    const validMagic = await verifyDriveFileMagicBytes(fileId, bucket);
    if (!validMagic) {
      try {
        await deleteDriveFile(fileId);
      } catch (cleanupErr) {
        console.error('Failed to clean up spoofed Drive upload:', cleanupErr);
      }
      return NextResponse.json(
        {
          error:
            'Uploaded file signature does not match an allowed file format. File was removed.',
        },
        { status: 400 }
      );
    }

    const result = await finalizeDriveUpload({ fileId, bucket });
    return NextResponse.json(result);
  } catch (err: unknown) {
    console.error('Drive finalize error:', err);
    return NextResponse.json(
      { error: getErrorMessage(err, 'Failed to finalize Shared Drive file.') },
      { status: 500 }
    );
  }
}
