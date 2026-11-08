/** Vitrine de exemplo do carrossel da landing da plataforma. */
export interface ShowcaseItem {
  id: string
  storeName: string
  imageUrl: string
  /** Print da versão mobile; vazio = o card mostra só o desktop. */
  mobileImageUrl?: string
  url: string
  order: number
  active: boolean
  createdAt?: string
  updatedAt?: string
}

export type ShowcaseItemInput = Partial<
  Pick<
    ShowcaseItem,
    'storeName' | 'imageUrl' | 'mobileImageUrl' | 'url' | 'order' | 'active'
  >
>
