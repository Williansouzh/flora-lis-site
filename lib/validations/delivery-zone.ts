import { z } from 'zod'

const cepDigits = (value: string) => value.replace(/\D/g, '')

export const deliveryZoneSchema = z
  .object({
    name: z.string().trim().min(2, 'Informe o nome da zona.').max(60),
    zipStart: z
      .string()
      .regex(/^\d{5}-?\d{3}$/, 'CEP inválido. Use o formato 00000-000.'),
    zipEnd: z
      .string()
      .regex(/^\d{5}-?\d{3}$/, 'CEP inválido. Use o formato 00000-000.'),
    // Centavos — mesma unidade do resto do sistema (preço, custo...).
    fee: z.number().int().min(0, 'A taxa não pode ser negativa.'),
    isActive: z.boolean(),
  })
  .refine((data) => cepDigits(data.zipStart) <= cepDigits(data.zipEnd), {
    message: 'O CEP inicial deve ser menor ou igual ao CEP final.',
    path: ['zipEnd'],
  })

export type DeliveryZoneFormValues = z.infer<typeof deliveryZoneSchema>
