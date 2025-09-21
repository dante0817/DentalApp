import React, { useEffect, useMemo, useState } from 'react'
import {
  getSuppliers, createSupplier, updateSupplier, deleteSupplier,
  getStocks,
  addSupplierContact, updateSupplierContact, deleteSupplierContact
} from '../../services/api'

const emptySupplier = {
  info: { name: '', contactName: '' },
  contact: { phone: '', email: '', address: '' },
  notes: '',
  preferred: false,
  contacts: []
}

const emptyContact = { role: 'Manager', name: '', phone: '', email: '', notes: '' }

export default function Suppliers() {
  const [rows, setRows] = useState([])
  const [stocks, setStocks] = useState([])

  const [form, setForm] = useState(emptySupplier)
  const [editingId, setEditingId] = useState(null)

  const [contactForm, setContactForm] = useState(emptyContact)
  const [editingContactId, setEditingContactId] = useState(null)

  const [textFilter, setTextFilter] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function refresh() {
    try {
      setLoading(true); setError('')
      const [suppliers, stk] = await Promise.all([getSuppliers(), getStocks()])
      setRows(sortByName(suppliers || []))
      setStocks(stk || [])
    } catch (e) {
      setError(e?.message || 'Failed to load suppliers')
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { refresh() }, [])

  // ---------- Helpers ----------
  function sortByName(list) {
    return [...list].sort((A, B) => (A?.info?.name || '').localeCompare(B?.info?.name || ''))
  }
  function clone(obj) {
    return JSON.parse(JSON.stringify(obj || {}))
  }
  function selected() {
    return rows.find(r => r.id === editingId) || null
  }
  const itemsFor = useMemo(() => {
    const by = new Map()
    stocks.forEach(it => {
      const key = it.supplierId || ''
      if (!by.has(key)) by.set(key, [])
      by.get(key).push(it)
    })
    return (supplierId) => by.get(supplierId) || []
  }, [stocks])

  function primaryContactName(s) {
    if (!s) return '—'
    if (s.contacts && s.contacts.length) return s.contacts[0].name || '—'
    return s.info?.contactName || '—'
  }

  // ---------- Supplier CRUD ----------
  function startNew() {
    setEditingId(null)
    setForm(clone(emptySupplier))
    startNewContact()
  }
  function startEdit(s) {
    setEditingId(s.id)
    setForm(clone(s))
    startNewContact()
  }
  async function saveSupplier() {
    if (!form.info?.name?.trim()) return
    if (editingId) {
      await updateSupplier(editingId, form)
    } else {
      const created = await createSupplier(form)
      setEditingId(created.id)
    }
    await refresh()
  }
  async function removeSupplier(id) {
    if (!id) return
    if (confirm('Delete this supplier?')) {
      try {
        await deleteSupplier(id)
        if (editingId === id) startNew()
      } catch (e) {
        alert(e?.response?.data?.error || e?.message || 'Failed to delete supplier')
      } finally {
        refresh()
      }
    }
  }

  // ---------- Contacts CRUD ----------
  function startNewContact() {
    setEditingContactId(null)
    setContactForm(clone(emptyContact))
  }
  function startEditContact(c) {
    setEditingContactId(c.id)
    setContactForm({ role: c.role || '', name: c.name || '', phone: c.phone || '', email: c.email || '', notes: c.notes || '' })
  }
  async function saveContact() {
    if (!editingId) { alert('Save the supplier first.'); return }
    if (!contactForm.name?.trim()) return
    if (editingContactId) {
      await updateSupplierContact(editingId, editingContactId, contactForm)
    } else {
      await addSupplierContact(editingId, contactForm)
    }
    startNewContact()
    refresh()
  }
  async function removeContact(rowId) {
    if (!editingId || !rowId) return
    if (confirm('Delete this contact?')) {
      await deleteSupplierContact(editingId, rowId)
      refresh()
    }
  }

  // ---------- Filtering ----------
  const filtered = useMemo(() => {
    const q = textFilter.trim().toLowerCase()
    if (!q) return rows
    return rows.filter(s => {
      const hay = [
        s.info?.name, s.info?.contactName,
        s.contact?.phone, s.contact?.email, s.contact?.address,
        s.notes,
        ...(s.contacts || []).flatMap(c => [c.role, c.name, c.phone, c.email, c.notes])
      ].filter(Boolean).join(' ').toLowerCase()
      return hay.includes(q)
    })
  }, [rows, textFilter])

  // ---------- Render ----------
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Suppliers</h2>
        <div className="flex gap-2">
          <input
            placeholder="Search supplier/contact…"
            value={textFilter}
            onChange={e => setTextFilter(e.target.value)}
          />
          <button className="btn btn-secondary" onClick={startNew}>New</button>
          <button className="btn btn-primary" onClick={saveSupplier}>{editingId ? 'Save Changes' : 'Add Supplier'}</button>
        </div>
      </div>

      {error && <div className="card text-sm text-rose-700">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* List */}
        <div className="card lg:col-span-2 overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th className="py-2">Company</th>
                <th>Primary Contact</th>
                <th>Phone / Email</th>
                <th>Items</th>
                <th>Preferred</th>
                <th></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filtered.map(s => (
                <tr key={s.id} className={editingId === s.id ? 'bg-rose-50' : ''}>
                  <td className="py-2">{s.info?.name || '—'}</td>
                  <td>{primaryContactName(s)}</td>
                  <td className="text-sm">
                    <div>{s.contact?.phone || '—'}</div>
                    <div className="text-gray-500">{s.contact?.email || ''}</div>
                  </td>
                  <td>{itemsFor(s.id).length}</td>
                  <td>{s.preferred ? 'Yes' : 'No'}</td>
                  <td className="text-right space-x-2">
                    <button className="btn btn-info" onClick={() => startEdit(s)}>Edit</button>
                    <button className="btn btn-danger" onClick={() => removeSupplier(s.id)}>Delete</button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan="6" className="py-2 text-sm text-gray-500">{loading ? 'Loading…' : 'No suppliers found.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Details + Contacts */}
        <div className="space-y-3">
          <fieldset>
            <legend>Supplier Details</legend>
            <div className="grid grid-cols-2 gap-2">
              <div className="col-span-2">
                <label>Company</label>
                <input
                  value={form.info.name}
                  onChange={e => setForm({ ...form, info: { ...form.info, name: e.target.value } })}
                />
              </div>
              <div className="col-span-2">
                <label>Default Contact Person</label>
                <input
                  value={form.info.contactName}
                  onChange={e => setForm({ ...form, info: { ...form.info, contactName: e.target.value } })}
                />
              </div>
              <div>
                <label>Phone</label>
                <input
                  value={form.contact.phone}
                  onChange={e => setForm({ ...form, contact: { ...form.contact, phone: e.target.value } })}
                />
              </div>
              <div>
                <label>Email</label>
                <input
                  type="email"
                  value={form.contact.email}
                  onChange={e => setForm({ ...form, contact: { ...form.contact, email: e.target.value } })}
                />
              </div>
              <div className="col-span-2">
                <label>Address</label>
                <input
                  value={form.contact.address}
                  onChange={e => setForm({ ...form, contact: { ...form.contact, address: e.target.value } })}
                />
              </div>

              <div className="flex items-center gap-2 col-span-2">
                <input
                  id="preferred"
                  type="checkbox"
                  checked={!!form.preferred}
                  onChange={e => setForm({ ...form, preferred: e.target.checked })}
                />
                <label htmlFor="preferred">Preferred Supplier</label>
              </div>

              <div className="col-span-2">
                <label>Notes</label>
                <textarea
                  rows="3"
                  value={form.notes}
                  onChange={e => setForm({ ...form, notes: e.target.value })}
                />
              </div>
            </div>
          </fieldset>

          {/* Contacts manager */}
          <div className="card">
            <div className="font-semibold mb-2">Contacts</div>

            {!editingId && (
              <div className="text-sm text-gray-500">
                Create/save a supplier first to add multiple contacts.
              </div>
            )}

            {editingId && (
              <>
                <ul className="space-y-2 mb-3">
                  {(selected()?.contacts || []).map(c => (
                    <li key={c.id} className="flex items-start justify-between text-sm">
                      <div>
                        <div className="font-medium">
                          {c.name} <span className="text-gray-500">• {c.role || '—'}</span>
                        </div>
                        <div className="text-gray-500">{[c.phone, c.email].filter(Boolean).join(' • ')}</div>
                        {c.notes && <div className="text-gray-500">{c.notes}</div>}
                      </div>
                      <div className="shrink-0 space-x-2">
                        <button className="btn btn-info" onClick={() => startEditContact(c)}>Edit</button>
                        <button className="btn btn-danger" onClick={() => removeContact(c.id)}>Delete</button>
                      </div>
                    </li>
                  ))}
                  {(selected()?.contacts || []).length === 0 && (
                    <div className="text-sm text-gray-500">No contacts yet.</div>
                  )}
                </ul>

                <fieldset>
                  <legend>{editingContactId ? 'Edit Contact' : 'Add Contact'}</legend>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label>Role</label>
                      <select
                        value={contactForm.role}
                        onChange={e => setContactForm({ ...contactForm, role: e.target.value })}
                      >
                        <option>Manager</option>
                        <option>Delivery</option>
                        <option>Sales</option>
                        <option>Accounts</option>
                        <option>Support</option>
                        <option>Other</option>
                      </select>
                    </div>
                    <div>
                      <label>Name</label>
                      <input
                        value={contactForm.name}
                        onChange={e => setContactForm({ ...contactForm, name: e.target.value })}
                      />
                    </div>
                    <div>
                      <label>Phone</label>
                      <input
                        value={contactForm.phone}
                        onChange={e => setContactForm({ ...contactForm, phone: e.target.value })}
                      />
                    </div>
                    <div>
                      <label>Email</label>
                      <input
                        type="email"
                        value={contactForm.email}
                        onChange={e => setContactForm({ ...contactForm, email: e.target.value })}
                      />
                    </div>
                    <div className="col-span-2">
                      <label>Notes</label>
                      <textarea
                        rows="2"
                        value={contactForm.notes}
                        onChange={e => setContactForm({ ...contactForm, notes: e.target.value })}
                      />
                    </div>
                    <div className="col-span-2 flex gap-2">
                      <button className="btn btn-primary" onClick={saveContact}>
                        {editingContactId ? 'Save Contact' : 'Add Contact'}
                      </button>
                      <button className="btn btn-outline" onClick={startNewContact}>Clear</button>
                    </div>
                  </div>
                </fieldset>
              </>
            )}
          </div>

          {/* Linked items */}
          <div className="card">
            <div className="font-semibold mb-2">Supplies from this supplier</div>
            {editingId ? (
              <ul className="space-y-1 text-sm">
                {itemsFor(editingId).map(it => (
                  <li key={it.id} className="flex justify-between">
                    <span>{it.name}</span>
                    <span className="text-gray-500">{it.quantity} / {it.reorderLevel}</span>
                  </li>
                ))}
                {itemsFor(editingId).length === 0 && (
                  <div className="text-gray-500">No items linked yet.</div>
                )}
              </ul>
            ) : (
              <div className="text-sm text-gray-500">Select a supplier to view linked items.</div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
