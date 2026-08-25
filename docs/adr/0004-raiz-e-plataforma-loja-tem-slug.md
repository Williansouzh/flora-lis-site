# ADR 0004 — A raiz é a plataforma; toda loja tem slug

- Status: aceito
- Data: 2026-08-25

## Contexto

O produto tem dois sites em um só deploy: o **site de vendas do SaaS** (para
lojistas) e a **vitrine** de cada floricultura (para o consumidor). Até aqui o
domínio raiz servia a vitrine da loja padrão, e o site de vendas vivia num
caminho interno (`/plataforma`), atrás da flag `PLATFORM_ROOT_ENABLED=false`.

Isso vinha de quando o projeto era uma loja só. O custo apareceu no
desenvolvimento: `localhost:3000` abria uma floricultura. Um ambiente que
mente sobre a arquitetura ensina o hábito errado — a loja padrão não tinha
slug em lugar nenhum, e a primeira página do produto era a única que ninguém
abria por acidente.

## Decisão

**O host "pelado" é a plataforma; toda loja mora num rótulo à esquerda dele.**

| Host | Serve |
| --- | --- |
| `{dominio}`, `www.{dominio}`, `localhost`, `127.0.0.1` | site de vendas |
| `{slug}.{dominio}`, `{slug}.localhost` | vitrine da loja |
| domínio próprio verificado | vitrine da loja |
| IP de rede (`192.168.x.x`) | vitrine da loja padrão |

A regra vale igual em produção e em desenvolvimento. `{slug}.localhost`
resolve para o loopback no navegador sem `/etc/hosts`.

O IP de rede é a única exceção, e é deliberada: `{slug}.192.168.0.10` não
resolve em lugar nenhum, e é assim que se testa a vitrine no celular.

`PLATFORM_ROOT_ENABLED` continua existindo com o default **invertido**
(`true`). Deixou de ser a virada e virou a saída de emergência: `false`
devolve a raiz à loja padrão enquanto `{slug}.{dominio}` não resolve ou não
está no certificado.

### Consequências que a decisão carrega

- **Caminhos herdados da raiz** (`/produtos`, `/eventos`, `/feed/*`…) devolvem
  301 para o subdomínio da loja padrão. Preserva link salvo e transfere o SEO.
- **`PLATFORM_PAGES`** (em `lib/platform-host.ts`) é a lista do que a raiz
  atende. O que não está nela é tratado como caminho de loja — esquecer uma
  página nova ali manda o visitante para outra loja. Um teste em
  `proxy.test.ts` varre `app/(plataforma)` e falha quando as duas divergem.
- **`sitemap.xml` e `robots.txt`** bifurcam por host. Sem isso a raiz anunciaria
  os produtos da loja padrão como páginas da plataforma — as mesmas URLs que o
  subdomínio publica, num domínio onde elas respondem 301.
- **O e2e navega pela vitrine**, então a `baseURL` do Playwright é
  `{slug}.localhost`. O health check do `webServer` e o aquecimento continuam
  falando com o loopback (o resolvedor do Node não promete `*.localhost`); o
  aquecimento diz quem é pelo header `Host`.
- **A API não mudou.** `TenantHostResolverService` continua resolvendo
  `localhost`/IP para o tenant padrão, e é o que faz o superadmin logar em
  `/admin` no domínio raiz.

## Rodapé da vitrine: o white-label negociado

O rodapé da loja passa a linkar a **página inicial da plataforma** e a **área
administrativa**. Isso reverte uma decisão anterior, e o custo é real: o
visitante da floricultura descobre que ela roda num template.

A troca aceita esse custo em favor de haver sempre uma saída visível do site
para a raiz do sistema e para o painel. Se o custo pesar, o próximo passo
natural é condicionar os links ao plano (loja paga não exibe), não removê-los
de novo sem substituto.

Os dois são `<a>` e não `LocaleLink`: a plataforma vive em outro host (a URL
chega pronta do servidor, via `platformOriginFor`) e o painel não tem prefixo
de idioma. Carregar a página inteira é o certo, e ainda evita que a vitrine
faça prefetch do bundle do admin.
