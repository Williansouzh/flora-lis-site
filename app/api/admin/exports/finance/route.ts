import { apiFetch, type ApiV1RequestPath } from '@/lib/api/client'
import { withAdminSession } from '@/lib/api/route-helpers'
import { csvFile, csvResponse } from '@/lib/utils/csv'

interface Entry {
  id:string; direction:string; description:string; counterpartName:string;
  competenceDate:string; issueDate:string; dueDate:string; originalAmount:number;
  settledAmount:number; openAmount:number; status:string;
  origin?:{type?:string;id?:string;installment?:number}
}
export const GET=withAdminSession(async()=>{
  const entries=await apiFetch<Entry[]>('/finance/entries' as ApiV1RequestPath,{auth:'admin'})
  const content=csvFile(
    ['ID','Tipo','Descrição','Contraparte','Competência','Emissão','Vencimento','Valor','Baixado','Em aberto','Situação','Origem','ID origem','Parcela'],
    entries.map(e=>[e.id,e.direction==='payable'?'Pagar':'Receber',e.description,e.counterpartName,e.competenceDate,e.issueDate,e.dueDate,(e.originalAmount/100).toFixed(2),(e.settledAmount/100).toFixed(2),(e.openAmount/100).toFixed(2),e.status,e.origin?.type,e.origin?.id,e.origin?.installment]),
  )
  return csvResponse(`financeiro-${new Date().toISOString().slice(0,10)}.csv`,content)
})
