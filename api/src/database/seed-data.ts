import { Product } from '../modules/products/schemas/product.schema';
import { Event } from '../modules/events/schemas/event.schema';

/** Sementes alinhadas com os mocks do frontend (preços em centavos). */
export const productSeeds: Partial<Product>[] = [
  {
    slug: 'buque-romance-eterno',
    name: 'Buquê Romance Eterno',
    shortDescription: 'Doze rosas vermelhas em papel kraft artesanal e fita de cetim.',
    description:
      'Doze rosas vermelhas selecionadas, envoltas em papel kraft artesanal e fita de cetim. Um clássico atemporal para declarar amor em qualquer ocasião.',
    category: 'romance',
    price: 18900,
    discountPrice: 15900,
    images: ['/images/products/romance-eterno.png'],
    stock: 12,
    isActive: true,
    isFeatured: true,
  },
  {
    slug: 'buque-jardim-de-lis',
    name: 'Buquê Jardim de Lis',
    shortDescription: 'Lírios brancos perfumados com folhagens delicadas.',
    description:
      'Lírios brancos perfumados combinados com folhagens delicadas. Elegância pura para presentear quem você admira.',
    category: 'buques',
    price: 16500,
    discountPrice: null,
    images: ['/images/products/jardim-de-lis.png'],
    stock: 8,
    isActive: true,
    isFeatured: true,
  },
  {
    slug: 'arranjo-aurora',
    name: 'Arranjo Aurora',
    shortDescription: 'Tons pastel com rosas, ranúnculos e eucalipto em vaso de cerâmica.',
    description:
      'Arranjo em tons pastel com rosas, ranúnculos e eucalipto, montado em vaso de cerâmica. Perfeito para decorar mesas de eventos e celebrações.',
    category: 'eventos',
    price: 24900,
    discountPrice: null,
    images: ['/images/products/arranjo-aurora.png'],
    stock: 5,
    isActive: true,
    isFeatured: true,
  },
  {
    slug: 'caixa-encanto',
    name: 'Caixa Encanto',
    shortDescription: 'Box rígido com rosas, bombons artesanais e cartão personalizado.',
    description:
      'Box rígido com rosas cor de rosa, bombons artesanais e um cartão personalizado. Uma surpresa completa e cheia de afeto.',
    category: 'presentes',
    price: 21900,
    discountPrice: 18900,
    images: ['/images/products/caixa-encanto.png'],
    stock: 10,
    isActive: true,
    isFeatured: true,
  },
  {
    slug: 'buque-primavera',
    name: 'Buquê Primavera',
    shortDescription: 'Tulipas coloridas e flores do campo cheias de leveza.',
    description:
      'Tulipas coloridas e flores do campo que trazem a leveza da primavera para qualquer ambiente. Vibrante e alegre.',
    category: 'buques',
    price: 13900,
    discountPrice: null,
    images: ['/images/products/buque-primavera.png'],
    stock: 0,
    isActive: true,
    isFeatured: false,
  },
  {
    slug: 'coroa-serena',
    name: 'Coroa de Flores Serena',
    shortDescription: 'Homenagem respeitosa com flores brancas e verdes em base nobre.',
    description:
      'Homenagem respeitosa com flores brancas e verdes em base nobre. Montada com cuidado e entregue com discrição.',
    category: 'eventos',
    price: 39900,
    discountPrice: null,
    images: ['/images/products/coroa-serena.png'],
    stock: 4,
    isActive: true,
    isFeatured: false,
  },
  {
    slug: 'mini-suculentas-docura',
    name: 'Mini Suculentas Doçura',
    shortDescription: 'Trio de mini suculentas em vasinhos de concreto.',
    description:
      'Trio de mini suculentas em vasinhos de concreto. Um presente duradouro e cheio de charme para cantinhos especiais.',
    category: 'presentes',
    price: 8900,
    discountPrice: null,
    images: ['/images/products/mini-suculentas.png'],
    stock: 20,
    isActive: true,
    isFeatured: false,
  },
  {
    slug: 'buque-paixao-vermelha',
    name: 'Buquê Paixão Vermelha',
    shortDescription: 'Rosas vermelhas generosas com acabamento luxuoso em veludo.',
    description:
      'Rosas vermelhas em quantidade generosa, com acabamento luxuoso em veludo. Para os momentos mais intensos do coração.',
    category: 'romance',
    price: 27900,
    discountPrice: 24900,
    images: ['/images/products/paixao-vermelha.png'],
    stock: 7,
    isActive: true,
    isFeatured: true,
  },
];

export const eventSeeds: Partial<Event>[] = [
  {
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
  },
  {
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
  },
  {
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
  },
];
