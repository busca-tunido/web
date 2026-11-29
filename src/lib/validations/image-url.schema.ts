import { z } from 'zod';

export const imageUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => {
    if (process.env.NODE_ENV !== 'production' && value.startsWith('/uploads/')) return true;
    try {
      const { protocol, hostname } = new URL(value);
      return (
        protocol === 'https:' ||
        (process.env.NODE_ENV !== 'production' &&
          protocol === 'http:' &&
          (hostname === 'localhost' || hostname === '127.0.0.1' || hostname.endsWith('.local')))
      );
    } catch {
      return false;
    }
  }, 'Cada imagen debe ser una URL HTTPS válida');
