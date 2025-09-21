import React, { useEffect, useMemo, useState } from 'react'
import {
  // data
  getInvoices, getPatients, getServices,
  getPayments, getBills, getBillPayments, getSuppliers, getExpenses,
  // creates
  createInvoice, createPayment, createExpense, createBillPayment,
} from '../../services/api'
import { currency } from '../../utils/format'

const todayYMD = () => new Date().toISOString().slice(0,10)
const parseAmount = (v) => Number(String(v ?? '').replace(/,/g, '').trim()) || 0

export default function Finance() {
  // master data
  const [invoices, setInvoices] = useState([])
  const [patients, setPatients] = useState([])
  const [services, setServices] = useState([])
  const [payments, setPayments] = useState([])
  const [bills, setBills] = useState([])
  const [billPays, setBillPays] = useState([])
  const [suppliers, setSuppliers] = useState([])
  const [expenses, setExpenses] = useState([])

  // ui
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [flash, setFlash] = useState('')

  // daily scope
  const [day, setDay] = useState(todayYMD())
  const [q, setQ] = useState('')

  // ====== CHARGE PATIENT (invoice with items) ======
  const [cpPatientId, setCpPatientId] = useState('')
  const [cpItems, setCpItems] = useState([]) // [{serviceId, name, qty, unitPrice, notes}]
  const [cpDiscount, setCpDiscount] = useState('') // optional absolute discount
  const [cpMarkPaid, setCpMarkPaid] = useState(false)
  const [cpMethod, setCpMethod] = useState('Cash')
  const [cpSaving, setCpSaving] = useState(false)

  function addItem() {
    setCpItems(prev => [...prev, { id: crypto.randomUUID(), serviceId:'', name:'', qty:1, unitPrice:0, notes:'' }])
  }
  function updateItem(id, patch) {
    setCpItems(prev => prev.map(r => r.id===id ? {...r, ...patch} : r))
  }
  function removeItem(id) {
    setCpItems(prev => prev.filter(r => r.id!==id))
  }

  useEffect(() => {
    // when service picked, fill name + unitPrice from services list
    cpItems.forEach(it => {
      if (it.serviceId && !it._hydrated) {
        const svc = services.find(s => s.id === it.serviceId)
        if (svc) updateItem(it.id, { name: svc.name || 'Service', unitPrice: Number(svc.cost || 0), _hydrated: true })
      }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cpItems.map(it => it.serviceId).join(','), services])

  const cpSubtotal = useMemo(() =>
    cpItems.reduce((s, r) => s + Number(r.qty||0)*Number(r.unitPrice||0), 0)
  , [cpItems])
  const cpDiscountNum = useMemo(() => Math.max(0, parseAmount(cpDiscount)), [cpDiscount])
  const cpTotal = useMemo(() => Math.max(0, cpSubtotal - cpDiscountNum), [cpSubtotal, cpDiscountNum])

  const canSaveCharge = cpPatientId && cpItems.length>0 && cpItems.every(r => r.serviceId && Number(r.qty)>0)

  async function saveCharge(e){
    e.preventDefault()
    if (!canSaveCharge) return
    setError(''); setFlash('')
    try {
      setCpSaving(true)
      const items = cpItems.map(r => ({
        serviceId: r.serviceId,
        name: r.name || '',
        qty: Number(r.qty || 1),
        unitPrice: Number(r.unitPrice || 0),
        lineTotal: Number(r.qty || 1) * Number(r.unitPrice || 0),
        notes: r.notes || ''
      }))
      const payload = {
        date: day,
        patientId: cpPatientId,
        // keep simple compatibility fields too:
        serviceId: items[0]?.serviceId || '',
        status: cpMarkPaid ? 'paid' : 'unpaid',
        total: cpTotal,
        paymentType: cpMarkPaid ? cpMethod : undefined,
        discount: cpDiscountNum || 0,
        items
      }
      const inv = await createInvoice(payload)
      setInvoices(prev => [...prev, inv])

      if (cpMarkPaid && cpTotal > 0) {
        const pay = await createPayment({
          invoiceId: inv.id,
          amount: cpTotal,
          method: cpMethod,
          date: day,
          notes: 'Auto from Charge Patient',
          createdAt: Date.now()
        })
        setPayments(prev => [...prev, pay])
      }

      // reset charge form
      setCpPatientId(''); setCpItems([]); setCpDiscount(''); setCpMarkPaid(false); setCpMethod('Cash')
      setFlash('Charge saved' + (cpMarkPaid ? ' and payment recorded.' : '.'))
    } catch (err) {
      setError(err?.message || 'Failed to save charge')
    } finally {
      setCpSaving(false)
      setTimeout(()=>setFlash(''), 2000)
    }
  }

  // ===== load & refresh =====
  async function loadAll() {
    setError('')
    try {
      setLoading(true)
      const [i, p, s, pays, apBills, apPays, sups, exps] = await Promise.all([
        getInvoices(), getPatients(), getServices(), getPayments(),
        getBills(), getBillPayments(), getSuppliers(), getExpenses()
      ])
      setInvoices(Array.isArray(i) ? i : [])
      setPatients(Array.isArray(p) ? p : [])
      setServices(Array.isArray(s) ? s : [])
      setPayments(Array.isArray(pays) ? pays : [])
      setBills(Array.isArray(apBills) ? apBills : [])
      setBillPays(Array.isArray(apPays) ? apPays : [])
      setSuppliers(Array.isArray(sups) ? sups : [])
      setExpenses(Array.isArray(exps) ? exps : [])
    } catch (e) {
      setError(e?.message || 'Failed to load finance data')
    } finally {
      setLoading(false)
    }
  }
  useEffect(()=>{ loadAll() }, [])
  useEffect(() => {
    const id = setInterval(loadAll, 30000)
    return () => clearInterval(id)
  }, [])

  // lookups
  const patientName = useMemo(() => {
    const m = new Map(patients.map(p => [p.id, [p?.info?.lastName, p?.info?.firstName].filter(Boolean).join(', ')]))
    return id => m.get(id) || '—'
  }, [patients])
  const serviceName = useMemo(() => {
    const m = new Map(services.map(s => [s.id, s.name || 'Service']))
    return id => m.get(id) || '—'
  }, [services])
  const supplierName = useMemo(() => {
    const m = new Map(suppliers.map(s => [s.id, s?.info?.name || 'Supplier']))
    return id => m.get(id) || '—'
  }, [suppliers])
  const invoiceById = useMemo(() => new Map(invoices.map(x => [x.id, x])), [invoices])
  const billById    = useMemo(() => new Map(bills.map(x => [x.id, x])), [bills])

  // balances
  const paidByInvoice = useMemo(() => {
    const map = new Map()
    payments.forEach(pay => map.set(pay.invoiceId, (map.get(pay.invoiceId) || 0) + Number(pay.amount || 0)))
    return id => map.get(id) || 0
  }, [payments])
  const invEnriched = useMemo(() => (invoices || []).map(inv => {
    const paid = paidByInvoice(inv.id)
    const total = Number(inv.total || 0)
    const balance = Math.max(0, total - paid)
    let status = (inv.status || '').toLowerCase()
    if (total > 0) status = paid === 0 ? 'unpaid' : (paid < total ? 'partial' : 'paid')
    return { ...inv, paid, balance, status }
  }), [invoices, paidByInvoice])

  const paidByBill = useMemo(() => {
    const map = new Map()
    billPays.forEach(bp => map.set(bp.billId, (map.get(bp.billId) || 0) + Number(bp.amount || 0)))
    return id => map.get(id) || 0
  }, [billPays])
  const billEnriched = useMemo(() => (bills || []).map(b => {
    const paid = paidByBill(b.id)
    const total = Number(b.total || 0)
    const balance = Math.max(0, total - paid)
    let status = (b.status || '').toLowerCase()
    if (total > 0) status = paid === 0 ? 'unpaid' : (paid < total ? 'partial' : 'paid')
    return { ...b, paid, balance, status }
  }), [bills, paidByBill])

  const payableInvoices = useMemo(() =>
    invEnriched.filter(i => i.balance > 0).sort((a,b)=> a.date<b.date?1:-1)
  , [invEnriched])
  const payableBills = useMemo(() =>
    billEnriched.filter(b => b.balance > 0).sort((a,b)=> a.date<b.date?1:-1)
  , [billEnriched])

  // ===== record patient payment =====
  const [payInvoiceId, setPayInvoiceId] = useState('')
  const [payAmount, setPayAmount] = useState('')
  const [payMethod, setPayMethod] = useState('Cash')
  const [payNotes, setPayNotes] = useState('')
  const [savingPay, setSavingPay] = useState(false)
  useEffect(() => {
    const inv = payableInvoices.find(x => x.id === payInvoiceId)
    if (inv) setPayAmount(String(inv.balance))
  }, [payInvoiceId, payableInvoices])
  async function submitPayment(e){
    e.preventDefault()
    setError(''); setFlash('')
    if (!payInvoiceId) return setError('Select an invoice.')
    const inv = payableInvoices.find(x => x.id === payInvoiceId)
    const amt = parseAmount(payAmount)
    if (!isFinite(amt) || amt <= 0) return setError('Amount must be > 0.')
    if (inv && amt > inv.balance) return setError(`Amount exceeds balance (${currency(inv.balance)}).`)
    try {
      setSavingPay(true)
      const created = await createPayment({ invoiceId: payInvoiceId, amount: amt, method: payMethod, date: day, notes: payNotes, createdAt: Date.now() })
      setPayments(prev => [...prev, created])
      setPayInvoiceId(''); setPayAmount(''); setPayNotes('')
      setFlash('Payment recorded.')
    } catch (err) {
      setError(err?.message || 'Failed to record payment')
    } finally {
      setSavingPay(false)
      setTimeout(()=>setFlash(''), 2000)
    }
  }

  // ===== record expense =====
  const [expCategory, setExpCategory] = useState('')
  const [expDescription, setExpDescription] = useState('')
  const [expSupplierId, setExpSupplierId] = useState('')
  const [expMethod, setExpMethod] = useState('Cash')
  const [expAmount, setExpAmount] = useState('')
  const [expNotes, setExpNotes] = useState('')
  const [savingExp, setSavingExp] = useState(false)
  async function submitExpense(e){
    e.preventDefault()
    setError(''); setFlash('')
    const amt = parseAmount(expAmount)
    if (!isFinite(amt) || amt <= 0) return setError('Expense amount must be > 0.')
    if (!expCategory && !expDescription) return setError('Add a category or description.')
    try {
      setSavingExp(true)
      const created = await createExpense({ date: day, category: expCategory || 'Expense', description: expDescription || '', supplierId: expSupplierId || undefined, method: expMethod, amount: amt, notes: expNotes, createdAt: Date.now() })
      setExpenses(prev => [created, ...prev])
      setExpCategory(''); setExpDescription(''); setExpSupplierId(''); setExpAmount(''); setExpNotes('')
      setFlash('Expense recorded.')
    } catch (err) {
      setError(err?.message || 'Failed to record expense')
    } finally {
      setSavingExp(false)
      setTimeout(()=>setFlash(''), 2000)
    }
  }

  // ===== record bill payment =====
  const [bpBillId, setBpBillId] = useState('')
  const [bpAmount, setBpAmount] = useState('')
  const [bpMethod, setBpMethod] = useState('Cash')
  const [bpNotes, setBpNotes] = useState('')
  const [savingBp, setSavingBp] = useState(false)
  useEffect(() => {
    const b = payableBills.find(x => x.id === bpBillId)
    if (b) setBpAmount(String(b.balance))
  }, [bpBillId, payableBills])
  async function submitBillPayment(e){
    e.preventDefault()
    setError(''); setFlash('')
    if (!bpBillId) return setError('Select a bill.')
    const b = payableBills.find(x => x.id === bpBillId)
    const amt = parseAmount(bpAmount)
    if (!isFinite(amt) || amt <= 0) return setError('Payment amount must be > 0.')
    if (b && amt > b.balance) return setError(`Amount exceeds bill balance (${currency(b.balance)}).`)
    try {
      setSavingBp(true)
      const created = await createBillPayment({ billId: bpBillId, amount: amt, method: bpMethod, date: day, notes: bpNotes, createdAt: Date.now() })
      setBillPays(prev => [...prev, created])
      setBpBillId(''); setBpAmount(''); setBpNotes('')
      setFlash('Bill payment recorded.')
    } catch (err) {
      setError(err?.message || 'Failed to record bill payment')
    } finally {
      setSavingBp(false)
      setTimeout(()=>setFlash(''), 2000)
    }
  }

  // ===== journal (Charges + cash movements) =====
  const journal = useMemo(() => {
    const rows = []

    // Charges (non-cash): invoices on selected day
    for (const inv of invoices) {
      if (inv.date !== day) continue
      const items = Array.isArray(inv.items) ? inv.items : (inv.serviceId ? [{ serviceId: inv.serviceId, name: serviceName(inv.serviceId), qty: 1, unitPrice: Number(inv.total||0), lineTotal: Number(inv.total||0) }] : [])
      rows.push({
        id: `inv:${inv.id}`,
        kind: 'Charge',
        type: 'Invoice Issued',
        date: inv.date,
        createdAt: Number(inv.createdAt || 0),
        method: inv.paymentType || '—',
        who: inv.patientId ? patientName(inv.patientId) : '—',
        what: items.map(it => `${it.name || serviceName(it.serviceId)} ×${it.qty||1}`).join(' • '),
        amount: 0,               // non-cash; excluded from cash totals
        billed: Number(inv.total || 0),
        extra: inv.status || 'unpaid'
      })
    }

    // Income: patient payments
    for (const p of payments) {
      if (p.date !== day) continue
      const inv = invoiceById.get(p.invoiceId) || {}
      rows.push({
        id: `pay:${p.id}`,
        kind: 'Income',
        type: 'Patient Payment',
        date: p.date,
        createdAt: Number(p.createdAt || 0),
        method: p.method || '—',
        who: inv.patientId ? patientName(inv.patientId) : '—',
        what: inv.serviceId ? serviceName(inv.serviceId) : (inv.serviceName || ''),
        amount: Number(p.amount || 0),
        extra: p.notes || ''
      })
    }

    // Outflows: bill payments
    for (const bp of billPays) {
      if (bp.date !== day) continue
      const b = billById.get(bp.billId) || {}
      rows.push({
        id: `bp:${bp.id}`,
        kind: 'Outflow',
        type: 'Bill Payment',
        date: bp.date,
        createdAt: Number(bp.createdAt || 0),
        method: bp.method || '—',
        who: b.supplierId ? supplierName(b.supplierId) : '—',
        what: b.notes || '',
        amount: -Math.abs(Number(bp.amount || 0)),
        extra: bp.notes || ''
      })
    }

    // Outflows: expenses
    for (const e of expenses) {
      if (e.date !== day) continue
      rows.push({
        id: `exp:${e.id}`,
        kind: 'Outflow',
        type: e.category || 'Expense',
        date: e.date,
        createdAt: Number(e.createdAt || 0),
        method: e.method || '—',
        who: e.supplierId ? supplierName(e.supplierId) : '',
        what: e.description || '',
        amount: -Math.abs(Number(e.amount || 0)),
        extra: e.notes || ''
      })
    }

    // sort + filter
    rows.sort((a,b) => (b.createdAt||0) - (a.createdAt||0))
    const needle = q.trim().toLowerCase()
    return needle
      ? rows.filter(r => `${r.type} ${r.method} ${r.who} ${r.what} ${r.extra}`.toLowerCase().includes(needle))
      : rows
  }, [invoices, payments, billPays, expenses, patientName, serviceName, supplierName, invoiceById, billById, day, q])

  const totals = useMemo(() => {
    let income = 0, out = 0, billed = 0
    for (const r of journal) {
      if (r.kind === 'Charge') billed += Number(r.billed || 0)
      else if (r.amount >= 0) income += r.amount
      else out += -r.amount
    }
    return { income, out, net: income - out, billed }
  }, [journal])

  // ===== UI =====
  return (
    <section className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
        <h2 className="text-lg font-semibold">Daily Cashbook</h2>
        <div className="flex items-center gap-2">
          <label className="text-xs text-gray-600">Day</label>
          <input type="date" value={day} onChange={e=>setDay(e.target.value)} />
          <button className="btn btn-outline" onClick={loadAll} disabled={loading}>
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </div>
      {error && <div className="text-sm text-rose-700">{error}</div>}
      {flash && <div className="text-sm text-emerald-700">{flash}</div>}

      {/* ===== Quick Entry Row ===== */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Charge Patient (invoice with items) */}
        <div className="card">
          <h3 className="font-semibold mb-2">Charge Patient</h3>
          <form className="grid gap-2" onSubmit={saveCharge}>
            <div>
              <label className="block mb-1">Patient</label>
              <select value={cpPatientId} onChange={e=>setCpPatientId(e.target.value)}>
                <option value="">— Select patient —</option>
                {patients.map(p => (
                  <option key={p.id} value={p.id}>{patientName(p.id)}</option>
                ))}
              </select>
            </div>

            {/* items table */}
            <div className="border border-gray-200 rounded-xl p-2">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs text-gray-600">Items</span>
                <button type="button" className="btn btn-outline btn-sm" onClick={addItem}>Add item</button>
              </div>
              {cpItems.length === 0 && <div className="text-xs text-gray-500">No items yet.</div>}
              {cpItems.map(row => (
                <div key={row.id} className="grid grid-cols-12 gap-2 items-end mb-2">
                  <div className="col-span-5">
                    <label className="block mb-1 text-xs">Service</label>
                    <select value={row.serviceId} onChange={e=>updateItem(row.id,{ serviceId: e.target.value, _hydrated:false })}>
                      <option value="">— Select service —</option>
                      {services.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </div>
                  <div className="col-span-2">
                    <label className="block mb-1 text-xs">Qty</label>
                    <input inputMode="numeric" value={row.qty} onChange={e=>updateItem(row.id,{ qty: Number(e.target.value || 0) })}/>
                  </div>
                  <div className="col-span-3">
                    <label className="block mb-1 text-xs">Unit Price</label>
                    <input inputMode="decimal" value={row.unitPrice} onChange={e=>updateItem(row.id,{ unitPrice: parseAmount(e.target.value) })}/>
                  </div>
                  <div className="col-span-2">
                    <label className="block mb-1 text-xs">Line</label>
                    <div className="text-sm">{currency((Number(row.qty||0))*(Number(row.unitPrice||0)))}</div>
                  </div>
                  <div className="col-span-10">
                    <label className="block mb-1 text-xs">Notes</label>
                    <input value={row.notes||''} onChange={e=>updateItem(row.id,{ notes: e.target.value })}/>
                  </div>
                  <div className="col-span-2">
                    <button type="button" className="btn btn-outline btn-sm w-full" onClick={()=>removeItem(row.id)}>Remove</button>
                  </div>
                </div>
              ))}
              <div className="flex items-center justify-between mt-2 text-sm">
                <div className="text-gray-600">Subtotal: <strong>{currency(cpSubtotal)}</strong></div>
                <div className="flex items-center gap-2">
                  <span className="text-gray-600">Discount</span>
                  <input className="w-28" placeholder="0.00" value={cpDiscount} onChange={e=>setCpDiscount(e.target.value)} />
                </div>
                <div>Total: <strong>{currency(cpTotal)}</strong></div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 items-center">
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={cpMarkPaid} onChange={e=>setCpMarkPaid(e.target.checked)} />
                <span className="text-sm">Mark as paid now</span>
              </label>
              <select disabled={!cpMarkPaid} value={cpMethod} onChange={e=>setCpMethod(e.target.value)}>
                <option>Cash</option><option>Card</option><option>GCash</option><option>Bank Transfer</option><option>Other</option>
              </select>
            </div>

            <button className="btn btn-primary" type="submit" disabled={!canSaveCharge || cpSaving}>
              {cpSaving ? 'Saving…' : 'Create Invoice'}
            </button>
          </form>
        </div>

        {/* Record Patient Payment */}
        <div className="card">
          <h3 className="font-semibold mb-2">Record Payment</h3>
          <form className="grid gap-2" onSubmit={submitPayment}>
            <div>
              <label className="block mb-1">Invoice</label>
              <select value={payInvoiceId} onChange={e=>setPayInvoiceId(e.target.value)}>
                <option value="">— Select unpaid/partial invoice —</option>
                {payableInvoices.map(i => (
                  <option key={i.id} value={i.id}>
                    {i.date} • {patientName(i.patientId)} • {serviceName(i.serviceId)} • Bal: {currency(i.balance)}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block mb-1">Amount</label>
                <input inputMode="decimal" placeholder="0.00" value={payAmount} onChange={e=>setPayAmount(e.target.value)} />
              </div>
              <div>
                <label className="block mb-1">Method</label>
                <select value={payMethod} onChange={e=>setPayMethod(e.target.value)}>
                  <option>Cash</option><option>Card</option><option>GCash</option><option>Bank Transfer</option><option>Other</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block mb-1">Notes (optional)</label>
              <input placeholder="e.g., Partial payment" value={payNotes} onChange={e=>setPayNotes(e.target.value)} />
            </div>
            <button className="btn btn-primary" type="submit" disabled={savingPay || !payInvoiceId}>
              {savingPay ? 'Saving…' : 'Record Payment'}
            </button>
          </form>
        </div>

        {/* Record Expense / Bill Payment (unchanged from earlier except styling) */}
        <div className="card">
          <h3 className="font-semibold mb-2">Record Expense</h3>
          <form className="grid gap-2" onSubmit={submitExpense}>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block mb-1">Category</label>
                <input placeholder="e.g., Supplies" value={expCategory} onChange={e=>setExpCategory(e.target.value)} />
              </div>
              <div>
                <label className="block mb-1">Supplier (optional)</label>
                <select value={expSupplierId} onChange={e=>setExpSupplierId(e.target.value)}>
                  <option value="">— None —</option>
                  {suppliers.map(s => <option key={s.id} value={s.id}>{supplierName(s.id)}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="block mb-1">Description</label>
              <input placeholder="e.g., Composite resin A2" value={expDescription} onChange={e=>setExpDescription(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block mb-1">Amount</label>
                <input inputMode="decimal" placeholder="0.00" value={expAmount} onChange={e=>setExpAmount(e.target.value)} />
              </div>
              <div>
                <label className="block mb-1">Method</label>
                <select value={expMethod} onChange={e=>setExpMethod(e.target.value)}>
                  <option>Cash</option><option>Card</option><option>Bank Transfer</option><option>Other</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block mb-1">Notes (optional)</label>
              <input placeholder="" value={expNotes} onChange={e=>setExpNotes(e.target.value)} />
            </div>
            <button className="btn btn-danger" type="submit" disabled={savingExp}>
              {savingExp ? 'Saving…' : 'Record Expense'}
            </button>
          </form>

          <div className="divider my-3"></div>

          <h3 className="font-semibold mb-2">Record Bill Payment</h3>
          <form className="grid gap-2" onSubmit={submitBillPayment}>
            <div>
              <label className="block mb-1">Bill</label>
              <select value={bpBillId} onChange={e=>setBpBillId(e.target.value)}>
                <option value="">— Select unpaid/partial bill —</option>
                {payableBills.map(b => (
                  <option key={b.id} value={b.id}>
                    {b.date} • {supplierName(b.supplierId)} • Bal: {currency(b.balance)}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block mb-1">Amount</label>
                <input inputMode="decimal" placeholder="0.00" value={bpAmount} onChange={e=>setBpAmount(e.target.value)} />
              </div>
              <div>
                <label className="block mb-1">Method</label>
                <select value={bpMethod} onChange={e=>setBpMethod(e.target.value)}>
                  <option>Cash</option><option>Card</option><option>Bank Transfer</option><option>Other</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block mb-1">Notes (optional)</label>
              <input placeholder="" value={bpNotes} onChange={e=>setBpNotes(e.target.value)} />
            </div>
            <button className="btn btn-warning" type="submit" disabled={savingBp || !bpBillId}>
              {savingBp ? 'Saving…' : 'Record Bill Payment'}
            </button>
          </form>
        </div>
      </div>

      {/* ===== Day totals ===== */}
      <section className="grid grid-cols-4 gap-4">
        <div className="kpi kpi-brand">
          <div className="kpi-label">Billed (non-cash)</div>
          <div className="kpi-value">{currency(totals.billed)}</div>
        </div>
        <div className="kpi kpi-success">
          <div className="kpi-label">Cash In</div>
          <div className="kpi-value text-emerald-700">{currency(totals.income)}</div>
        </div>
        <div className="kpi kpi-danger">
          <div className="kpi-label">Cash Out</div>
          <div className="kpi-value text-rose-700">{currency(totals.out)}</div>
        </div>
        <div className="kpi kpi-info">
          <div className="kpi-label">Net Cash</div>
          <div className="kpi-value">{currency(totals.net)}</div>
        </div>
      </section>

      {/* ===== Running Journal ===== */}
      <div className="card overflow-x-auto">
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-semibold">Transactions for {day}</h3>
          <input placeholder="Search type/who/method/desc…" value={q} onChange={e=>setQ(e.target.value)} />
        </div>
        <table className="table">
          <thead className="text-left text-gray-500">
            <tr>
              <th className="py-2">Time</th>
              <th>Type</th>
              <th>Who</th>
              <th>Description</th>
              <th>Method</th>
              <th className="text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {journal.map(r => {
              const time = r.createdAt ? new Date(r.createdAt).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'}) : '—'
              const amountCell = r.kind==='Charge'
                ? <span className="text-gray-600">Billed: <strong>{currency(r.billed)}</strong></span>
                : <span className={`${r.amount<0?'text-rose-700':'text-emerald-700'}`}>{currency(r.amount)}</span>
              return (
                <tr key={r.id}>
                  <td className="py-2">{time}</td>
                  <td>
                    <span className={`badge ${r.kind==='Income' ? 'badge-success' : r.kind==='Outflow' ? 'badge-danger' : 'badge-muted'}`}>
                      {r.type}
                    </span>
                  </td>
                  <td>{r.who || '—'}</td>
                  <td className="text-gray-700">{[r.what, r.extra].filter(Boolean).join(' · ') || '—'}</td>
                  <td>{r.method || '—'}</td>
                  <td className="text-right">{amountCell}</td>
                </tr>
              )
            })}
            {journal.length === 0 && (
              <tr><td colSpan="6" className="py-2 text-sm text-gray-500">{loading ? 'Loading…' : 'No transactions for this day.'}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}
