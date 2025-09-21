// src/components/tabs/Patients.jsx
import React, { useEffect, useMemo, useState } from 'react'
import {
  getPatients, createPatient, updatePatient, deletePatient,
  addMedicalHistory, deleteMedicalHistory
} from '../../services/api'

// NEW: medical summary + full editor
import MedicalSummary from '../patients/MedicalSummary'
import MedicalIntakeForm from '../patients/MedicalIntakeForm'

// ---- Medical defaults (backward-compatible & matches db.json shape) ----
const medicalDefaults = {
  general: {
    goodHealth: true,
    changedHealthPastYear: false,
    lastPhysicalExam: '',
    hospitalizations5y: '',
    physician: { name:'', address:'', phone:'', reasonForCare:'' }
  },

  // Conditions (all booleans unless noted)
  conditions: {
    // Cardiovascular/vascular
    cardiovascularDisease:false, congestiveHeartFailure:false, angina:false, heartAttack:false, heartMurmur:false,
    highBP:false, lowBP:false, arteriosclerosis:false, mitralValveProlapse:false, rheumaticHeartDisease:false, stroke:false,

    // Neurologic
    epilepsy:false, fainting:false, seizures:false, neurologicalDisorders:false, headachesMigraines:false,

    // Endocrine/metabolic
    thyroidProblems:false, diabetesType1:false, diabetesType2:false, excessiveUrination:false, malnutrition:false,

    // Respiratory/TB / Sleep
    asthma:false, emphysema:false, bronchitis:false, persistentCough:false, tbExposure:false, sleepDisorders:false, snoring:false,

    // GI/Liver
    ulcers:false, hepatitis:false, jaundice:false, gastroDisease:false, reflux:false, nightSweats:false,

    // Renal
    kidneyProblems:false, dialysis:false,

    // Hematology
    anemia:false, hemophilia:false, abnormalBleeding:false,

    // Oncology
    cancer:false, chemoOrRadiation:false,

    // Autoimmune/MSK
    lupus:false, rheumatoidArthritis:false, osteoporosis:false, arthritis:false,

    // Infectious / immune
    aidsHiv:false, std:false, recurrentInfections:false, coldSores:false,

    // Eye
    glaucoma:false,

    // notes
    otherNotes:''
  },

  // Allergies (keeps prior keys; adds structured "other")
  allergies: {
    localAnesthetics:false, barbiturates:false, codeineNarcotics:false, latex:false, hayFever:false, food:false,
    penicillinAntibiotics:false, sulfaDrugs:false, metals:false, iodine:false, animals:false,
    other: { has:false, reaction:'' }
  },

  // Lifestyle
  lifestyle: {
    tobaccoUse:false,
    alcohol: { type:'', frequency:'', drinksPer:'' },
    controlledSubstances:false,
    pregnant:false, nursing:false, pregnancyTrimester:''
  },

  // Medications
  medications: [], // [{id, name, dosage, purpose, timing}]

  // TB screening
  tbScreening: { activeTB:false, cough3w:false, coughWithBlood:false, exposure:false },

  // Dental
  dental: { reasonForConsult:'', previousDentist:'', lastDentalVisit:'' },

  // Legacy blocks (kept for backward compatibility—safe to ignore in UI)
  meds: { currentMedications:'', herbalSupplements:'', vitamins:'', anticoagulants:false, bisphosphonates:false, steroids:false },
  habits: { smoke:false, vape:false, alcohol:false, recreationalDrugs:false, frequency:{ smoke:'', alcohol:'', drugs:'' } },
  dentalRisks: {
    teethSensitivity:false, clenching:false, grinding:false, mouthBreathing:false, snoring:false,
    dryMouth:false, gumBleeding:false, gumSwelling:false, looseTeeth:false, badBreath:false
  },
  femaleHealth: { pregnant:false, weeksPregnant:'', dueDate:'', nursing:false, birthControl:false, menopause:false, hormoneTherapy:false },
  other: { previousSeriousIllnesses:'', surgeries:'', specialDiet:'', physicianCareReason:'', reactionToDentalTreatment:'', otherConditions:'' }
}

// ---- Empty patient form ----
const emptyForm = {
  id: '',
  createdAt: 0,
  
  info: {
    lastName:'', firstName:'', dateOfBirth:'', gender:'M',
    maritalStatus:'Single', occupation:'', religion:'', nationality:'',
    referringPerson:'', parentGuardian:''
  },
  contact: {
    phoneNumber:'', mobilePhone:'', email:'',
    streetAddress:'', city:'', province:'', zipCode:''
  },
  insurance: { insuranceProvider:'', policyNumber:'', groupNumber:'', notes:'' },
  medical: medicalDefaults,
  medicalHistory: [], // [{ id, date, notes }]
  attachments: []     // [{ id, name, type, size, uploadedAt, url, path }]
}

export default function Patients() {
  // Data
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Editing / selection
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptyForm)

  // Enable Save when first & last name are filled (needed change)
  const isValid = useMemo(
    () => Boolean((form.info?.lastName || '').trim() && (form.info?.firstName || '').trim()),
    [form.info?.lastName, form.info?.firstName]
  )

  // UI: which pane/tab is active
  const [activePane, setActivePane] = useState('info') // 'info' | 'medical' | 'history' | 'files'
  const [showMedicalEditor, setShowMedicalEditor] = useState(false)

  // Filters
  const [textFilter, setTextFilter] = useState('')

  // ---- Load data ----
  async function refresh() {
    try {
      setLoading(true); setError('');
      const list = await getPatients();
      // Sort by last name, then first
      list.sort((a,b)=>{
        const an = (a.info?.lastName || '') + (a.info?.firstName || '');
        const bn = (b.info?.lastName || '') + (b.info?.firstName || '');
        return an.localeCompare(bn);
      });
      setRows(list);
      // If currently editing, re-pull that record so fresh medical shows
      if (editingId) {
        const updated = list.find(p => String(p.id) === String(editingId));
        if (updated) setForm(safePatient(updated));
      }
    } catch (e) {
      console.error(e); setError('Failed to load patients.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(()=>{ refresh() }, [])

  // Ensure a complete patient object shape (for safety with older records)
  function safePatient(p) {
    return {
      ...emptyForm,
      ...p,
      info: { ...emptyForm.info, ...(p.info||{}) },
      contact: { ...emptyForm.contact, ...(p.contact||{}) },
      insurance: { ...emptyForm.insurance, ...(p.insurance||{}) },
      medical: deepMerge(medicalDefaults, p.medical || {}),
      medicalHistory: Array.isArray(p.medicalHistory) ? p.medicalHistory : [],
      attachments: Array.isArray(p.attachments) ? p.attachments : []
    }
  }
  function deepMerge(base, patch) {
    if (Array.isArray(base)) return Array.isArray(patch) ? patch.slice() : base.slice()
    if (typeof base==='object' && base) {
      const out = {...base}
      for (const k of Object.keys(patch||{})) {
        out[k] = k in base ? deepMerge(base[k], patch[k]) : patch[k]
      }
      return out
    }
    return patch===undefined ? base : patch
  }

  // Derived: filter list
  const filtered = useMemo(()=>{
    const q = textFilter.trim().toLowerCase()
    if (!q) return rows
    return rows.filter(p=>{
      const n = `${p.info?.lastName||''} ${p.info?.firstName||''}`.toLowerCase()
      const phone = p.contact?.mobilePhone || p.contact?.phoneNumber || ''
      // needed change: cast id safely for .toLowerCase()
      return n.includes(q) || phone.includes(q) || String(p.id ?? '').toLowerCase().includes(q)
    })
  }, [rows, textFilter])

  // ---- CRUD ----
  async function onSelect(p) {
    setEditingId(p.id)
    setForm(safePatient(p))
    setActivePane('info')
  }

  function onNew() {
    setEditingId(null)
    setForm({
      ...emptyForm,
      id: '',
      createdAt: Date.now()
    })
    setActivePane('info')
  }

  async function onSave() {
    try {
      setLoading(true); setError('')
      const payload = safePatient(form)
      if (!editingId) {
        // needed change: omit blank id on create
        const { id, ...createBody } = payload
        const created = await createPatient(createBody)
        setEditingId(created.id)
        setForm(safePatient(created))
      } else {
        const updated = await updatePatient(payload.id, payload)
        setForm(safePatient(updated))
      }
      await refresh()
    } catch (e) {
      console.error(e); setError('Save failed. Please check inputs and try again.')
    } finally {
      setLoading(false)
    }
  }

  async function onDelete() {
    if (!editingId) return
    if (!confirm('Delete this patient? This cannot be undone.')) return
    try {
      setLoading(true); setError('')
      await deletePatient(editingId)
      setEditingId(null)
      setForm(emptyForm)
      await refresh()
    } catch (e) {
      console.error(e); setError('Delete failed.')
    } finally {
      setLoading(false)
    }
  }

  // ---- Medical history helpers ----
  async function addHistory(note) {
    if (!form.id) return
    try {
      const item = { date: new Date().toISOString().slice(0,10), notes: note }
      await addMedicalHistory(form.id, item)
      await refresh()
    } catch (e) {
      console.error(e); setError('Failed to add history entry.')
    }
  }
  async function removeHistory(id) {
    if (!form.id) return
    try {
      await deleteMedicalHistory(form.id, id)
      await refresh()
    } catch (e) {
      console.error(e); setError('Failed to delete history entry.')
    }
  }

  // ===================== Attachments (X-rays, photos, PDFs) =====================
  // CHANGED: Upload via multipart -> server saves file and returns [{id, name, type, size, uploadedAt, url, path}]
  async function uploadFiles(e) {
    if (!form.id) { alert('Save the patient first.'); e.target.value=''; return }
    const files = Array.from(e.target.files || [])
    if (!files.length) return
    try {
      setLoading(true); setError('')

      const fd = new FormData()
      files.forEach(f => fd.append('files', f))

      const res = await fetch(`/api/patients/${encodeURIComponent(form.id)}/attachments`, {
        method: 'POST',
        body: fd
      })
      if (!res.ok) throw new Error('Upload failed')
      const newItems = await res.json()

      // Merge into local state (server already persisted)
      setForm(prev => ({ ...prev, attachments: [ ...(prev.attachments||[]), ...newItems ] }))
      await refresh()
    } catch (e2) {
      console.error(e2); setError('Upload failed.')
    } finally {
      setLoading(false)
      e.target.value = '' // allow re-upload with same filename
    }
  }

  // CHANGED: Delete via API (also removes file on disk server-side)
  async function removeAttachment(attId) {
    if (!form.id) return
    try {
      setLoading(true); setError('')
      const res = await fetch(`/api/patients/${encodeURIComponent(form.id)}/attachments/${encodeURIComponent(attId)}`, { method: 'DELETE' })
      if (!res.ok) throw new Error('Delete failed')
      setForm(prev => ({ ...prev, attachments: (prev.attachments||[]).filter(a => a.id !== attId) }))
      await refresh()
    } catch (e) {
      console.error(e); setError('Failed to delete file.')
    } finally {
      setLoading(false)
    }
  }
  // ============================================================================

  return (
    <section className="space-y-4">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <input
            className="input w-72"
            placeholder="Search patients…"
            value={textFilter}
            onChange={(e)=>setTextFilter(e.target.value)}
          />
          <button className="btn" onClick={()=>setTextFilter('')}>Clear</button>
        </div>
        <div className="actions-big">
          <button className="btn bg-brand text-white" onClick={onNew}>New patient</button>
          {/* needed change: gate by validity/loading, not form.id */}
          <button className="btn border" disabled={loading || !isValid} onClick={onSave}>Save</button>
          <button className="btn border" disabled={!form.id} onClick={onDelete}>Delete</button>
        </div>
      </header>

      {error && <div className="text-red-600 text-sm">{error}</div>}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* LEFT: list (row/table view) */}
        <div className="card md:col-span-1 overflow-x-auto">
          <div className="font-semibold mb-2">Patients</div>

          <table className="table">
            <thead className="text-left text-gray-500">
              <tr>
                <th className="py-2">Name</th>
                <th>Contact</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {loading && (
                <tr>
                  <td colSpan={2} className="py-3 text-sm text-gray-500">Loading…</td>
                </tr>
              )}

              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={2} className="py-3 text-sm text-gray-500">No patients found.</td>
                </tr>
              )}

              {!loading && filtered.map(p => {
                const isActive = p.id === editingId
                const name = `${p.info?.lastName || ''}, ${p.info?.firstName || ''}`.trim().replace(/^, /, '')
                const contact = p.contact?.mobilePhone || p.contact?.phoneNumber || p.info?.dateOfBirth || '—'
                return (
                  <tr
                    key={p.id}
                    onClick={() => onSelect(p)}
                    className={`${isActive ? 'bg-brand/10' : 'hover:bg-gray-50'} cursor-pointer`}
                    aria-selected={isActive}
                  >
                    <td className="py-2">
                      <div className="font-medium">{name || '(no name)'}</div>
                    </td>
                    <td className="text-sm text-gray-500">{contact}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {/* RIGHT: form */}
        <div className="md:col-span-2 space-y-3">
          {/* Tabs */}
          <div className="flex gap-2">
            {['info','medical','history','files'].map(k=>(
              <button
                key={k}
                className={`px-3 py-2 rounded-xl border ${activePane===k?'bg-brand text-white border-brand':'bg-white'}`}
                onClick={()=>setActivePane(k)}
              >
                {k==='info'?'Patient Info':k==='medical'?'Medical':k==='history'?'History':'Files'}
              </button>
            ))}
          </div>

          {/* Pane: Info */}
          {activePane==='info' && (
            <fieldset className="card space-y-4">
              <legend className="font-semibold">Patient Information</legend>
              <div className="grid md:grid-cols-2 gap-4">
                <label className="text-sm">
                  <span className="text-gray-600">Last name</span>
                  <input className="input w/full mt-1" value={form.info.lastName} onChange={e=>setForm({...form, info:{...form.info, lastName:e.target.value}})} />
                </label>
                <label className="text-sm">
                  <span className="text-gray-600">First name</span>
                  <input className="input w/full mt-1" value={form.info.firstName} onChange={e=>setForm({...form, info:{...form.info, firstName:e.target.value}})} />
                </label>
                <label className="text-sm">
                  <span className="text-gray-600">Birthdate</span>
                  <input type="date" className="input w/full mt-1" value={form.info.dateOfBirth} onChange={e=>setForm({...form, info:{...form.info, dateOfBirth:e.target.value}})} />
                </label>
                <label className="text-sm">
                  <span className="text-gray-600">Sex</span>
                  <select className="input w/full mt-1" value={form.info.gender} onChange={e=>setForm({...form, info:{...form.info, gender:e.target.value}})}>
                    <option value="M">Male</option>
                    <option value="F">Female</option>
                  </select>
                </label>
                <label className="text-sm">
                  <span className="text-gray-600">Marital status</span>
                  <input className="input w/full mt-1" value={form.info.maritalStatus} onChange={e=>setForm({...form, info:{...form.info, maritalStatus:e.target.value}})} />
                </label>
                <label className="text-sm">
                  <span className="text-gray-600">Occupation</span>
                  <input className="input w/full mt-1" value={form.info.occupation} onChange={e=>setForm({...form, info:{...form.info, occupation:e.target.value}})} />
                </label>
                <label className="text-sm">
                  <span className="text-gray-600">Religion</span>
                  <input className="input w/full mt-1" value={form.info.religion} onChange={e=>setForm({...form, info:{...form.info, religion:e.target.value}})} />
                </label>
                <label className="text-sm">
                  <span className="text-gray-600">Nationality</span>
                  <input className="input w/full mt-1" value={form.info.nationality} onChange={e=>setForm({...form, info:{...form.info, nationality:e.target.value}})} />
                </label>
                <label className="text-sm md:col-span-2">
                  <span className="text-gray-600">Referring person</span>
                  <input className="input w/full mt-1" value={form.info.referringPerson} onChange={e=>setForm({...form, info:{...form.info, referringPerson:e.target.value}})} />
                </label>
                <label className="text-sm md:col-span-2">
                  <span className="text-gray-600">Parent/Guardian (for minors)</span>
                  <input className="input w/full mt-1" value={form.info.parentGuardian} onChange={e=>setForm({...form, info:{...form.info, parentGuardian:e.target.value}})} />
                </label>
              </div>

              <div className="grid md:grid-cols-2 gap-4 pt-2">
                <label className="text-sm">
                  <span className="text-gray-600">Mobile</span>
                  <input className="input w/full mt-1" value={form.contact.mobilePhone} onChange={e=>setForm({...form, contact:{...form.contact, mobilePhone:e.target.value}})} />
                </label>
                <label className="text-sm">
                  <span className="text-gray-600">Phone</span>
                  <input className="input w/full mt-1" value={form.contact.phoneNumber} onChange={e=>setForm({...form, contact:{...form.contact, phoneNumber:e.target.value}})} />
                </label>
                <label className="text-sm md:col-span-2">
                  <span className="text-gray-600">Email</span>
                  <input className="input w/full mt-1" value={form.contact.email} onChange={e=>setForm({...form, contact:{...form.contact, email:e.target.value}})} />
                </label>
                <label className="text-sm md:col-span-2">
                  <span className="text-gray-600">Street Address</span>
                  <input className="input w/full mt-1" value={form.contact.streetAddress} onChange={e=>setForm({...form, contact:{...form.contact, streetAddress:e.target.value}})} />
                </label>
                <label className="text-sm">
                  <span className="text-gray-600">City</span>
                  <input className="input w/full mt-1" value={form.contact.city} onChange={e=>setForm({...form, contact:{...form.contact, city:e.target.value}})} />
                </label>
                <label className="text-sm">
                  <span className="text-gray-600">Province</span>
                  <input className="input w/full mt-1" value={form.contact.province} onChange={e=>setForm({...form, contact:{...form.contact, province:e.target.value}})} />
                </label>
                <label className="text-sm">
                  <span className="text-gray-600">ZIP</span>
                  <input className="input w/full mt-1" value={form.contact.zipCode} onChange={e=>setForm({...form, contact:{...form.contact, zipCode:e.target.value}})} />
                </label>
              </div>

              <div className="grid md:grid-cols-2 gap-4 pt-2">
                <label className="text-sm">
                  <span className="text-gray-600">Insurance Provider</span>
                  <input className="input w/full mt-1" value={form.insurance.insuranceProvider} onChange={e=>setForm({...form, insurance:{...form.insurance, insuranceProvider:e.target.value}})} />
                </label>
                <label className="text-sm">
                  <span className="text-gray-600">Policy #</span>
                  <input className="input w/full mt-1" value={form.insurance.policyNumber} onChange={e=>setForm({...form, insurance:{...form.insurance, policyNumber:e.target.value}})} />
                </label>
                <label className="text-sm">
                  <span className="text-gray-600">Group #</span>
                  <input className="input w/full mt-1" value={form.insurance.groupNumber} onChange={e=>setForm({...form, insurance:{...form.insurance, groupNumber:e.target.value}})} />
                </label>
                <label className="text-sm md:col-span-2">
                  <span className="text-gray-600">Insurance Notes</span>
                  <textarea rows={2} className="input w/full mt-1" value={form.insurance.notes} onChange={e=>setForm({...form, insurance:{...form.insurance, notes:e.target.value}})} />
                </label>
              </div>
            </fieldset>
          )}

          {/* Pane: Medical */}
          {activePane==='medical' && (
            <div className="space-y-4">
              <div className="card">
                <MedicalSummary
                  patient={form}
                  onEdit={()=>setShowMedicalEditor(true)}
                />
              </div>

              {/* Drawer/Modal full editor */}
              {showMedicalEditor && (
                <MedicalIntakeForm
                  patient={form}
                  onClose={()=>setShowMedicalEditor(false)}
                  onSaved={async ()=>{
                    await refresh()
                    setShowMedicalEditor(false)
                  }}
                />
              )}
            </div>
          )}

          {/* Pane: History */}
          {activePane==='history' && (
            <fieldset className="card">
              <legend className="font-semibold">Medical History</legend>
              <div className="space-y-3">
                <AddHistory onAdd={addHistory} />
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-gray-500">
                      <th className="py-2">Date</th>
                      <th className="py-2">Notes</th>
                      <th className="py-2 w-12"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {(form.medicalHistory||[]).map((h)=>(
                      <tr key={h.id || `${h.date}-${h.notes.slice(0,8)}`}>
                        <td className="py-2 align-top">{h.date}</td>
                        <td className="py-2">{h.notes}</td>
                        <td className="py-2 text-right">
                          <button className="btn border" onClick={()=>removeHistory(h.id)}>Delete</button>
                        </td>
                      </tr>
                    ))}
                    {(!form.medicalHistory || form.medicalHistory.length===0) && (
                      <tr><td colSpan={3} className="py-3 text-sm text-gray-500">No history yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </fieldset>
          )}

          {/* Pane: Files */}
          {activePane==='files' && (
            <fieldset className="card">
              <legend className="font-semibold">Files (X-rays, photos, PDFs)</legend>

              {!form.id ? (
                <div className="text-sm text-gray-500">
                  Save the patient first to add files.
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      multiple
                      onChange={uploadFiles}
                    />
                    <span className="text-xs text-gray-500">Files are stored on the server and linked here.</span>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                    {(form.attachments||[]).map(a => {
                      const isImg = (a.type||'').startsWith('image/')
                      return (
                        <div key={a.id} className="border rounded-lg p-2">
                          <div className="aspect-video bg-gray-50 rounded mb-2 overflow-hidden flex items-center justify-center">
                            {isImg ? (
                              <img src={a.url} alt={a.name} className="object-contain w-full h-full" />
                            ) : (
                              <div className="text-xs text-gray-500">Preview not available</div>
                            )}
                          </div>
                          <div className="text-sm font-medium truncate" title={a.name}>{a.name}</div>
                          <div className="text-xs text-gray-500">{(a.size/1024).toFixed(1)} KB • {a.type||'file'}</div>

<div className="mt-2 flex gap-2">
  {/* Open in a new tab using the server path */}
  <a className="btn border" href={a.url} target="_blank" rel="noopener noreferrer">Open</a>

  {/* Copy the path/URL so you can paste it anywhere (charts, notes, etc.) */}
  <button
    className="btn border"
    onClick={async ()=>{
      try { await navigator.clipboard.writeText(a.url); } catch {}
    }}
    title={a.url}
  >
    Copy path
  </button>

  <button className="btn border" onClick={()=>removeAttachment(a.id)}>Delete</button>
</div>

{/* (Optional) show the stored path under the card */}
<div className="mt-1 text-xs text-gray-500 break-all">Path: {a.path || a.url}</div>

                        </div>
                      )
                    })}
                    {(form.attachments||[]).length === 0 && (
                      <div className="text-sm text-gray-500">No files yet.</div>
                    )}
                  </div>
                </div>
              )}
            </fieldset>
          )}
        </div>
      </div>
    </section>
  )
}

// Small inline component to add history entries
function AddHistory({ onAdd }) {
  const [val, setVal] = useState('')
  return (
    <div className="flex gap-2">
      <input className="input flex-1" placeholder="Add a note…" value={val} onChange={e=>setVal(e.target.value)} />
      <button className="btn border" onClick={()=>{ if (val.trim()) { onAdd(val.trim()); setVal('') } }}>Add</button>
    </div>
  )
}
