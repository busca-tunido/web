import { z } from 'zod';
import type { CreatePensionDto } from '@/lib/types';
import { PHONE_REGEX } from './auth.schema';
import { imageUrlSchema } from './image-url.schema';

export const genderPreferenceEnum = z.enum(['ANY', 'FEMALE_ONLY', 'MALE_ONLY'], {
  message: 'Selecciona una preferencia de género válida',
});
export type GenderPreferenceEnum = z.infer<typeof genderPreferenceEnum>;

const timeOfDay = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Usa el formato HH:mm');
const pensionPrice = z.number().int().min(0).max(2_000_000);
const pensionDeposit = z.number().int().min(0).max(1_500_000);
const roomPrice = z.number().int().min(0).max(1_200_000);

export const createPensionSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'El título debe tener al menos 3 caracteres')
    .max(100, 'El título no puede exceder 100 caracteres'),
  description: z.string().trim().max(1500, 'La descripción no puede exceder 1500 caracteres'),
  address: z.string().trim().max(120),
  city: z.string().trim().max(60),
  neighborhood: z.string().trim().max(60),
  latitude: z.number(),
  longitude: z.number(),
  baseMonthlyPrice: pensionPrice,
  deposit: pensionDeposit.optional(),
  currency: z.string().default('CLP'),
  waterIncluded: z.boolean().default(true),
  electricityIncluded: z.boolean().default(true),
  gasIncluded: z.boolean().default(true),
  internetIncluded: z.boolean().default(true),
  guestsAllowed: z.boolean().default(false),
  smokingAllowed: z.boolean().default(false),
  petsAllowed: z.boolean().default(false),
  genderPreference: genderPreferenceEnum.default('ANY'),
  curfewTime: timeOfDay.optional(),
  quietHoursStart: timeOfDay.optional(),
  quietHoursEnd: timeOfDay.optional(),
  amenitySlugs: z.array(z.string().regex(/^[a-z0-9-]+$/)).optional(),
  nearbyUniversityId: z.cuid('ID de universidad inválido').optional(),
  distanceMeters: z.number().optional(),
  contactName: z.string().max(100).optional(),
  contactPhone: z.string().max(30).optional(),
  contactWhatsapp: z.string().max(30).optional(),
  contactEmail: z.string().max(120).optional(),
  images: z.array(imageUrlSchema).max(12).optional(),
}) satisfies z.ZodType<CreatePensionDto>;

export const pensionEditorFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'El título de la pensión debe tener al menos 3 caracteres')
    .max(100, 'El título no puede superar los 100 caracteres'),
  description: z
    .string()
    .trim()
    .min(10, 'La descripción debe tener al menos 10 caracteres')
    .max(1500, 'La descripción no puede superar los 1500 caracteres'),
  address: createPensionSchema.shape.address.min(
    3,
    'Ingresa una dirección válida (mín. 3 caracteres)',
  ),
  city: createPensionSchema.shape.city.min(2, 'Selecciona o ingresa la ciudad donde se ubica'),
  neighborhood: createPensionSchema.shape.neighborhood.min(
    2,
    'Ingresa la comuna o barrio (ej. San Joaquín, Centro)',
  ),
  baseMonthlyPrice: z
    .string()
    .trim()
    .refine(
      (val) => val.length > 0 && pensionPrice.safeParse(Number(val)).success,
      'Ingresa un valor mensual de arriendo base válido en CLP',
    ),
  deposit: z
    .string()
    .trim()
    .optional()
    .refine(
      (val) => !val || pensionDeposit.safeParse(Number(val)).success,
      'Ingresa un monto de garantía válido hasta $1.500.000 CLP',
    ),
});

export const roomEditorFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'El nombre de la habitación debe tener al menos 3 caracteres')
    .max(80, 'El nombre de la habitación no puede superar los 80 caracteres'),
  roomNumber: z
    .string()
    .trim()
    .max(20, 'El número o identificador no puede superar los 20 caracteres')
    .optional(),
  description: z
    .string()
    .trim()
    .max(800, 'La descripción no puede superar los 800 caracteres')
    .optional(),
  monthlyPrice: z
    .string()
    .trim()
    .refine(
      (val) => val.length > 0 && roomPrice.safeParse(Number(val)).success,
      'Ingresa un valor mensual de arriendo válido en CLP',
    ),
  deposit: z
    .string()
    .trim()
    .optional()
    .refine(
      (val) => !val || roomPrice.safeParse(Number(val)).success,
      'Ingresa un depósito válido hasta $1.200.000 CLP',
    ),
});

export const contactSettingsSchema = z.object({
  contactName: z
    .string()
    .trim()
    .min(2, 'Ingresa el nombre del anfitrión (mínimo 2 caracteres)')
    .max(100, 'El nombre no puede superar los 100 caracteres'),
  contactPhone: z
    .string()
    .trim()
    .min(1, 'Ingresa un WhatsApp o teléfono de contacto válido')
    .max(30, 'El teléfono de contacto no puede superar los 30 caracteres')
    .refine((val) => PHONE_REGEX.test(val), {
      message: 'Ingresa un número telefónico chileno válido (ej: +56 9 1234 5678)',
    }),
});

export type CreatePensionInput = z.infer<typeof createPensionSchema>;
export type PensionEditorFormInput = z.infer<typeof pensionEditorFormSchema>;
export type RoomEditorFormInput = z.infer<typeof roomEditorFormSchema>;
export type ContactSettingsInput = z.infer<typeof contactSettingsSchema>;
