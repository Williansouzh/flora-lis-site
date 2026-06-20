import { z } from 'zod'

export const eventSchema = z.object({
  title: z.string().min(2, 'Informe o título do evento.').max(120),
  slug: z
    .string()
    .regex(/^[a-z0-9-]*$/, 'Slug inválido.')
    .optional()
    .or(z.literal('')),
  description: z.string().min(10, 'Descreva o evento com ao menos 10 caracteres.'),
  date: z.string().min(1, 'Informe a data do evento.'),
  location: z.string().optional().or(z.literal('')),
  coverImage: z.string().min(1, 'Adicione uma imagem de capa.'),
  isActive: z.boolean(),
})

export type EventFormValues = z.infer<typeof eventSchema>
