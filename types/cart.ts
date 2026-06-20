export interface CartItem {
  productId: string
  slug: string
  name: string
  image: string
  unitPrice: number // preço efetivo (com desconto, se houver) em centavos
  quantity: number
  stock: number
}
