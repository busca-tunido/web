import type { NextResponse } from 'next/server';
import { createSession } from '../create-session';

export function POST(request: Request): Promise<NextResponse> {
  return createSession(request, '/auth/register');
}
