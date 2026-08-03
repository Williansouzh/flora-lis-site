import { adminFetch } from '@/lib/api/admin-fetch'

export const platformFetcher = (url: string) => adminFetch(url).then((response) => response.json())
