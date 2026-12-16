import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createRouteClient, getAuthUser } from '@/lib/supabase-server';

// Column list excludes user_id: the client never needs it, and RLS already
// scopes rows to auth.uid().
const PERSON_COLUMNS =
  'id, display_name, avatar_emoji, circles, tags, notes, created_at, updated_at';

// Limits mirror the persons table (display_name VARCHAR(100), avatar_emoji VARCHAR(10)).
const CreatePersonSchema = z.object({
  display_name: z.string().trim().min(1).max(100),
  avatar_emoji: z.string().max(10).nullish(),
  circles:      z.array(z.string().trim().min(1)).default([]),
  tags:         z.array(z.string().trim().min(1)).default([]),
  notes:        z.string().nullish(),
});

function unauthorized() {
  return NextResponse.json(
    { error: 'Unauthorized', code: 'AUTH_REQUIRED' },
    { status: 401 },
  );
}

function dbError(err: unknown) {
  const message =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message: unknown }).message)
      : 'Unknown error';
  return NextResponse.json({ error: message, code: 'DB_ERROR' }, { status: 500 });
}

// Next.js passes the request; kept so callers (and tests) can invoke GET(req).
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function GET(_req: NextRequest) {
  const supabase = await createRouteClient();
  const user = await getAuthUser(supabase);
  if (!user) return unauthorized();

  const { data, error } = await supabase
    .from('persons')
    .select(PERSON_COLUMNS)
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });

  if (error) return dbError(error);

  return NextResponse.json({ persons: data ?? [] });
}

export async function POST(req: NextRequest) {
  const supabase = await createRouteClient();
  const user = await getAuthUser(supabase);
  if (!user) return unauthorized();

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON body', code: 'VALIDATION_ERROR' },
      { status: 400 },
    );
  }

  const parsed = CreatePersonSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid request', code: 'VALIDATION_ERROR', issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const { data, error } = await supabase
    .from('persons')
    .insert({ ...parsed.data, user_id: user.id })
    .select(PERSON_COLUMNS)
    .single();

  if (error) return dbError(error);

  return NextResponse.json(data, { status: 201 });
}
