# Flora & Lis — Floricultura

E-commerce romântico de floricultura com vitrine pública, carrinho, checkout com
Pix + WhatsApp, página de eventos/workshops e um painel administrativo completo.

Construído com **Next.js 16 (App Router)**, **React 19**, **TypeScript**,
**Tailwind CSS v4** e **Zustand**. Os dados hoje vivem em uma camada de
repositórios em memória, projetada para ser trocada por **MongoDB** sem alterar
a interface das telas.

---

## Início rápido

```bash
pnpm install
cp .env.example .env.local   # ajuste os valores
pnpm dev
```

A aplicação sobe em `http://localhost:3000`.

### Credenciais do admin (seed)

| Campo | Valor |
| --- | --- |
| URL | `/admin/login` |
| E-mail | `admin@floraelis.com.br` |
| Senha | `flora2026` |

> A senha é armazenada **com hash bcrypt** no seed (`lib/data/users.mock.ts`).
> Nenhuma senha em texto puro é mantida no código.

---

## Variáveis de ambiente

| Variável | Obrigatória | Descrição |
| --- | --- | --- |
| `AUTH_SECRET` | Em produção | Segredo para assinar o JWT de sessão. Em dev há um fallback. |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | Não | Número que recebe os pedidos (só dígitos, com DDI/DDD). |
| `NEXT_PUBLIC_PIX_KEY` | Não | Chave Pix exibida no pagamento. |

---

## Estrutura do projeto

```
app/
  (site)/            # Vitrine pública (layout com header/footer/carrinho)
    page.tsx         #   Home: hero, stories, coleções, destaques, eventos, depoimentos
    produtos/        #   Catálogo + filtros e página de produto
    eventos/         #   Lista de eventos + detalhe com inscrição
    sobre/           #   Sobre a floricultura
    checkout/        #   Checkout + página de sucesso (Pix + WhatsApp)
  admin/
    login/           #   Login (Server Action)
    (dashboard)/     #   Área protegida: visão geral, produtos, eventos, pedidos
  api/               # Route Handlers (orders, products, events, registrations)

components/
  layout/  home/  products/  events/  cart/  checkout/  admin/  ui/

lib/
  data/              # Seeds (mock) de produtos, eventos e usuário admin
  repositories/      # Interfaces + implementação em memória (troque por Mongo aqui)
  services/          # auth/session (JWT), order, pix, whatsapp
  validations/       # Schemas Zod (fonte única de verdade client + servidor)
  utils/             # Formatação (moeda BRL, datas, máscaras)
  constants/

store/               # Zustand (carrinho, persistido em localStorage)
types/               # Tipos de domínio (espelham documentos futuros do Mongo)
proxy.ts             # Middleware (Next 16): protege /admin/*
```

### Por que `app/` na raiz (e não `src/`)

O scaffold do projeto já usa `app/` na raiz com o alias `@/*` apontando para a
raiz. Mantive essa convenção para não quebrar os imports existentes e os
arquivos padrão do template. Todo o código de domínio fica isolado em `lib/`,
`components/`, `store/` e `types/`, então mover para `src/` no futuro é uma
operação puramente mecânica.

---

## Arquitetura de dados (pronta para MongoDB)

O ponto-chave do projeto é o **padrão Repository**. As telas e os Route Handlers
nunca acessam os dados diretamente — eles dependem das interfaces em
`lib/repositories/types.ts`:

```ts
export interface IProductRepository {
  findAll(opts?: { onlyActive?: boolean; onlyFeatured?: boolean; category?: ProductCategory }): Promise<Product[]>
  findBySlug(slug: string): Promise<Product | null>
  create(input: ProductInput): Promise<Product>
  update(id: string, input: Partial<ProductInput>): Promise<Product | null>
  delete(id: string): Promise<boolean>
  // ...
}
```

Hoje a implementação é `MockProductRepository` (em memória). Para migrar para o
MongoDB:

1. Instale o driver: `pnpm add mongodb`.
2. Crie `MongoProductRepository implements IProductRepository`.
3. Troque a instância exportada em `lib/repositories/index.ts`.

Nenhum componente, página ou rota precisa mudar. Os tipos de domínio em
`types/` já espelham o formato dos documentos (`id` em vez de `_id`, valores
monetários em **centavos** para evitar erros de ponto flutuante).

> Observação: os repositórios mock guardam estado em memória do servidor, então
> os dados criados pelo admin são reiniciados a cada restart do dev server.
> Isso é esperado enquanto o MongoDB não está conectado.

---

## Fluxos principais

- **Compra:** produto → carrinho (drawer) → `/checkout` → o pedido é criado via
  `POST /api/orders` (os preços são **revalidados no servidor**, nunca confiando
  no cliente) → tela de sucesso com chave **Pix** e botão de **WhatsApp** já
  preenchido com o resumo do pedido.
- **Eventos:** lista → detalhe → inscrição via `POST /api/events/:id/register`
  (controla capacidade/lotação).
- **Admin:** login com sessão JWT em cookie `httpOnly`; o `proxy.ts` protege
  todas as rotas `/admin/*`; CRUD de produtos e eventos e atualização de status
  dos pedidos.

---

## Segurança

- Sessão via **JWT assinado** (`jose`) em cookie `httpOnly`, `sameSite=lax` e
  `secure` em produção.
- Senhas com **bcrypt**.
- Rotas de escrita (`/api/products`, `/api/events`, status de pedidos) exigem
  sessão de admin.
- Validação com **Zod** compartilhada entre client e servidor.
- O total do pedido é **recalculado no servidor** a partir do catálogo.

---

## Scripts

| Comando | Ação |
| --- | --- |
| `pnpm dev` | Ambiente de desenvolvimento |
| `pnpm build` | Build de produção |
| `pnpm start` | Sobe o build de produção |
| `pnpm lint` | Lint |
