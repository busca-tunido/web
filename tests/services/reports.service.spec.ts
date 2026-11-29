import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isApiError, isApiSuccess } from '@/lib/api-response';
import type { DeleteReportResponse, ReportDto } from '@/lib/types';

const { mockApiGet, mockApiPost, mockApiPatch, mockApiDelete } = vi.hoisted(() => ({
  mockApiGet: vi.fn(),
  mockApiPost: vi.fn(),
  mockApiPatch: vi.fn(),
  mockApiDelete: vi.fn(),
}));

vi.mock('@/lib/api-fetch', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api-fetch')>();
  return {
    ...actual,
    apiFetch: {
      ...actual.apiFetch,
      GET: mockApiGet,
      POST: mockApiPost,
      PATCH: mockApiPatch,
      DELETE: mockApiDelete,
    },
  };
});

import { reportsService } from '@/services/reports.service';

const sampleReport: ReportDto = {
  id: 'rep-123',
  pensionId: 'pen-456',
  userId: 'usr-789',
  reason: 'INACCURATE_PRICE',
  description: 'El precio publicado no coincide.',
  status: 'PENDING',
  createdAt: '2026-11-02T01:00:00.000Z',
  updatedAt: '2026-11-02T01:00:00.000Z',
  deletedAt: null,
};

describe('reportsService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetches reports with optional filter query', async () => {
    mockApiGet.mockResolvedValue({
      data: {
        success: true,
        statusCode: 200,
        timestamp: '2026-11-02T01:00:00.000Z',
        data: [sampleReport],
      },
      error: undefined,
      response: new Response(null, { status: 200 }),
    });

    const result = await reportsService.fetchReports({ status: 'PENDING' });

    expect(mockApiGet).toHaveBeenCalledWith('/reports', {
      params: { query: { status: 'PENDING' } },
    });
    expect(isApiSuccess(result)).toBe(true);
    if (isApiSuccess(result)) {
      expect(result.data).toEqual([sampleReport]);
    }
  });

  it('submits a new report via POST /reports', async () => {
    mockApiPost.mockResolvedValue({
      data: {
        success: true,
        statusCode: 201,
        timestamp: '2026-11-02T01:00:00.000Z',
        data: sampleReport,
      },
      error: undefined,
      response: new Response(null, { status: 201 }),
    });

    const payload = {
      pensionId: 'pen-456',
      reason: 'INACCURATE_PRICE' as const,
      description: 'El precio publicado no coincide.',
    };
    const result = await reportsService.submitReport(payload);

    expect(mockApiPost).toHaveBeenCalledWith('/reports', { body: payload });
    expect(isApiSuccess(result)).toBe(true);
    if (isApiSuccess(result)) {
      expect(result.data.id).toBe('rep-123');
    }
  });

  it('updates report status via PATCH /reports/{id}', async () => {
    const resolvedReport: ReportDto = {
      ...sampleReport,
      status: 'RESOLVED',
      resolutionNotes: 'Corregido por el arrendador.',
    };
    mockApiPatch.mockResolvedValue({
      data: {
        success: true,
        statusCode: 200,
        timestamp: '2026-11-02T01:00:00.000Z',
        data: resolvedReport,
      },
      error: undefined,
      response: new Response(null, { status: 200 }),
    });

    const result = await reportsService.updateReportStatus('rep-123', {
      status: 'RESOLVED',
      resolutionNotes: 'Corregido por el arrendador.',
    });

    expect(mockApiPatch).toHaveBeenCalledWith('/reports/{id}', {
      params: { path: { id: 'rep-123' } },
      body: {
        status: 'RESOLVED',
        resolutionNotes: 'Corregido por el arrendador.',
      },
    });
    expect(isApiSuccess(result)).toBe(true);
    if (isApiSuccess(result)) {
      expect(result.data.status).toBe('RESOLVED');
    }
  });

  it('deletes a report via DELETE /reports/{id} and returns DeleteReportResponse', async () => {
    const deletedPayload: DeleteReportResponse = {
      id: 'rep-123',
      deleted: true,
    };
    mockApiDelete.mockResolvedValue({
      data: {
        success: true,
        statusCode: 200,
        timestamp: '2026-11-02T01:00:00.000Z',
        data: deletedPayload,
      },
      error: undefined,
      response: new Response(null, { status: 200 }),
    });

    const result = await reportsService.deleteReport('rep-123');

    expect(mockApiDelete).toHaveBeenCalledWith('/reports/{id}', {
      params: { path: { id: 'rep-123' } },
    });
    expect(isApiSuccess(result)).toBe(true);
    if (isApiSuccess(result)) {
      expect(result.data).toEqual({ id: 'rep-123', deleted: true });
    }
  });

  it('returns ApiError when DELETE /reports/{id} fails with 403 or 404', async () => {
    mockApiDelete.mockResolvedValue({
      data: undefined,
      error: {
        success: false,
        statusCode: 403,
        timestamp: '2026-11-02T01:00:00.000Z',
        path: '/reports/rep-123',
        message: 'Forbidden',
        errorCode: 'FORBIDDEN',
      },
      response: new Response(null, { status: 403 }),
    });

    const result = await reportsService.deleteReport('rep-123');

    expect(isApiError(result)).toBe(true);
    if (isApiError(result)) {
      expect(result.statusCode).toBe(403);
      expect(result.errorType).toBe('FORBIDDEN');
    }
  });
});
