import React, { useEffect, useMemo, useState } from 'react'
import { getStocks, createStock, updateStock, deleteStock, adjustStock } from '../../services/api'

const empty = { productName:'', quantity:'', reorderLevel:'', reorderQuantity:'', supplierId:'', notes:'' }

export default function Stocks() {
  const [rows, setRows] = useState([])
  const [form, setForm] = useState(empty)
  const [editingId, setEditingId] = useState(null)
  const [q, setQ] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function refresh() {
    try {
      setLoading(true); setError('')
      const data = await getStocks()
      setRows(data)
    } catch (e) {
      setError(e?.message || 'Failed to load stocks')
    } finally {
      setLoading(false)
    }
  }
  useEffect(()=>{ refresh() }, [])

  function startNew(){ setEditingId(null); setForm(empty) }
  function startEdit(s){ setEditingId(s.id); setForm({ ...s }) }

  const isValid =
    form.productName &&
    form.quantity !== '' &&
    form.reorderLevel !== '' &&
    form.reorderQuantity !== ''

  async function save(){
    if(!isValid) return
    const payload = {
      ...form,
      quantity: Number(form.quantity || 0),
      reorderLevel: Number(form.reorderLevel || 0),
      reorderQuantity: Number(form.reorderQuantity || 0),
    }
    try {
      setLoading(true); setError('')
      if(editingId) await updateStock(editingId, payload)
      else await createStock(payload)
      startNew()
      await refresh()
    } catch (e) {
      setError(e?.message || 'Failed to save item')
    } finally {
      setLoading(false)
    }
  }

  async function remove(id){
    if(!confirm('Delete item?')) return
    try {
      setLoading(true); setError('')
      await deleteStock(id)
      await refresh()
    } catch (e) {
      setError(e?.message || 'Failed to delete item')
    } finally {
      setLoading(false)
    }
  }

  async function adjust(id, currentQty, delta){
    const next = Number(currentQty || 0) + Number(delta || 0)
    if (next < 0) return // prevent negative
    try {
      setLoading(true); setError('')
      await adjustStock(id, delta)
      await refresh()
    } catch (e) {
      setError(e?.message || 'Failed to adjust stock')
    } finally {
      setLoading(false)
    }
  }

  const filtered = useMemo(()=> rows.filter(s => {
    const hay = `${s.productName} ${s.supplierId} ${s.notes || ''}`.toLowerCase()
    return !q || hay.includes(q.toLowerCase())
  }), [rows, q])

  // Low-stock first, then A→Z
  const sorted = useMemo(()=> [...filtered].sort((A, B) => {
    const aLow = Number(A.quantity||0) <= Number(A.reorderLevel||0)
    const bLow = Number(B.quantity||0) <= Number(B.reorderLevel||0)
    if (aLow !== bLow) return aLow ? -1 : 1
    return (A.productName || '').localeCompare(B.productName || '')
  }), [filtered])

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Stocks</h2>
        <div className="flex gap-2">
          <input placeholder="Search product / supplier…" value={q} onChange={e=>setQ(e.target.value)} />
          <button className="btn btn-secondary" onClick={startNew}>New</button>
          <button className="btn btn-primary" onClick={save} disabled={!isValid || loading}>
            {editingId? 'Save Changes' : 'Add Item'}
          </button>
        </div>
      </div>

      {error && <div className="card text-rose-700 text-sm">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card lg:col-span-2 overflow-x-auto">
          <table className="table">
            <thead className="text-left text-gray-500">
              <tr>
                <th className="py-2">Product</th>
                <th className="text-right">Qty</th>
                <th className="text-right">Reorder Level</th>
                <th className="text-right">Reorder Qty</th>
                <th>Supplier</th>
                <th>Notes</th>
                <th></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {sorted.map(s => {
                const low = Number(s.quantity||0) <= Number(s.reorderLevel||0)
                return (
                  <tr key={s.id} className={editingId===s.id? 'bg-rose-50' : ''}>
                    <td className="py-2">
                      {s.productName}
                      {low && <span className="ml-2 text-xs text-rose-700 font-medium">Low</span>}
                    </td>
                    <td className="text-right">{s.quantity}</td>
                    <td className={`text-right ${low ? 'text-rose-700 font-medium' : ''}`}>{s.reorderLevel}</td>
                    <td className="text-right">{s.reorderQuantity}</td>
                    <td>{s.supplierId}</td>
                    <td className="max-w-[200px] truncate" title={s.notes}>{s.notes}</td>
                    <td className="text-right space-x-2">
                      <button className="btn btn-success" onClick={()=>adjust(s.id, s.quantity, +1)}>+1</button>
                      <button className="btn btn-warning" onClick={()=>adjust(s.id, s.quantity, -1)}>-1</button>
                      {/* Quick add reorder qty */}
                      <button className="btn btn-primary" onClick={()=>adjust(s.id, s.quantity, Number(s.reorderQuantity||0))}>+Reorder</button>
                      <button className="btn btn-info" onClick={()=>startEdit(s)}>Edit</button>
                      <button className="btn btn-danger" onClick={()=>remove(s.id)}>Delete</button>
                    </td>
                  </tr>
                )
              })}
              {sorted.length===0 && (
                <tr><td colSpan="7" className="py-2 text-sm text-gray-500">
                  {loading ? 'Loading…' : 'No items found.'}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="space-y-3">
          <fieldset>
            <legend>Item Details</legend>
            <div className="grid grid-cols-2 gap-2">
              <div className="col-span-2">
                <label>Product Name</label>
                <input value={form.productName} onChange={e=>setForm({...form, productName:e.target.value})} />
              </div>
              <div>
                <label>Quantity</label>
                <input type="number" min="0" step="1"
                  value={form.quantity}
                  onChange={e=>setForm({...form, quantity:e.target.value})} />
              </div>
              <div>
                <label>Reorder Level</label>
                <input type="number" min="0" step="1"
                  value={form.reorderLevel}
                  onChange={e=>setForm({...form, reorderLevel:e.target.value})} />
              </div>
              <div>
                <label>Reorder Quantity</label>
                <input type="number" min="0" step="1"
                  value={form.reorderQuantity}
                  onChange={e=>setForm({...form, reorderQuantity:e.target.value})} />
              </div>
              <div>
                <label>Supplier</label>
                <input value={form.supplierId} onChange={e=>setForm({...form, supplierId:e.target.value})} />
              </div>
              <div className="col-span-2">
                <label>Notes</label>
                <textarea rows="3" value={form.notes} onChange={e=>setForm({...form, notes:e.target.value})} />
              </div>
            </div>
          </fieldset>
        </div>
      </div>
    </section>
  )
}
