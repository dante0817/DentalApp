// src/services/api.js
import axios from 'axios'

// Allow override via Vite env; fall back to local dev server
const baseURL = import.meta.env?.VITE_API_URL || 'http://localhost:4000/api'
const api = axios.create({ baseURL })

/* -----------------------------------------------------------
   Patient shape defaults (for the new intake fields)
   We deep-merge these into any outgoing patient payload so
   missing nested objects/arrays are present server-side.
----------------------------------------------------------- */
const PATIENT_DEFAULTS = {
  info: {
    lastName: '', firstName: '',
    dateOfBirth: '', gender: 'M',
    maritalStatus: '', occupation: '',
    religion: '', nationality: '', referringPerson: '',
    parentGuardian: { name: '', relationship: '', contact: '' }
  },
  contact: {
    phoneNumber: '', mobilePhone: '', email: '',
    streetAddress: '', city: '', province: '', zipCode: ''
  },
  insurance: { insuranceProvider: '', policyNumber: '', groupNumber: '', notes: '' },
  medical: {
    general: {
      goodHealth: null,
      changedHealthPastYear: null,
      lastPhysicalExam: '',
      hospitalizations5y: '',
      physician: { name: '', address: '', phone: '', reasonForCare: '' }
    },
    conditions: {
      cardiovascularDisease:false, congestiveHeartFailure:false, angina:false, heartAttack:false, heartMurmur:false,
      highBP:false, lowBP:false, arteriosclerosis:false, mitralValveProlapse:false, rheumaticHeartDisease:false,
      stroke:false, epilepsy:false, fainting:false, seizures:false, neurologicalDisorders:false,
      thyroidProblems:false, diabetesType1:false, diabetesType2:false, excessiveUrination:false,
      asthma:false, emphysema:false, bronchitis:false, persistentCough:false, tbExposure:false,
      ulcers:false, hepatitis:false, jaundice:false, gastroDisease:false, reflux:false, malnutrition:false,
      aidsHiv:false, std:false, recurrentInfections:false, coldSores:false,
      lupus:false, rheumatoidArthritis:false, osteoporosis:false,
      anemia:false, hemophilia:false, abnormalBleeding:false,
      cancer:false, chemoOrRadiation:false,
      sleepDisorders:false, nightSweats:false, headachesMigraines:false,
      kidneyProblems:false, dialysis:false, glaucoma:false, arthritis:false, snoring:false,
      otherNotes:''
    },
    allergies: {
      localAnesthetics:false, barbiturates:false, codeineNarcotics:false, latex:false, hayFever:false, food:false,
      penicillinAntibiotics:false, sulfaDrugs:false, metals:false, iodine:false, animals:false,
      other: { has:false, reaction:'' }
    },
    lifestyle: {
      tobaccoUse:'None',
      alcohol:{ type:'', frequency:'', drinksPer:'' },
      controlledSubstances:'', birthControlOrHormones:'',
      nursing:null, pregnant:null, pregnancyTrimester:''
    },
    medications: [],
    tbScreening: { activeTB:false, cough3w:false, coughWithBlood:false, exposure:false },
    dental: { reasonForConsult:'', previousDentist:'', lastDentalVisit:'' }
  },
  medicalHistory: []
}

// minimal deep merge that preserves arrays from the patch (right-hand)
const deepMerge = (base, patch) => {
  if (patch === undefined || patch === null) return base
  if (Array.isArray(base) || Array.isArray(patch)) return patch
  if (typeof base === 'object' && typeof patch === 'object') {
    const out = { ...base }
    for (const k of Object.keys(patch)) {
      out[k] = deepMerge(base?.[k], patch[k])
    }
    return out
  }
  return patch
}
const normalizePatient = (p) => deepMerge(PATIENT_DEFAULTS, p ?? {})

/* -------------------- Settings & Summary -------------------- */
export const getSummary   = async () => (await api.get('/summary')).data
export const getSettings  = async () => (await api.get('/settings')).data
export const saveSettings = async (data) => (await api.post('/settings', data)).data

/* -------------------- Patients (+ medical history) -------------------- */
export const getPatients   = async () => (await api.get('/patients')).data
export const getPatient    = async (id) => (await api.get(`/patients/${id}`)).data

// Normalize payloads so new nested fields always exist server-side
export const createPatient = async (p) => (await api.post('/patients', normalizePatient(p))).data
export const updatePatient = async (id, p) => (await api.put(`/patients/${id}`, normalizePatient(p))).data

// NEW: partial update (safe PATCH). Falls back to GET+PUT if PATCH is unsupported.
export const patchPatient  = async (id, partial) => {
  try {
    return (await api.patch(`/patients/${id}`, partial)).data
  } catch (err) {
    const status = err?.response?.status
    if (status === 404 || status === 405) {
      // Fallback for servers without PATCH: merge with current and PUT
      const current = (await api.get(`/patients/${id}`)).data
      const merged  = deepMerge(current, partial)
      return (await api.put(`/patients/${id}`, normalizePatient(merged))).data
    }
    throw err
  }
}

export const deletePatient = async (id) => (await api.delete(`/patients/${id}`)).data

export const addMedicalHistory    = async (id, entry) => (await api.post(`/patients/${id}/medical-history`, entry)).data
export const updateMedicalHistory = async (id, entryId, entry) => (await api.put(`/patients/${id}/medical-history/${entryId}`, entry)).data
export const deleteMedicalHistory = async (id, entryId) => (await api.delete(`/patients/${id}/medical-history/${entryId}`)).data

/* -------------------- Services -------------------- */
export const getServices   = async () => (await api.get('/services')).data
export const createService = async (s) => (await api.post('/services', s)).data
export const updateService = async (id, s) => (await api.put(`/services/${id}`, s)).data
export const deleteService = async (id) => (await api.delete(`/services/${id}`)).data

/* -------------------- Stocks -------------------- */
export const getStocks    = async () => (await api.get('/stocks')).data
export const createStock  = async (s) => (await api.post('/stocks', s)).data
export const updateStock  = async (id, s) => (await api.put(`/stocks/${id}`, s)).data
export const adjustStock  = async (id, delta) => (await api.post(`/stocks/${id}/adjust`, { delta })).data
export const deleteStock  = async (id) => (await api.delete(`/stocks/${id}`)).data

/* -------------------- Staff (+ wages/history/procedures) -------------------- */
export const getStaff    = async () => (await api.get('/staff')).data
export const createStaff = async (s) => (await api.post('/staff', s)).data
export const updateStaff = async (id, s) => (await api.put(`/staff/${id}`, s)).data
export const deleteStaff = async (id) => (await api.delete(`/staff/${id}`)).data

export const addWage        = async (id, row) => (await api.post(`/staff/${id}/wages`, row)).data
export const updateWage     = async (id, rowId, row) => (await api.put(`/staff/${id}/wages/${rowId}`, row)).data
export const deleteWage     = async (id, rowId) => (await api.delete(`/staff/${id}/wages/${rowId}`)).data

export const addHistory     = async (id, row) => (await api.post(`/staff/${id}/history`, row)).data
export const updateHistory  = async (id, rowId, row) => (await api.put(`/staff/${id}/history/${rowId}`, row)).data
export const deleteHistory  = async (id, rowId) => (await api.delete(`/staff/${id}/history/${rowId}`)).data

export const addProcedure   = async (id, row) => (await api.post(`/staff/${id}/procedures`, row)).data
export const updateProcedure= async (id, rowId, row) => (await api.put(`/staff/${id}/procedures/${rowId}`, row)).data
export const deleteProcedure= async (id, rowId) => (await api.delete(`/staff/${id}/procedures/${rowId}`)).data

/* -------------------- Appointments -------------------- */
export const getAppointments   = async () => (await api.get('/appointments')).data
export const createAppointment = async (a) => (await api.post('/appointments', a)).data
export const updateAppointment = async (id, a) => (await api.put(`/appointments/${id}`, a)).data
export const deleteAppointment = async (id) => (await api.delete(`/appointments/${id}`)).data

/* -------------------- Invoices -------------------- */
export const getInvoices   = async () => (await api.get('/invoices')).data
export const createInvoice = async (i) => (await api.post('/invoices', i)).data
export const updateInvoice = async (id, i) => (await api.put(`/invoices/${id}`, i)).data
export const deleteInvoice = async (id) => (await api.delete(`/invoices/${id}`)).data

/* -------------------- Finance: payments / bills / expenses -------------------- */
// A/R cash-in
export const getPayments        = async () => (await api.get('/payments')).data
export const createPayment      = async (p) => (await api.post('/payments', p)).data
export const updatePayment      = async (id, p) => (await api.put(`/payments/${id}`, p)).data
export const deletePayment      = async (id) => (await api.delete(`/payments/${id}`)).data

// A/P bills
export const getBills           = async () => (await api.get('/bills')).data
export const createBill         = async (b) => (await api.post('/bills', b)).data
export const updateBill         = async (id, b) => (await api.put(`/bills/${id}`, b)).data
export const deleteBill         = async (id) => (await api.delete(`/bills/${id}`)).data

// A/P bill payments
export const getBillPayments    = async () => (await api.get('/billPayments')).data
export const createBillPayment  = async (bp) => (await api.post('/billPayments', bp)).data
export const updateBillPayment  = async (id, bp) => (await api.put(`/billPayments/${id}`, bp)).data
export const deleteBillPayment  = async (id) => (await api.delete(`/billPayments/${id}`)).data

// OPEX expenses
export const getExpenses        = async () => (await api.get('/expenses')).data
export const createExpense      = async (e) => (await api.post('/expenses', e)).data
export const updateExpense      = async (id, e) => (await api.put(`/expenses/${id}`, e)).data
export const deleteExpense      = async (id) => (await api.delete(`/expenses/${id}`)).data

/* -------------------- Reports -------------------- */
export const getFinancialReport = async (start, end) =>
  (await api.get('/reports/financial', { params: { start, end } })).data

/* -------------------- Suppliers (+ nested contacts) -------------------- */
export const getSuppliers   = async () => (await api.get('/suppliers')).data
export const createSupplier = async (s)  => (await api.post('/suppliers', s)).data
export const updateSupplier = async (id, s) => (await api.put(`/suppliers/${id}`, s)).data
export const deleteSupplier = async (id) => (await api.delete(`/suppliers/${id}`)).data

// supplier contacts
export const addSupplierContact    = async (id, row)        => (await api.post(`/suppliers/${id}/contacts`, row)).data
export const updateSupplierContact = async (id, rowId, row) => (await api.put(`/suppliers/${id}/contacts/${rowId}`, row)).data
export const deleteSupplierContact = async (id, rowId)      => (await api.delete(`/suppliers/${id}/contacts/${rowId}`)).data
