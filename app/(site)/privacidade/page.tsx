import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { PrivacyChoices } from '@/components/site/privacy-choices'

export const metadata: Metadata = {
  title: 'Privacidade',
  description: 'Como esta loja trata dados pessoais e preferências de cookies.',
}

/** Última revisão do texto da política. */
const UPDATED_AT = new Date('2026-07-23T00:00:00Z')

export default async function StorePrivacyPage() {
  const tp = await getTranslations('storefront.pages.privacy')
  return (
    <article className="mx-auto max-w-3xl px-6 py-16 text-sm leading-7 text-texto-suave md:py-24">
      <h1 className="font-heading text-4xl text-foreground">
        Privacidade e dados pessoais
      </h1>
      <p className="mt-6">
        Esta loja utiliza os dados informados por você para processar pedidos,
        organizar entrega ou retirada, prestar atendimento e, quando solicitado,
        manter sua conta e histórico de compras.
      </p>

      <h2 className="mt-10 font-heading text-2xl text-foreground">
        Dados utilizados
      </h2>
      <p className="mt-3">
        Podemos tratar nome, telefone, e-mail, endereço, itens do pedido,
        informações de entrega e mensagens de cartão. Senhas são armazenadas
        somente como hash. Dados de cartão não são armazenados pela loja; quando
        habilitado, o pagamento é processado pelo Mercado Pago.
      </p>

      <h2 className="mt-10 font-heading text-2xl text-foreground">
        Cookies e métricas
      </h2>
      <p className="mt-3">
        Cookies de sessão e preferências são necessários para login, carrinho e
        segurança. Métricas opcionais de navegação só são ativadas após seu
        aceite. Você pode recusar ou rever essa escolha a qualquer momento.
      </p>

      <h2 className="mt-10 font-heading text-2xl text-foreground">
        Compartilhamento e conservação
      </h2>
      <p className="mt-3">
        Os dados são compartilhados apenas com serviços necessários à operação,
        como infraestrutura, pagamento, envio de e-mail e monitoramento de
        falhas. Eles devem ser mantidos pelo período necessário ao atendimento,
        às obrigações legais e à prevenção de fraude.
      </p>

      <h2 className="mt-10 font-heading text-2xl text-foreground">
        Seus direitos
      </h2>
      <p className="mt-3">
        Use os canais de contato exibidos nesta loja para solicitar confirmação,
        acesso, correção, portabilidade ou eliminação quando aplicável. A loja
        poderá conservar informações exigidas por lei.
      </p>

      <div className="mt-10">
        <PrivacyChoices />
      </div>
      <p className="mt-8 text-xs">
        {tp('updated', {
          /*
           * A DATA é dado, não texto: formatada no idioma de quem lê em vez de
           * escrita por extenso no catálogo, senão cada tradução teria de
           * reescrevê-la — e a próxima revisão da política deixaria três
           * versões diferentes na tela.
           */
          date: new Intl.DateTimeFormat(await getLocale(), {
            dateStyle: 'long',
          }).format(UPDATED_AT),
        })}
      </p>
    </article>
  )
}
