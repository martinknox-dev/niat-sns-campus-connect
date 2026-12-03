import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { driveCreateFolderSchema, DRIVE_ID_REGEX } from '@/lib/validations';
import { getErrorMessage } from '@/lib/utils';
import {
  createDriveFolder,
  getUserMediaAccessServer,
  isCampusMediaAuthority,
  isDriveConfigured,
  listDriveFolderContents,
} from '@/lib/googleDrive';

export async function GET(request: NextRequest) {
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

    const access = await getUserMediaAccessServer(supabase, user.id);
    if (!access.drive && !access.manage) {
      return NextResponse.json(
        { error: 'You do not have permission to browse Campus Drive folders.' },
        { status: 403 }
      );
    }

    const rawFolderId = request.nextUrl.searchParams.get('folderId');
    const folderId = rawFolderId?.trim() || null;
    if (folderId && !DRIVE_ID_REGEX.test(folderId)) {
      return NextResponse.json({ error: 'Invalid folder ID.' }, { status: 400 });
    }
    const result = await listDriveFolderContents(folderId, 'campus-media');
    return NextResponse.json({
      ...result,
      quota: {
        ...result.quota,
        accountEmail: access.manage ? result.quota.accountEmail : null,
      },
    });
  } catch (err: unknown) {
    console.error('Drive explorer GET error:', err);
    return NextResponse.json(
      { error: getErrorMessage(err, 'Failed to load Drive folder.') },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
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
        { error: 'Only campus authorities can create Drive folders.' },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = driveCreateFolderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid folder details.' },
        { status: 400 }
      );
    }

    const folder = await createDriveFolder({
      ...parsed.data,
      scopeBucket: 'campus-media',
    });
    return NextResponse.json({ folder }, { status: 201 });
  } catch (err: unknown) {
    console.error('Drive explorer POST error:', err);
    return NextResponse.json(
      { error: getErrorMessage(err, 'Failed to create folder.') },
      { status: 500 }
    );
  }
}
