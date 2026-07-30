import { NextResponse } from 'next/server'
import { z } from 'zod'
import { tenantRepository } from '@/lib/repositories'
import { ApiError } from '@/lib/api/client'
import { STORE_PERSONALITIES } from '@/types/settings'

const signupSchema = z.object({
  storeName: z.string().min(2, 'Informe o nome da loja.').max(80),
  slug: z
    .string()
    .regex(/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])?$/, {
      message: 'Endereço inválido: use 3–40 letras minúsculas, números e hífens.',
    }),
  adminName: z.string().min(2, 'Informe seu nome.').max(80),
  email: z.string().email('Email inválido.'),
  password: z.string().min(8, 'A senha deve ter no mínimo 8 caracteres.').max(72),
  personality: z.enum(STORE_PERSONALITIES).optional(),
  referralCode: z.string().regex(/^[A-Za-z0-9-]{4,24}$/).optional(),
})

/** Cadastro público de nova loja (tenant) na plataforma. */
export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Corpo inválido.' }, { status: 400 })
  }

  const parsed = signupSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' },
      { status: 422 },
    )
  }

  try {
    const result = await tenantRepository.signup(parsed.data)
    return NextResponse.json(result, { status: 201 })
  } catch (err) {
    if (err instanceof ApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status })
    }
    throw err
  }
}
