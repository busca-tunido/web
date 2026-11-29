import { z } from 'zod';

export const PHONE_REGEX = /^(?:\+?56)?\s?0?9\s?(?:\d{4}\s?\d{4}|\d{8})$/;
const namePattern = /^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s'-]+$/;
const registerEmail = z.string().trim().email('Ingresa un correo electrónico válido').max(100);
const registerPassword = z
  .string()
  .min(8, 'La contraseña debe tener al menos 8 caracteres')
  .max(72);
const firstName = z
  .string()
  .trim()
  .min(2, 'El nombre debe tener al menos 2 caracteres')
  .max(40)
  .regex(namePattern, 'El nombre solo debe contener letras');
const lastName = z
  .string()
  .trim()
  .min(2, 'El apellido debe tener al menos 2 caracteres')
  .max(40)
  .regex(namePattern, 'El apellido solo debe contener letras');

export const emailCheckSchema = z.object({
  email: z.string().trim().email('Ingresa un correo electrónico válido'),
});

export const loginSchema = z.object({
  email: emailCheckSchema.shape.email.max(255),
  password: z.string().min(1, 'Ingresa tu contraseña').max(72),
});

export const studentRegisterSchema = z.object({
  email: registerEmail,
  password: registerPassword,
  firstName,
  lastName,
  phone: z
    .string()
    .trim()
    .max(16)
    .optional()
    .refine((val) => !val || PHONE_REGEX.test(val), {
      message: 'Ingresa un número telefónico válido (ej: +56912345678)',
    }),
  universityId: z.cuid('Selecciona una universidad válida'),
  termsAccepted: z.boolean().refine((val) => val === true, {
    message: 'Debes aceptar los términos y condiciones',
  }),
});

export const landlordRegisterSchema = z.object({
  firstName,
  lastName,
  email: registerEmail,
  phone: z
    .string()
    .trim()
    .max(16)
    .optional()
    .refine((val) => !val || PHONE_REGEX.test(val), {
      message: 'Ingresa un número telefónico válido (ej: +56 9 1234 5678)',
    }),
  password: registerPassword,
});

export type EmailCheckInput = z.infer<typeof emailCheckSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type StudentRegisterInput = z.infer<typeof studentRegisterSchema>;
export type LandlordRegisterInput = z.infer<typeof landlordRegisterSchema>;
