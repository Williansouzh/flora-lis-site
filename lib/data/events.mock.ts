import type { FloriEvent } from '@/types/event'

export const eventsSeed: FloriEvent[] = [
  {
    id: 'evt_001',
    slug: 'workshop-arranjos-de-outono',
    title: 'Workshop de Arranjos de Outono',
    description:
      'Uma tarde aconchegante aprendendo a montar arranjos com flores e folhagens da estação. Inclui material, café da tarde e seu arranjo para levar para casa. Vagas limitadas para garantir atenção individual.',
    date: '2026-08-15T14:00:00.000Z',
    location: 'Ateliê Flora & Lis — Rua das Acácias, 120',
    coverImage: '/images/events/workshop-outono.png',
    isActive: true,
    createdAt: '2025-06-01T12:00:00.000Z',
    updatedAt: '2025-06-01T12:00:00.000Z',
  },
  {
    id: 'evt_002',
    slug: 'especial-dia-das-maes',
    title: 'Especial Dia das Mães',
    description:
      'Coleção exclusiva de buquês e caixas preparada com todo carinho para celebrar as mães. Encomendas com entrega agendada e cartão personalizado incluso.',
    date: '2026-05-10T09:00:00.000Z',
    location: 'Entregas em toda a cidade',
    coverImage: '/images/events/dia-das-maes.png',
    isActive: true,
    createdAt: '2025-06-02T12:00:00.000Z',
    updatedAt: '2025-06-02T12:00:00.000Z',
  },
  {
    id: 'evt_003',
    slug: 'noite-de-coroas-e-homenagens',
    title: 'Workshop de Coroas e Guirlandas',
    description:
      'Encontro especial para aprender técnicas de montagem de coroas e guirlandas decorativas com flores preservadas. Ideal para quem deseja se aprofundar na arte floral.',
    date: '2025-03-20T18:30:00.000Z',
    location: 'Ateliê Flora & Lis — Rua das Acácias, 120',
    coverImage: '/images/events/coroas-guirlandas.png',
    isActive: true,
    createdAt: '2025-01-02T12:00:00.000Z',
    updatedAt: '2025-01-02T12:00:00.000Z',
  },
]
