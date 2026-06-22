import { z } from 'zod'

export const loginSchema = z.object({
  email: z.string().email('E-mail inválido.'),
  password: z.string().min(6, 'A senha deve ter ao menos 6 caracteres.'),
})

export type LoginFormValues = z.infer<typeof loginSchema>

/** Cadastro de cliente (login opcional da loja). */
export const customerRegisterSchema = z.object({
  name: z.string().min(2, 'Informe seu nome.'),
  email: z.string().email('E-mail inválido.'),
  password: z.string().min(8, 'A senha deve ter ao menos 8 caracteres.'),
  phone: z.string().optional().or(z.literal('')),
})

export type CustomerRegisterValues = z.infer<typeof customerRegisterSchema>
