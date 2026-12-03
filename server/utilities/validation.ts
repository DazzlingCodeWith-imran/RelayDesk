import { z } from 'zod';

export const bootstrapSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Valid email address is required').max(120).toLowerCase(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128),
  title: z.string().trim().min(2).max(80).optional(),
  adminPasscode: z.string().trim().optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email address is required').max(120).toLowerCase(),
  password: z.string().min(1, 'Password is required').max(128),
});

export const createEngineerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Valid email address is required').max(120).toLowerCase(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  role: z.enum(['admin', 'engineer']).default('engineer'),
  title: z.string().trim().min(2).max(80).optional(),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80),
  title: z.string().trim().min(2).max(80),
});

export const updatePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
});

export const createSessionSchema = z.object({
  title: z.string().trim().min(2, 'Session title is required').max(120),
  customerExpectedName: z.string().trim().max(80).optional().default(''),
  issueCategory: z
    .enum(['Troubleshooting', 'Onboarding', 'Billing & Account', 'Configuration', 'Security Review'])
    .default('Troubleshooting'),
  ttlMinutes: z.number().int().min(5).max(240).optional(),
});

export const joinSessionCustomerSchema = z.object({
  sessionCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Session code must be exactly 6 digits'),
  customerName: z
    .string()
    .trim()
    .min(2, 'Please enter your full name (at least 2 characters)')
    .max(80, 'Name cannot exceed 80 characters'),
  acceptedTerms: z.literal(true, {
    message: 'You must accept the remote support terms to connect',
  }),
  clientType: z.enum(['browser', 'desktop-agent']).optional().default('browser'),
});
