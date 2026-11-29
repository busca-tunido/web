import { z } from 'zod';
import type { CreateReviewDto } from '@/lib/types';
import { imageUrlSchema } from './image-url.schema';

export const stayDurationCategoryEnum = z.enum(
  ['FEW_DAYS', 'FEW_WEEKS', 'ONE_SEMESTER', 'ONE_YEAR', 'MORE_THAN_A_YEAR'],
  {
    message: 'Selecciona una duración de estancia válida',
  },
);
export type StayDurationCategoryEnum = z.infer<typeof stayDurationCategoryEnum>;

const reviewRating = z
  .number()
  .int('La calificación debe ser un número entero')
  .min(1, 'La calificación mínima es 1')
  .max(5, 'La calificación máxima es 5');

export const createReviewSchema = z.object({
  overallRating: reviewRating,
  comment: z
    .string()
    .trim()
    .min(15, 'Tu reseña debe tener al menos 15 caracteres')
    .max(1000, 'Tu reseña no puede exceder los 1000 caracteres'),
  images: z.array(imageUrlSchema).max(3, 'Máximo 3 imágenes permitidas').optional(),
  cleanlinessRating: reviewRating.optional(),
  landlordRating: reviewRating.optional(),
  quietnessRating: reviewRating.optional(),
  wifiRating: reviewRating.optional(),
  stayDurationCategory: stayDurationCategoryEnum.optional(),
}) satisfies z.ZodType<CreateReviewDto>;

export const updateReviewSchema = createReviewSchema.partial();

export const publishReviewFormSchema = z.object({
  overallRating: reviewRating,
  stayDuration: stayDurationCategoryEnum,
  comment: createReviewSchema.shape.comment,
});

export type CreateReviewInput = z.infer<typeof createReviewSchema>;
export type UpdateReviewInput = z.infer<typeof updateReviewSchema>;
export type PublishReviewFormInput = z.infer<typeof publishReviewFormSchema>;
