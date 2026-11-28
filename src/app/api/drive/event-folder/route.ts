import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import {
  ensureCampusMediaEventFolder,
  isCampusMediaAuthority,
  isDriveConfigured,
} from '@/lib/googleDrive';

const createEventFolderSchema = z.object({
  eventTitle: z
    .string()
    .trim()
    .min(3, 'Event name must be at least 3 characters.')
    .max(150, 'Event name cannot exceed 150 characters.'),
});

export async function POST(request: NextRequest) {
  try {
    if (!isDriveConfigured()) {
      return NextResponse.json({ folderId: null, skipped: true });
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
        { error: 'Only Media Hub managers can create event Drive folders.' },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = createEventFolderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid event title.' },
        { status: 400 }
      );
    }

    const folderId = await ensureCampusMediaEventFolder(parsed.data.eventTitle);
    return NextResponse.json({ folderId }, { status: 201 });
  } catch (err: any) {
    console.error('Event Drive folder creation error:', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to create event folder on Google Drive.' },
      { status: 500 }
    );
  }
}
