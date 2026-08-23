import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { Gem, LockKeyhole } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function PlanUpgradeRequired({ feature, plan }: { feature: string; plan: string }) {
  const ts = useTranslations('admin.shell')
  return (
    <section className="mx-auto max-w-xl rounded-xl border border-dourado/40 bg-background p-8 text-center">
      <span className="mx-auto grid size-12 place-items-center rounded-full bg-dourado/10 text-dourado"><LockKeyhole className="size-5" /></span>
      <h1 className="mt-4 font-heading text-3xl text-bordo">{ts('upgrade.title')}</h1>
      <p className="mt-3 text-sm leading-6 text-texto-suave"><strong>{feature}</strong> não faz parte do plano {plan}. Seus dados permanecem preservados e o recurso é liberado assim que o upgrade for confirmado.</p>
      <Button asChild className="mt-6"><Link href="/admin/plano"><Gem className="size-4" />{ts('upgrade.action')}</Link></Button>
    </section>
  )
}
