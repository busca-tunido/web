import { z } from 'zod';
import type { paths } from '@/lib/api-schema';
import type { CreateProposalDto, CreateReportDto } from '@/lib/types';
import { createPensionSchema, genderPreferenceEnum } from './landlord-pensions.schema';

export const reportReasonEnum = z.enum(
  [
    'FRAUD_OR_SCAM',
    'INACCURATE_PRICE',
    'MISLEADING_PHOTOS',
    'HOUSE_RULES_VIOLATION',
    'PROPERTY_UNAVAILABLE',
    'INAPPROPRIATE_CONTENT',
  ],
  {
    message: 'Selecciona un motivo de reporte válido',
  },
);
export type ReportReasonEnum = z.infer<typeof reportReasonEnum>;

export const proposalTypeEnum = z.enum(
  ['AMENITIES_UPDATE', 'BASIC_INFO', 'LOCATION_UPDATE', 'FULL_UPDATE'],
  {
    message: 'Selecciona un tipo de propuesta válido',
  },
);
export type ProposalTypeEnum = z.infer<typeof proposalTypeEnum>;

export const flagReportSchema = z.object({
  pensionId: z.string().regex(/^[a-f\d]{24}$/i, 'ID de pensión inválido'),
  reason: reportReasonEnum,
  description: z
    .string()
    .trim()
    .min(10, 'La descripción debe tener al menos 10 caracteres')
    .max(1000, 'La descripción no puede superar los 1000 caracteres'),
}) satisfies z.ZodType<CreateReportDto>;

type PensionFilterQuery = NonNullable<paths['/pensions']['get']['parameters']['query']>;
export const pensionFilterSchema = z.object({
  search: z.string().trim().max(100).optional(),
  city: z.string().trim().max(60).optional(),
  neighborhood: z.string().trim().max(60).optional(),
  universityId: z.cuid('ID de universidad inválido').optional(),
  minPrice: z.number().min(0).max(2_000_000).optional(),
  maxPrice: z.number().min(0).max(2_000_000).optional(),
  genderPreference: genderPreferenceEnum.optional(),
  amenities: z.array(z.string()).optional(),
  roomType: z.enum(['SINGLE', 'SHARED', 'STUDIO']).optional(),
  hasPrivateBathroom: z.boolean().optional(),
  includesMeals: z.boolean().optional(),
  minBeds: z.number().int().min(1).optional(),
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(50).default(12),
  latitude: z.number().min(-56).max(-17).optional(),
  longitude: z.number().min(-110).max(-66).optional(),
  radiusKm: z.number().min(1).max(100).optional(),
  minLat: z.number().optional(),
  maxLat: z.number().optional(),
  minLng: z.number().optional(),
  maxLng: z.number().optional(),
  sortBy: z.enum(['relevance', 'distance', 'rating', 'price_asc', 'price_desc']).optional(),
  view: z.enum(['full', 'card', 'map']).optional(),
  ratingTier: z.enum(['high', 'medium', 'low', 'unreviewed']).optional(),
  onlyAvailable: z.boolean().optional(),
  internetIncluded: z.boolean().optional(),
  petsAllowed: z.boolean().optional(),
  guestsAllowed: z.boolean().optional(),
  smokingAllowed: z.boolean().optional(),
  noCurfew: z.boolean().optional(),
  waterIncluded: z.boolean().optional(),
  electricityIncluded: z.boolean().optional(),
  gasIncluded: z.boolean().optional(),
}) satisfies z.ZodType<PensionFilterQuery>;

const proposedChangesSchema = createPensionSchema
  .pick({
    title: true,
    description: true,
    address: true,
    city: true,
    neighborhood: true,
    baseMonthlyPrice: true,
    deposit: true,
    curfewTime: true,
    quietHoursStart: true,
    quietHoursEnd: true,
  })
  .partial()
  .extend({
    waterIncluded: z.boolean().optional(),
    electricityIncluded: z.boolean().optional(),
    gasIncluded: z.boolean().optional(),
    internetIncluded: z.boolean().optional(),
    guestsAllowed: z.boolean().optional(),
    smokingAllowed: z.boolean().optional(),
    petsAllowed: z.boolean().optional(),
    amenitiesToAdd: createPensionSchema.shape.amenitySlugs,
    amenitiesToRemove: createPensionSchema.shape.amenitySlugs,
  })
  .strict();

export const editProposalSchema = z.object({
  proposedChanges: proposedChangesSchema,
  submissionNotes: z.string().trim().max(500).optional(),
  type: proposalTypeEnum,
}) satisfies z.ZodType<CreateProposalDto>;

export const suggestEditFormSchema = z.object({
  submissionNotes: z
    .string()
    .trim()
    .min(5, 'Por favor incluye una breve explicación (mínimo 5 caracteres)')
    .max(500, 'Las notas no pueden superar los 500 caracteres'),
});

export type FlagReportInput = z.infer<typeof flagReportSchema>;
export type EditProposalInput = z.infer<typeof editProposalSchema>;
export type PensionFilterInput = z.infer<typeof pensionFilterSchema>;
export type SuggestEditFormInput = z.infer<typeof suggestEditFormSchema>;
