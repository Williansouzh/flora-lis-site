import Image from 'next/image'
import { getTranslations } from 'next-intl/server'
import Link from 'next/link'
import { ArrowRight, Check } from 'lucide-react'
import { PhoneFrame } from '@/components/platform/phone-frame'
import { PLATFORM_BASE } from '@/lib/platform-host'
import { THEME_PRESET_DEFINITIONS, THEME_PRESETS } from '@/types/settings'

export const metadata = {
  title: 'Templates para floriculturas',
  description:
    'Galeria de vitrines profissionais para criar sua floricultura online.',
}

export default async function PublicTemplatesPage() {
  const tp = await getTranslations('platform.pages')
  return (
    <main className="mx-auto max-w-7xl px-6 py-20 md:px-12">
      <header className="mx-auto max-w-3xl text-center">
        <span className="text-[0.6875rem] font-bold uppercase tracking-[0.16em]">{tp('templates')}</span>
        <h1 className="mt-4 font-heading text-4xl text-texto md:text-5xl">
          Uma vitrine com a personalidade da sua floricultura
        </h1>
        <p className="mt-4 text-sm leading-7 text-texto-suave">
          Todos os modelos são responsivos, editáveis e aplicam cores,
          tipografia, banner, textos e organização da página.
        </p>
      </header>
      <ul className="mt-14 grid gap-7 md:grid-cols-2 lg:grid-cols-3">
        {THEME_PRESETS.map((id) => {
          const template = THEME_PRESET_DEFINITIONS[id]
          return (
            <li
              key={id}
              className="overflow-hidden rounded-xl border border-border bg-background shadow-sm"
            >
              <div className="relative aspect-[1440/1350] overflow-hidden border-b border-border bg-secondary">
                <Image
                  src={template.previewImage}
                  alt={`Loja com o template ${template.label} no computador`}
                  fill
                  sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 33vw"
                  className="object-cover object-top"
                />
                <PhoneFrame
                  src={template.previewMobileImage}
                  alt={`Loja com o template ${template.label} no celular`}
                />
              </div>
              <div className="p-5">
                <h2 className="font-heading text-2xl text-bordo">
                  {template.label}
                </h2>
                <p className="mt-1 text-sm leading-6 text-texto-suave">
                  {template.description}
                </p>
                <ul className="mt-4 space-y-2 text-xs text-texto">
                  <li className="flex gap-2">
                    <Check className="size-4 text-musgo" /> Layout completo e
                    responsivo
                  </li>
                  <li className="flex gap-2">
                    <Check className="size-4 text-musgo" /> Personalização sem
                    código
                  </li>
                </ul>
                <Link
                  href={`${PLATFORM_BASE}/cadastro?template=${id}`}
                  className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-vinho"
                >
                  Começar com este modelo <ArrowRight className="size-4" />
                </Link>
              </div>
            </li>
          )
        })}
      </ul>
    </main>
  )
}
