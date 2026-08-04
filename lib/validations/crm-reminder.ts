import { z } from 'zod'

export const CRM_OCCASIONS = ['aniversario', 'casamento', 'namoro', 'maes', 'outra'] as const

export const crmReminderSchema = z.object({
  customerName: z.string().trim().min(2, 'Informe o nome do cliente.').max(80),
  customerEmail: z.string().trim().email('E-mail inválido.'),
  customerPhone: z.string().trim().max(20).optional().or(z.literal('')),
  occasion: z.enum(CRM_OCCASIONS),
  nextDate: z.string().min(1, 'Informe a data.'),
  notes: z.string().max(500).optional().or(z.literal('')),
})

export type CrmReminderFormValues = z.infer<typeof crmReminderSchema>
