import { z } from 'zod'

export const scoreSchema = z
  .number()
  .finite()
  .min(0)
  .max(10)

export const weightBpsSchema = z
  .number()
  .int()
  .min(0)
  .max(10000)

export const availableMinutesSchema = z
  .number()
  .int()
  .min(0)
  .max(1440)

/** Course review difficulty (SPEC §4: 1..5). */
export const difficultySchema = z
  .number()
  .int()
  .min(1)
  .max(5)

export const effortMinutesSchema = z
  .number()
  .int()
  .min(0)
  .max(10080)

export const assessmentStatusSchema = z.enum([
  'pending',
  'in_progress',
  'submitted',
  'graded',
  'missed',
])

export const httpUrlSchema = z
  .string()
  .url()
  .refine((value) => value.startsWith('http://') || value.startsWith('https://'), {
    message: 'Разрешены только http/https URL',
  })

export function isFiniteScore(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 10
}
