import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { driveFinalizeSchema } from '@/lib/validations';
import {
  finalizeDriveUpload,
  getDriveFileMetadata,
  isDriveConfigured,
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

    const { fileId } = parsed.data;
    const metadata = await getDriveFileMetadata(fileId);
    if (!metadata) {
      return NextResponse.json(
        { error: 'Uploaded file could not be found in Shared Drive.' },
        { status: 404 }
      );
    }

    if (metadata.appProperties?.uploadedBy && metadata.appProperties.uploadedBy !== user.id) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('system_role')
        .eq('id', user.id)
        .maybeSingle();

      if (profile?.system_role !== 'developer' && profile?.system_role !== 'faculty') {
        return NextResponse.json(
          { error: 'Permission denied for finalizing this upload.' },
          { status: 403 }
        );
      }
    }

    const result = await finalizeDriveUpload({ fileId });
    return NextResponse.json(result);
  } catch (err: any) {
    console.error('Drive finalize error:', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to finalize Shared Drive file.' },
      { status: 500 }
    );
  }
}
