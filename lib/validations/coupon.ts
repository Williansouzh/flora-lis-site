import { z } from 'zod'

export const couponSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(3, 'O código deve ter ao menos 3 caracteres.')
      .max(30, 'Máximo de 30 caracteres.'),
    type: z.enum(['percent', 'fixed']),
    // percent: 1–100. fixed: centavos.
    value: z.number({ message: 'Informe o valor do desconto.' }).int().min(1, 'Informe um valor maior que zero.'),
    minOrder: z.number().int().min(0, 'Não pode ser negativo.').optional(),
    maxUses: z
      .number()
      .int()
      .min(1, 'Use um número maior que zero, ou deixe em branco para ilimitado.')
      .nullable()
      .optional(),
    expiresAt: z.string().nullable().optional(),
  })
  .refine((data) => data.type !== 'percent' || data.value <= 100, {
    message: 'O desconto percentual não pode passar de 100%.',
    path: ['value'],
  })

export type CouponFormValues = z.infer<typeof couponSchema>
