import { z } from 'zod'

/** Schema do formulário de evento no admin (espelha o tipo Event). */
export const eventSchema = z.object({
  title: z.string().min(2, 'Informe o título do evento.').max(120),
  slug: z
    .string()
    .regex(/^[a-z0-9-]*$/, 'Slug inválido.')
    .optional()
    .or(z.literal('')),
  shortDescription: z
    .string()
    .min(10, 'Escreva um resumo de ao menos 10 caracteres.')
    .max(200),
  description: z
    .string()
    .min(10, 'Descreva o evento com ao menos 10 caracteres.'),
  date: z.string().min(1, 'Informe a data do evento.'),
  location: z.string().min(2, 'Informe o local.'),
  image: z.string().min(1, 'Adicione uma imagem de capa.'),
  // Preço em reais no formulário; convertido para centavos na submissão.
  price: z.coerce.number().min(0, 'Preço inválido.'),
  capacity: z.coerce.number().int().min(1, 'Informe a capacidade.'),
  isActive: z.boolean(),
})

export type EventFormValues = z.infer<typeof eventSchema>

/** Inscrição pública em um evento/workshop. */
export const eventRegistrationSchema = z.object({
  eventId: z.string().min(1),
  name: z.string().min(2, 'Informe seu nome.'),
  phone: z
    .string()
    .regex(
      /^\(?\d{2}\)?\s?\d{4,5}-?\d{4}$/,
      'Telefone inválido. Use (11) 99999-9999.',
    ),
  email: z.string().email('E-mail inválido.').optional().or(z.literal('')),
})

export type EventRegistrationValues = z.infer<typeof eventRegistrationSchema>
