import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

// Mock BEFORE imports
vi.mock('@knoty/api-client', () => ({
  createServerClient: vi.fn(),
}));
vi.mock('next/headers', () => ({
  cookies: vi.fn().mockResolvedValue({ getAll: () => [], set: vi.fn() }),
}));

import { GET, POST } from '../route';
import { createServerClient } from '@knoty/api-client';

const mockUser = { id: 'test-uid-123' };

function makeSupabaseMock(overrides: Record<string, unknown> = {}) {
  return {
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: mockUser }, error: null }),
    },
    from: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    insert: vi.fn().mockReturnThis(),
    single: vi.fn().mockResolvedValue({ data: null, error: null }),
    ...overrides,
  };
}

describe('GET /api/persons', () => {
  beforeEach(() => {
    vi.mocked(createServerClient).mockReturnValue(makeSupabaseMock({
      order: vi.fn().mockResolvedValue({
        data: [
          { id: 'p1', display_name: '小明', avatar_emoji: '😊', circles: ['班上'], tags: [], notes: null, created_at: '2026-01-01', updated_at: '2026-01-01' },
        ],
        error: null,
      }),
    }) as never);
  });

  it('returns persons list for authenticated user', async () => {
    const req = new NextRequest('http://localhost/api/persons');
    const res = await GET(req);
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.persons).toHaveLength(1);
    expect(body.persons[0].display_name).toBe('小明');
  });

  it('returns 401 when not authenticated', async () => {
    vi.mocked(createServerClient).mockReturnValue(makeSupabaseMock({
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: null }) },
    }) as never);
    const req = new NextRequest('http://localhost/api/persons');
    const res = await GET(req);
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.code).toBe('AUTH_REQUIRED');
  });
});

describe('POST /api/persons', () => {
  it('returns 400 on invalid body', async () => {
    vi.mocked(createServerClient).mockReturnValue(makeSupabaseMock() as never);
    const req = new NextRequest('http://localhost/api/persons', {
      method: 'POST',
      body: JSON.stringify({ display_name: '' }), // empty name — invalid
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe('VALIDATION_ERROR');
  });

  it('creates person and returns 201', async () => {
    const created = { id: 'new-id', display_name: '學姐', avatar_emoji: null, circles: ['社團'], tags: [], notes: null, created_at: '2026-01-01', updated_at: '2026-01-01' };
    vi.mocked(createServerClient).mockReturnValue(makeSupabaseMock({
      single: vi.fn().mockResolvedValue({ data: created, error: null }),
    }) as never);
    const req = new NextRequest('http://localhost/api/persons', {
      method: 'POST',
      body: JSON.stringify({ display_name: '學姐', circles: ['社團'] }),
    });
    const res = await POST(req);
    expect(res.status).toBe(201);
    expect((await res.json()).display_name).toBe('學姐');
  });
});
