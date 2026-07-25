/** Vitrine de exemplo do carrossel da landing da plataforma. */
export interface ShowcaseItem {
  id: string
  storeName: string
  imageUrl: string
  url: string
  order: number
  active: boolean
  createdAt?: string
  updatedAt?: string
}

export type ShowcaseItemInput = Partial<
  Pick<ShowcaseItem, 'storeName' | 'imageUrl' | 'url' | 'order' | 'active'>
>
