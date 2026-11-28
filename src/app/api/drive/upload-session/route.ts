import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { BUCKET_CONFIG } from '@/lib/storage';
import { driveUploadSessionSchema } from '@/lib/validations';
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
      const access = await getUserMediaAccessServer(supabase, user.id);
      if (!access.upload && !access.manage) {
        return NextResponse.json(
          { error: 'You do not have permission to upload Campus Media.' },
          { status: 403 }
        );
      }
    }

    const config = BUCKET_CONFIG[bucket];
    if (fileSize > config.maxSizeBytes) {
      return NextResponse.json(
        {
          error: `File "${fileName}" exceeds the ${config.maxSizeLabel} limit.`,
        },
        { status: 400 }
      );
    }

    const normalizedMime = mimeType.toLowerCase();
    const isPdfFallback =
      bucket === 'learning-resources' && fileName.toLowerCase().endsWith('.pdf');
    const isAllowedMime =
      isPdfFallback || config.acceptedMimePrefixes.includes(normalizedMime);

    if (!isAllowedMime) {
      return NextResponse.json(
        {
          error: `Unsupported file type. Allowed: ${config.friendlyTypes}.`,
        },
        { status: 400 }
      );
    }

    const origin = request.headers.get('origin');
    const { uploadUrl } = await initiateDriveResumableUpload({
      fileName,
      mimeType: isPdfFallback && !normalizedMime ? 'application/pdf' : normalizedMime,
      fileSize,
      bucket,
      eventTitle,
      origin,
      uploadedBy: user.id,
    });

    return NextResponse.json({ uploadUrl });
  } catch (err: any) {
    console.error('Drive upload-session error:', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to initiate Google Drive upload session.' },
      { status: 500 }
    );
  }
}
