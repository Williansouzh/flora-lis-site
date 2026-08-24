import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { PrivacyChoices } from '@/components/site/privacy-choices'

export const metadata: Metadata = {
  title: 'Privacidade',
  description: 'Como a plataforma Flora & Lis trata dados pessoais.',
}

/** Última revisão do texto da política. */
const UPDATED_AT = new Date('2026-07-23T00:00:00Z')

export default async function PlatformPrivacyPage() {
  const tp = await getTranslations('platform.pages')
  return (
    <article className="mx-auto max-w-3xl px-6 py-16 text-sm leading-7 text-texto-suave md:py-24">
      <h1 className="font-heading text-4xl text-foreground">
        Privacidade na plataforma
      </h1>
      <p className="mt-6">
        A Flora &amp; Lis trata dados cadastrais dos lojistas para criar e
        administrar contas, prestar o serviço contratado, processar cobranças,
        proteger a plataforma e oferecer suporte.
      </p>
      <p className="mt-5">
        Cada floricultura é responsável pelos dados dos clientes de sua própria
        loja. A plataforma atua como provedora da infraestrutura necessária ao
        catálogo, pedidos, estoque e atendimento.
      </p>
      <h2 className="mt-10 font-heading text-2xl text-foreground">
        Cookies e métricas opcionais
      </h2>
      <p className="mt-3">
        Recursos essenciais de sessão e segurança não dependem de aceite.
        Métricas opcionais de navegação somente são ativadas após consentimento,
        que pode ser recusado ou revisto abaixo.
      </p>
      <h2 className="mt-10 font-heading text-2xl text-foreground">
        Solicitações sobre dados
      </h2>
      <p className="mt-3">
        Titulares podem solicitar acesso, correção ou eliminação quando
        aplicável pelos canais oficiais de suporte. Informações necessárias ao
        cumprimento legal, prevenção de fraude e exercício de direitos poderão
        ser conservadas.
      </p>
      <div className="mt-10">
        <PrivacyChoices />
      </div>
      <p className="mt-8 text-xs">
        {tp('privacyUpdated', {
          /* A DATA é dado: formatada no idioma de quem lê. Ver a vitrine. */
          date: new Intl.DateTimeFormat(await getLocale(), {
            dateStyle: 'long',
          }).format(UPDATED_AT),
        })}
      </p>
    </article>
  )
}
