import { z } from 'zod'
import { BRAZILIAN_STATES } from '@/lib/constants'

/** Validação de ponto de retirada (client + Route Handler). */
export const pickupPointSchema = z.object({
  name: z.string().min(2, 'Informe o nome do ponto.'),
  street: z.string().min(2, 'Informe a rua.'),
  number: z.string().min(1, 'Informe o número.'),
  complement: z.string().optional().or(z.literal('')),
  neighborhood: z.string().min(2, 'Informe o bairro.'),
  city: z.string().min(2, 'Informe a cidade.'),
  state: z.enum(BRAZILIAN_STATES, { message: 'Selecione o estado.' }),
  zipCode: z
    .string()
    .regex(/^\d{5}-?\d{3}$/, 'CEP inválido. Use o formato 00000-000.'),
  hours: z.string().optional().or(z.literal('')),
  isActive: z.boolean(),
})

export type PickupPointFormValues = z.infer<typeof pickupPointSchema>
