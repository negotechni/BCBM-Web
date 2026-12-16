import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/supabase/errors';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export async function POST() {
  try {
    const supabase = await createServerSupabaseClient();
    await supabase.auth.signOut();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
