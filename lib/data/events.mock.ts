import type { Event } from '@/types/event'

export const eventsSeed: Event[] = [
  {
    id: 'evt_001',
    slug: 'workshop-arranjos-de-outono',
    title: 'Workshop de Arranjos de Outono',
    shortDescription:
      'Uma tarde aconchegante aprendendo a montar arranjos com flores e folhagens da estação.',
    description:
      'Uma tarde aconchegante aprendendo a montar arranjos com flores e folhagens da estação. Inclui material, café da tarde e seu arranjo para levar para casa. Vagas limitadas para garantir atenção individual.',
    date: '2026-08-15T14:00:00.000Z',
    location: 'Ateliê Flora & Lis — Rua das Acácias, 120',
    image: '/images/events/workshop-outono.png',
    price: 18000,
    capacity: 12,
    registered: 5,
    isActive: true,
    createdAt: '2025-06-01T12:00:00.000Z',
    updatedAt: '2025-06-01T12:00:00.000Z',
  },
  {
    id: 'evt_002',
    slug: 'especial-dia-das-maes',
    title: 'Especial Dia das Mães',
    shortDescription:
      'Coleção exclusiva de buquês e caixas preparada com todo carinho para celebrar as mães.',
    description:
      'Coleção exclusiva de buquês e caixas preparada com todo carinho para celebrar as mães. Encomendas com entrega agendada e cartão personalizado incluso.',
    date: '2026-05-10T09:00:00.000Z',
    location: 'Entregas em toda a cidade',
    image: '/images/events/dia-das-maes.png',
    price: 0,
    capacity: 100,
    registered: 32,
    isActive: true,
    createdAt: '2025-06-02T12:00:00.000Z',
    updatedAt: '2025-06-02T12:00:00.000Z',
  },
  {
    id: 'evt_003',
    slug: 'workshop-de-coroas-e-guirlandas',
    title: 'Workshop de Coroas e Guirlandas',
    shortDescription:
      'Aprenda técnicas de montagem de coroas e guirlandas decorativas com flores preservadas.',
    description:
      'Encontro especial para aprender técnicas de montagem de coroas e guirlandas decorativas com flores preservadas. Ideal para quem deseja se aprofundar na arte floral.',
    date: '2026-09-20T18:30:00.000Z',
    location: 'Ateliê Flora & Lis — Rua das Acácias, 120',
    image: '/images/events/coroas-guirlandas.png',
    price: 22000,
    capacity: 10,
    registered: 10,
    isActive: true,
    createdAt: '2025-01-02T12:00:00.000Z',
    updatedAt: '2025-01-02T12:00:00.000Z',
  },
]
