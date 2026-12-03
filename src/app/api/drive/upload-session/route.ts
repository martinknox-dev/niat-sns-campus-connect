import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { validateDriveFileSpec } from '@/lib/storage';
import { driveUploadSessionSchema } from '@/lib/validations';
import { getErrorMessage } from '@/lib/utils';
import {
  getUserMediaAccessServer,
  initiateDriveResumableUpload,
  isDriveConfigured,
} from '@/lib/googleDrive';

export async function POST(request: NextRequest) {
  try {
    if (!isDriveConfigured()) {
      return NextResponse.json(
        {
          error:
            'Google Shared Drive credentials are not configured on the server (.env.local).',
        },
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
        { error: 'Authentication required to upload files.' },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = driveUploadSessionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid upload metadata.' },
        { status: 400 }
      );
    }

    const { fileName, mimeType, fileSize, bucket, eventTitle } = parsed.data;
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
        return NextResponse.json(
          { error: 'You do not have permission to upload Campus Media.' },
          { status: 403 }
        );
      }

      if (seasonRes.error || !seasonRes.data?.is_open) {
        return NextResponse.json(
          { error: 'Campus Media uploads are currently closed for this season.' },
          { status: 403 }
        );
      }

      const trimmedEventTitle = eventTitle?.trim();
      if (!trimmedEventTitle) {
        return NextResponse.json(
          { error: 'An active Campus Media event album must be selected before uploading.' },
          { status: 400 }
        );
      }

      const { data: matchingEvents, error: eventLookupError } = await supabase
        .from('media_events')
        .select('id, is_open, closes_at')
        .eq('title', trimmedEventTitle)
        .limit(1);

      if (eventLookupError) {
        return NextResponse.json(
          { error: 'Unable to verify media event upload window.' },
          { status: 500 }
        );
      }

      const targetEvent = matchingEvents?.[0];
      const isPastClose =
        Boolean(targetEvent?.closes_at) &&
        new Date(targetEvent!.closes_at!).getTime() <= Date.now();
      if (!targetEvent || !targetEvent.is_open || isPastClose) {
        return NextResponse.json(
          { error: 'Submissions for this event album are closed or unavailable.' },
          { status: 403 }
        );
      }
    }

    const specError = validateDriveFileSpec({
      bucket,
      fileName,
      mimeType,
      fileSize,
    });
    if (specError) {
      return NextResponse.json({ error: specError }, { status: 400 });
    }

    const normalizedMime = mimeType.toLowerCase();
    const isPdfFallback =
      bucket === 'learning-resources' &&
      fileName.toLowerCase().endsWith('.pdf') &&
      (!normalizedMime ||
        normalizedMime === 'application/pdf' ||
        normalizedMime === 'application/octet-stream');

    const origin = request.headers.get('origin');
    const { uploadUrl } = await initiateDriveResumableUpload({
      fileName,
      mimeType: isPdfFallback && !normalizedMime ? 'application/pdf' : normalizedMime,
      fileSize,
      bucket,
      eventTitle,
      origin,
      requestOrigin: request.nextUrl.origin,
      uploadedBy: user.id,
    });

    return NextResponse.json({ uploadUrl });
  } catch (err: unknown) {
    console.error('Drive upload-session error:', err);
    return NextResponse.json(
      { error: getErrorMessage(err, 'Failed to initiate Google Drive upload session.') },
      { status: 500 }
    );
  }
}
