'use client'

import { useMemo, useState } from 'react'
import useSWR from 'swr'
import { ArrowDownCircle, ArrowUpCircle, Building2, Check, PackagePlus, Plus, Wallet } from 'lucide-react'
import { adminFetch } from '@/lib/api/admin-fetch'
import { formatCurrency, formatDateShort } from '@/lib/utils/format'
import type { Product } from '@/types/product'
import { useTranslations } from 'next-intl'
import { AdminPageHeader } from './admin-page-header'

type Direction = 'payable' | 'receivable'
interface Entry { id:string; direction:Direction; description:string; counterpartName:string; dueDate:string; netAmount:number; openAmount:number; settledAmount:number; status:string }
interface Account { id:string; name:string; type:string }
interface Supplier { id:string; name:string; document:string; phone:string; active:boolean }
interface PurchaseItem { productId:string; productName:string; orderedQuantity:number; receivedQuantity:number; unitCost:number; expiresAt?:string|null }
interface Purchase { id:string; number:string; supplierName:string; supplierId:string; status:string; total:number; items:PurchaseItem[]; paymentPlan:Array<{dueDate:string;amount:number}> }
interface DashboardRow { _id:{direction:Direction;status:string}; amount:number; count:number }
interface Dashboard { summary:DashboardRow[]; realizedThisMonth:Array<{_id:Direction;amount:number}>; projected30Days:Array<{_id:Direction;amount:number}>; accounts:Account[] }
interface Config { accounts:Account[]; categories:Array<{id:string;name:string;direction:string}> }
const fetcher = (url:string) => adminFetch(url).then((r) => r.json())
/* Os rótulos de status vivem em `admin.finance.status.*`. */

export function FinanceManager() {
  const t = useTranslations('admin.finance')
  const { data:dashboard, mutate:refreshDashboard }=useSWR<Dashboard>('/api/admin/finance',fetcher)
  const { data:entries, mutate:refreshEntries }=useSWR<Entry[]>('/api/admin/finance/entries',fetcher)
  const { data:config }=useSWR<Config>('/api/admin/finance/configuration',fetcher)
  const { data:suppliers, mutate:refreshSuppliers }=useSWR<Supplier[]>('/api/admin/finance/suppliers',fetcher)
  const { data:purchases, mutate:refreshPurchases }=useSWR<Purchase[]>('/api/admin/finance/purchases',fetcher)
  const { data:productsData }=useSWR<{products:Product[]}>('/api/products?limit=100',fetcher)
  const [tab,setTab]=useState<'entries'|'suppliers'|'purchases'>('entries')
  const [modal,setModal]=useState<'entry'|'supplier'|'purchase'|null>(null)
  const [settling,setSettling]=useState<Entry|null>(null)
  const products=productsData?.products??[]
  const openSummary=useMemo(()=>({payable:(dashboard?.summary??[]).filter(r=>r._id.direction==='payable').reduce((s,r)=>s+r.amount,0),receivable:(dashboard?.summary??[]).filter(r=>r._id.direction==='receivable').reduce((s,r)=>s+r.amount,0),overdue:(dashboard?.summary??[]).filter(r=>r._id.status==='overdue').reduce((s,r)=>s+r.amount,0)}),[dashboard])
  const refresh=async()=>{await Promise.all([refreshDashboard(),refreshEntries(),refreshSuppliers(),refreshPurchases()])}
  return <div className="space-y-7">
    <AdminPageHeader title={t('title')} description={t('description')} action={<><a href="/api/admin/exports/finance" className="inline-flex min-h-11 items-center rounded-lg border px-4 text-sm font-semibold">{t('exportCsv')}</a><button onClick={()=>setModal('supplier')} className="min-h-11 rounded-lg border px-4 text-sm font-semibold">{t('supplier.new')}</button><button onClick={()=>setModal(tab==='purchases'?'purchase':'entry')} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-vinho px-4 text-sm font-semibold text-white"><Plus className="size-4"/>{t('entry.new')}</button></>} />
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><Metric icon={<ArrowDownCircle/>} label={t('summary.receivable')} value={openSummary.receivable}/><Metric icon={<ArrowUpCircle/>} label={t('summary.payable')} value={openSummary.payable}/><Metric icon={<Wallet/>} label={t('summary.overdue')} value={openSummary.overdue} danger/></div>
    <nav className="flex gap-2 border-b">{([['entries','Contas'],['suppliers','Fornecedores'],['purchases','Compras']] as const).map(([key,label])=><button key={key} onClick={()=>setTab(key)} className={`border-b-2 px-4 py-3 text-sm font-semibold ${tab===key?'border-vinho text-vinho':'border-transparent text-texto-suave'}`}>{label}</button>)}</nav>
    {tab==='entries'&&<EntriesTable entries={entries??[]} onSettle={setSettling}/>}
    {tab==='suppliers'&&<Suppliers suppliers={suppliers??[]}/>}
    {tab==='purchases'&&<Purchases purchases={purchases??[]} onRefresh={refresh}/>}
    {modal==='entry'&&<EntryForm config={config} onClose={()=>setModal(null)} onSaved={()=>{setModal(null);void refresh()}}/>}
    {modal==='supplier'&&<SupplierForm onClose={()=>setModal(null)} onSaved={()=>{setModal(null);void refresh()}}/>}
    {modal==='purchase'&&<PurchaseForm suppliers={(suppliers??[]).filter(s=>s.active)} products={products} onClose={()=>setModal(null)} onSaved={()=>{setModal(null);void refresh()}}/>}
    {settling&&<SettlementForm entry={settling} accounts={config?.accounts??[]} onClose={()=>setSettling(null)} onSaved={()=>{setSettling(null);void refresh()}}/>}
  </div>
}
function Metric({icon,label,value,danger=false}:{icon:React.ReactNode;label:string;value:number;danger?:boolean}){
  const t = useTranslations('admin.finance')
  return <article className="rounded-xl border bg-background p-5"><span className={danger?'text-destructive':'text-vinho'}>{icon}</span><p className="mt-3 text-2xl font-semibold">{formatCurrency(value)}</p><p className="text-sm text-texto-suave">{label}</p></article>}
function EntriesTable({entries,onSettle}:{entries:Entry[];onSettle:(e:Entry)=>void}){
  const t = useTranslations('admin.finance')
  return <>
    <ul className="space-y-3 md:hidden">
      {entries.map(e=><li key={e.id} className="rounded-xl border border-border bg-card p-4 text-sm">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span className="text-xs font-medium uppercase tracking-wide text-texto-suave">{e.direction==='payable'?t('entry.payShort'):t('entry.receiveShort')} · {t(`status.${e.status}`)}</span>
            <p className="mt-0.5 font-semibold text-foreground">{e.description}</p>
            {e.counterpartName&&<p className="text-xs text-texto-suave">{e.counterpartName}</p>}
          </div>
          <span className="shrink-0 text-xs text-texto-suave">{formatDateShort(e.dueDate)}</span>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5">
          <div className="text-xs text-texto-suave">
            {t('entry.open')}: <strong className="text-sm tabular-nums text-foreground">{formatCurrency(e.openAmount)}</strong>
            <span className="ml-2">({formatCurrency(e.netAmount)})</span>
          </div>
          {e.openAmount>0&&!['canceled'].includes(e.status)&&<button onClick={()=>onSettle(e)} className="min-h-10 rounded-md border border-vinho/30 bg-vinho/5 px-3 text-xs font-semibold text-vinho">{t('entry.settle')}</button>}
        </div>
      </li>)}
    </ul>
    <div className="hidden overflow-x-auto rounded-xl border md:block"><table className="w-full min-w-[760px] text-sm"><thead className="bg-creme/70 text-left"><tr><th className="p-3">{t('entry.type')}</th><th className="p-3">{t('entry.description')}</th><th className="p-3">{t('entry.dueDate')}</th><th className="p-3">{t('entry.value')}</th><th className="p-3">{t('entry.open')}</th><th className="p-3">{t('entry.status')}</th><th/></tr></thead><tbody className="divide-y">{entries.map(e=><tr key={e.id}><td className="p-3">{e.direction==='payable'?t('entry.payShort'):t('entry.receiveShort')}</td><td className="p-3"><strong>{e.description}</strong><br/><small>{e.counterpartName}</small></td><td className="p-3">{formatDateShort(e.dueDate)}</td><td className="p-3">{formatCurrency(e.netAmount)}</td><td className="p-3 font-semibold">{formatCurrency(e.openAmount)}</td><td className="p-3">{t(`status.${e.status}`)}</td><td className="p-3">{e.openAmount>0&&!['canceled'].includes(e.status)&&<button onClick={()=>onSettle(e)} className="min-h-9 px-2 text-xs font-semibold text-vinho">{t('entry.settle')}</button>}</td></tr>)}</tbody></table></div>
  </>}
function Suppliers({suppliers}:{suppliers:Supplier[]}){
  const t = useTranslations('admin.finance')
  return <div className="grid gap-3 md:grid-cols-2">{suppliers.map(s=><article key={s.id} className="rounded-xl border p-5"><Building2 className="size-5 text-vinho"/><h3 className="mt-3 font-semibold">{s.name}</h3><p className="text-xs text-texto-suave">{s.document||t('supplier.noDocument')} · {s.phone||t('supplier.noPhone')}</p>{!s.active&&<span className="mt-2 inline-block text-xs text-destructive">{t('supplier.inactive')}</span>}</article>)}</div>}
function Purchases({purchases,onRefresh}:{purchases:Purchase[];onRefresh:()=>Promise<void>}){
  const t = useTranslations('admin.finance')
  async function action(p:Purchase,kind:'order'|'receive'){const pending=p.items.filter(i=>i.receivedQuantity<i.orderedQuantity).map(i=>({productId:i.productId,quantity:i.orderedQuantity-i.receivedQuantity,expiresAt:i.expiresAt||undefined}));// A chave descreve O QUE está sendo recebido: dois cliques no mesmo
// botão são a mesma conferência, e o segundo não dá entrada de novo.
const body=kind==='receive'?{items:pending,idempotencyKey:`receipt:${p.id}:${pending.map(i=>`${i.productId}x${i.quantity}`).join(',')}`.slice(0,120)}:undefined;await adminFetch(`/api/admin/finance/purchases/${p.id}/${kind}`,{method:'POST',headers:body?{'content-type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});await onRefresh()}return <div className="grid gap-3">{purchases.map(p=><article key={p.id} className="grid gap-4 rounded-xl border p-5 md:grid-cols-[1fr_auto_auto]"><div><p className="text-xs text-texto-suave">{p.number} · {t(`status.${p.status}`)}</p><h3 className="font-semibold">{p.supplierName}</h3><p className="text-xs text-texto-suave">{t('purchase.itemCount',{count:p.items.length})}</p></div><strong>{formatCurrency(p.total)}</strong><div>{p.status==='draft'&&<button onClick={()=>void action(p,'order')} className="rounded-lg bg-vinho px-4 py-2 text-xs font-semibold text-white">{t('purchase.confirm')}</button>}{['ordered','partially_received'].includes(p.status)&&<button onClick={()=>void action(p,'receive')} className="rounded-lg border px-4 py-2 text-xs font-semibold">{t('purchase.receiveAll')}</button>}</div></article>)}</div>}
function Dialog({children,onClose}:{children:React.ReactNode;onClose:()=>void}){
  const t = useTranslations('admin.finance')
  return <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-3 sm:p-4" onClick={onClose}><div onClick={(e)=>e.stopPropagation()} className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-xl bg-background p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl sm:p-6">{children}<button type="button" onClick={onClose} className="mt-3 min-h-10 px-3 text-sm">{t('entry.cancel')}</button></div></div>}
function EntryForm({config,onClose,onSaved}:{config?:Config;onClose:()=>void;onSaved:()=>void}){
  const t = useTranslations('admin.finance')
  async function submit(e:React.FormEvent<HTMLFormElement>){e.preventDefault();const v=Object.fromEntries(new FormData(e.currentTarget));const r=await adminFetch('/api/admin/finance',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...v,amount:Math.round(Number(v.amount)*100),competenceDate:v.dueDate})});if(r.ok)onSaved()}return <Dialog onClose={onClose}><form onSubmit={submit} className="space-y-3"><h2 className="font-heading text-2xl text-bordo">{t('entry.new')}</h2><select name="direction" className="h-11 w-full rounded-lg border px-3 text-base sm:text-sm"><option value="payable">{t('entry.payable')}</option><option value="receivable">{t('entry.receivable')}</option></select><input name="description" required placeholder={t('entry.description')} className="h-11 w-full rounded-lg border px-3 text-base sm:text-sm"/><input name="counterpartName" placeholder={t('entry.counterparty')} className="h-11 w-full rounded-lg border px-3 text-base sm:text-sm"/><div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><input name="dueDate" required type="date" className="h-11 w-full rounded-lg border px-3 text-base sm:text-sm"/><input name="amount" required type="number" inputMode="decimal" min=".01" step=".01" placeholder={t('entry.amount')} className="h-11 w-full rounded-lg border px-3 text-base sm:text-sm"/></div><select name="categoryId" className="h-11 w-full rounded-lg border px-3 text-base sm:text-sm"><option value="">{t('entry.uncategorized')}</option>{config?.categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select><button className="min-h-11 w-full rounded-lg bg-vinho font-semibold text-white">{t('entry.save')}</button></form></Dialog>}
function SupplierForm({onClose,onSaved}:{onClose:()=>void;onSaved:()=>void}){
  const t = useTranslations('admin.finance')
  async function submit(e:React.FormEvent<HTMLFormElement>){e.preventDefault();const v=Object.fromEntries(new FormData(e.currentTarget));const r=await adminFetch('/api/admin/finance/suppliers',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(v)});if(r.ok)onSaved()}return <Dialog onClose={onClose}><form onSubmit={submit} className="space-y-3"><h2 className="font-heading text-2xl text-bordo">{t('supplier.new')}</h2>{([['name','supplier.name'],['document','supplier.document'],['email','supplier.email'],['phone','supplier.phone'],['contactName','supplier.contact'],['paymentTerms','purchase.paymentTerms']] as const).map(([name,key])=><input key={name} name={name} required={name==='name'} placeholder={t(key)} className="h-11 w-full rounded-lg border px-3 text-base sm:text-sm"/>)}<button className="min-h-11 w-full rounded-lg bg-vinho font-semibold text-white">{t('entry.save')}</button></form></Dialog>}
function PurchaseForm({suppliers,products,onClose,onSaved}:{suppliers:Supplier[];products:Product[];onClose:()=>void;onSaved:()=>void}){
  const t = useTranslations('admin.finance')
  const [rows,setRows]=useState([{productId:'',quantity:1,unitCost:0,expiresAt:''}]);async function submit(e:React.FormEvent<HTMLFormElement>){e.preventDefault();const f=new FormData(e.currentTarget);const items=rows.map(r=>({...r,unitCost:Math.round(r.unitCost*100)}));const subtotal=items.reduce((s,i)=>s+i.quantity*i.unitCost,0);const r=await adminFetch('/api/admin/finance/purchases',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({supplierId:f.get('supplierId'),items,paymentPlan:[{dueDate:f.get('dueDate'),amount:subtotal}],freightAmount:0,discountAmount:0})});if(r.ok)onSaved()}return <Dialog onClose={onClose}><form onSubmit={submit} className="space-y-3"><h2 className="font-heading text-2xl text-bordo">{t('purchase.new')}</h2><select name="supplierId" required className="h-11 w-full rounded-lg border px-3 text-base sm:text-sm"><option value="">{t('supplier.label')}</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>{rows.map((row,index)=><div key={index} className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_5rem_7rem]"><select required value={row.productId} onChange={e=>setRows(rs=>rs.map((r,i)=>i===index?{...r,productId:e.target.value}:r))} className="col-span-2 h-11 w-full rounded-lg border px-2 text-base sm:col-span-1 sm:text-sm"><option value="">{t('purchase.product')}</option>{products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select><input type="number" inputMode="numeric" min="1" value={row.quantity} onChange={e=>setRows(rs=>rs.map((r,i)=>i===index?{...r,quantity:Number(e.target.value)}:r))} className="h-11 w-full rounded-lg border px-2 text-base sm:text-sm"/><input type="number" inputMode="decimal" step=".01" min="0" value={row.unitCost||''} placeholder={t('purchase.cost')} onChange={e=>setRows(rs=>rs.map((r,i)=>i===index?{...r,unitCost:Number(e.target.value)}:r))} className="h-11 w-full rounded-lg border px-2 text-base sm:text-sm"/></div>)}<button type="button" onClick={()=>setRows([...rows,{productId:'',quantity:1,unitCost:0,expiresAt:''}])} className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-vinho"><PackagePlus className="size-4"/>{t('purchase.addItem')}</button><input name="dueDate" required type="date" className="h-11 w-full rounded-lg border px-3 text-base sm:text-sm"/><button className="min-h-11 w-full rounded-lg bg-vinho font-semibold text-white">{t('purchase.create')}</button></form></Dialog>}
function SettlementForm({entry,accounts,onClose,onSaved}:{entry:Entry;accounts:Account[];onClose:()=>void;onSaved:()=>void}){
  const t = useTranslations('admin.finance')
  async function submit(e:React.FormEvent<HTMLFormElement>){e.preventDefault();const v=Object.fromEntries(new FormData(e.currentTarget));const r=await adminFetch(`/api/admin/finance/entries/${entry.id}/settle`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...v,amount:Math.round(Number(v.amount)*100),occurredAt:new Date(String(v.occurredAt)+'T12:00:00').toISOString()})});if(r.ok)onSaved()}return <Dialog onClose={onClose}><form onSubmit={submit} className="space-y-3"><h2 className="font-heading text-2xl text-bordo">{t('entry.settle')}</h2><p className="text-sm">{entry.description} · saldo {formatCurrency(entry.openAmount)}</p><input name="amount" type="number" inputMode="decimal" step=".01" max={entry.openAmount/100} defaultValue={(entry.openAmount/100).toFixed(2)} className="h-11 w-full rounded-lg border px-3 text-base sm:text-sm"/><input name="occurredAt" type="date" defaultValue={new Date().toISOString().slice(0,10)} className="h-11 w-full rounded-lg border px-3 text-base sm:text-sm"/><select name="cashAccountId" required className="h-11 w-full rounded-lg border px-3 text-base sm:text-sm"><option value="">{t('account.label')}</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select><select name="paymentMethod" className="h-11 w-full rounded-lg border px-3 text-base sm:text-sm"><option value="pix">Pix</option><option value="cash">{t('account.cash')}</option><option value="bank_transfer">{t('account.transfer')}</option><option value="credit_card">{t('account.card')}</option><option value="other">{t('account.other')}</option></select><button className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-vinho font-semibold text-white"><Check className="size-4"/>{t('entry.confirmSettle')}</button></form></Dialog>}
