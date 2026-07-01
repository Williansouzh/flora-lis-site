export interface Review {
  id: string
  productId: string
  customerName: string
  rating: number
  text: string
  photoUrl: string | null
  isApproved: boolean
  createdAt: string
}
