import express from "express";
import cors from "cors";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { v4 as uuidv4 } from "uuid";
import multer from "multer"; // ← NEW

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_PATH = path.join(__dirname, "db.json");

// Ensure DB file exists
if (!fs.existsSync(DB_PATH)) {
  fs.writeFileSync(DB_PATH, JSON.stringify({}, null, 2));
}

const app = express();
app.use(cors({ origin: "http://localhost:5173" }));

app.use(express.json());
app.use(express.urlencoded({ extended: true })); // ← added

// ========= NEW: uploads root + static serving =========
const UPLOAD_ROOT = path.join(__dirname, "uploads");
fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
app.use("/uploads", express.static(UPLOAD_ROOT, { maxAge: "7d", index: false }));
// ======================================================

// ---------- Utils & helpers ----------
function readDB() {
  try {
    const db = JSON.parse(fs.readFileSync(DB_PATH, "utf-8"));
    return db || {};
  } catch {
    return {};
  }
}
function writeDB(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}
function ensureArray(db, key){ if(!db[key]) db[key] = []; }
function upsert(db, key, obj, idField="id"){
  ensureArray(db, key);
  const i = db[key].findIndex(x => x[idField] === obj[idField]);
  if (i === -1) db[key].push(obj); else db[key][i] = obj;
}
function remove(db, key, id, idField="id"){
  ensureArray(db, key);
  db[key] = db[key].filter(x => x[idField] !== id);
}
function todayYMD(tz='Asia/Manila') {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year:'numeric', month:'2-digit', day:'2-digit'
  }).format(new Date()); // "YYYY-MM-DD"
}

// ---- Deep path helpers (support "a.b.c" or ["a","b","c"]) ----
const asPath = (p) => Array.isArray(p) ? p : String(p).split('.').filter(Boolean);

function deepGet(obj, path) {
  const parts = asPath(path);
  let cur = obj;
  for (const k of parts) {
    if (cur == null) return undefined;
    cur = cur[k];
  }
  return cur;
}
function deepEnsure(obj, path, initValue) {
  const parts = asPath(path);
  let cur = obj;
  for (let i = 0; i < parts.length; i++) {
    const k = parts[i];
    if (cur[k] == null) cur[k] = (i === parts.length - 1 ? (initValue ?? {}) : {});
    cur = cur[k];
  }
  return cur;
}
function deepSet(obj, path, value) {
  const parts = asPath(path);
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const k = parts[i];
    if (cur[k] == null || typeof cur[k] !== 'object') cur[k] = {};
    cur = cur[k];
  }
  cur[parts[parts.length - 1]] = value;
}

// Shallow+deep merge tailored for plain objects/arrays
function deepMerge(base, patch) {
  if (Array.isArray(base) && Array.isArray(patch)) {
    return patch.slice(); // replace arrays by default (form sends full arrays)
  }
  if (typeof base === 'object' && base && typeof patch === 'object' && patch) {
    const out = { ...base };
    for (const k of Object.keys(patch)) {
      out[k] = deepMerge(base[k], patch[k]);
    }
    return out;
  }
  return patch !== undefined ? patch : base;
}

// ---------- Patient defaults (new intake schema) ----------
const PATIENT_DEFAULTS = {
  info: {
    lastName:'', firstName:'', dateOfBirth:'', gender:'M',
    maritalStatus:'Single', occupation:'',
    religion:'', nationality:'', referringPerson:'',
    parentGuardian: '' // ← changed from object to string to match UI
  },
  contact: {
    phoneNumber:'', mobilePhone:'', email:'',
    streetAddress:'', city:'', province:'', zipCode:''
  },
  insurance: { insuranceProvider:'', policyNumber:'', groupNumber:'', notes:'' },
  medical: {
    general: {
      goodHealth: null,
      changedHealthPastYear: null,
      lastPhysicalExam: '',
      hospitalizations5y: '',
      physician: { name:'', address:'', phone:'', reasonForCare:'' }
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
};

// Generic nested CRUD helpers (now support deep paths)
function nestedPush(dbKey, nestedPath){
  return (req,res)=>{
    const db = readDB(); const { id } = req.params;
    const ent = (db[dbKey]||[]).find(x=>x.id===id);
    if(!ent) return res.status(404).json({error:'not found'});

    const arr = deepEnsure(ent, nestedPath, []);
    if (!Array.isArray(arr)) return res.status(400).json({ error: 'nested target is not an array' });

    const row = { id: uuidv4(), ...req.body };
    arr.push(row);

    writeDB(db); res.json(row);
  };
}
function nestedUpdate(dbKey, nestedPath){
  return (req,res)=>{
    const db=readDB(); const { id, rowId } = req.params;
    const ent=(db[dbKey]||[]).find(x=>x.id===id);
    if(!ent) return res.status(404).json({error:'not found'});

    const arr = deepEnsure(ent, nestedPath, []);
    if (!Array.isArray(arr)) return res.status(400).json({ error: 'nested target is not an array' });

    const i = arr.findIndex(x=>x.id===rowId);
    if(i===-1) return res.status(404).json({error:'row not found'});

    arr[i] = { ...arr[i], ...req.body, id: rowId };
    writeDB(db); res.json(arr[i]);
  };
}
function nestedDelete(dbKey, nestedPath){
  return (req,res)=>{
    const db=readDB(); const { id, rowId } = req.params;
    const ent=(db[dbKey]||[]).find(x=>x.id===id);
    if(!ent) return res.status(404).json({error:'not found'});

    const arr = deepEnsure(ent, nestedPath, []);
    if (!Array.isArray(arr)) return res.status(400).json({ error: 'nested target is not an array' });

    deepSet(ent, nestedPath, arr.filter(x=>x.id!==rowId));
    writeDB(db); res.json({ok:true});
  };
}

// ---------- Summary ----------
app.get("/api/summary", (req,res)=>{
  const db = readDB();
  const today = todayYMD('Asia/Manila');
  const thisMonth = today.slice(0,7);

  const patients = (db.patients||[]).length;
  const apptsToday = (db.appointments||[]).filter(a=> String(a.date) === today).length;
  const revenueMTD = (db.invoices||[])
    .filter(i=> i.status==='paid' && String(i.date).slice(0,7) === thisMonth)
    .reduce((s,i)=> s + Number(i.total||0), 0);
  const lowStock = (db.stocks||[]).filter(s=> Number(s.quantity||0) <= Number(s.reorderLevel||0)).length;

  res.json({ patients, apptsToday, revenueMTD, lowStock });
});

// ---------- Patients + nested medical history ----------
app.get("/api/patients", (req,res)=> res.json(readDB().patients || []));

// Get single patient
app.get("/api/patients/:id", (req,res)=>{
  const db = readDB();
  const p = (db.patients||[]).find(x=>x.id===req.params.id);
  if(!p) return res.status(404).json({error:'not found'});
  res.json(p);
});

app.post("/api/patients", (req,res)=>{
  const db = readDB();
  const merged = deepMerge(PATIENT_DEFAULTS, req.body || {});
  const p = { id: uuidv4(), createdAt: Date.now(), ...merged };
  upsert(db, "patients", p); writeDB(db); res.json(p);
});

app.put("/api/patients/:id", (req,res)=>{
  const db = readDB(); const id = req.params.id;
  const prev = (db.patients||[]).find(x=>x.id===id) || { ...PATIENT_DEFAULTS, id, createdAt: Date.now() };
  const p = deepMerge(prev, { ...req.body, id });
  upsert(db, "patients", p); writeDB(db); res.json(p);
});

app.delete("/api/patients/:id", (req,res)=>{
  const db = readDB();
  remove(db,"patients",req.params.id); writeDB(db); res.json({ok:true});
});

// Medical history (existing nested array)
app.post("/api/patients/:id/medical-history",
  nestedPush("patients","medicalHistory"));
app.put("/api/patients/:id/medical-history/:entryId",
  (req,res)=>nestedUpdate("patients","medicalHistory")(
    {...req, params:{...req.params, rowId:req.params.entryId}}, res
  ));
app.delete("/api/patients/:id/medical-history/:entryId",
  (req,res)=>nestedDelete("patients","medicalHistory")(
    {...req, params:{...req.params, rowId:req.params.entryId}}, res
  ));

// NEW: Medications as nested collection under patients.medical.medications
app.post("/api/patients/:id/medications",
  nestedPush("patients","medical.medications"));
app.put("/api/patients/:id/medications/:rowId",
  nestedUpdate("patients","medical.medications"));
app.delete("/api/patients/:id/medications/:rowId",
  nestedDelete("patients","medical.medications"));

// ===================== NEW: Attachments (disk, per-patient folder) =====================
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const safeId = String(req.params.id || "unknown").replace(/[^a-zA-Z0-9_-]/g, "_");
    const dir = path.join(UPLOAD_ROOT, safeId);
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const base = path.basename(file.originalname, ext)
      .replace(/[^a-z0-9_\-]+/gi, "_")
      .slice(0, 50);
    const unique = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, `${base}-${unique}${ext}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB per file
  fileFilter: (req, file, cb) => {
    const ok = file.mimetype.startsWith("image/") || file.mimetype === "application/pdf";
    cb(ok ? null : new Error("Only images and PDFs are allowed"), ok);
  }
});

// POST /api/patients/:id/attachments  (field name: "files")
app.post("/api/patients/:id/attachments", upload.array("files", 10), (req, res) => {
  try {
    const id = String(req.params.id);
    const db = readDB();
    const patient = (db.patients || []).find(p => String(p.id) === id);
    if (!patient) return res.status(404).json({ error: "Patient not found" });
    if (!Array.isArray(patient.attachments)) patient.attachments = [];

    const safeId = id.replace(/[^a-zA-Z0-9_-]/g, "_");
    const added = (req.files || []).map(f => ({
      id: uuidv4(),
      name: f.originalname,
      type: f.mimetype,
      size: f.size,
      uploadedAt: new Date().toISOString(),
      url: `/uploads/${safeId}/${path.basename(f.filename)}`,           // public URL
      path: path.join("uploads", safeId, path.basename(f.filename))     // relative FS path
    }));

    patient.attachments.push(...added);
    writeDB(db);
    res.json(added);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Upload failed" });
  }
});

// DELETE /api/patients/:id/attachments/:attId
app.delete("/api/patients/:id/attachments/:attId", (req, res) => {
  try {
    const { id, attId } = { id: String(req.params.id), attId: String(req.params.attId) };
    const db = readDB();
    const patient = (db.patients || []).find(p => String(p.id) === id);
    if (!patient) return res.status(404).json({ error: "Patient not found" });

    patient.attachments = patient.attachments || [];
    const idx = patient.attachments.findIndex(a => String(a.id) === attId);
    if (idx === -1) return res.status(404).json({ error: "Attachment not found" });

    const [removed] = patient.attachments.splice(idx, 1);
    writeDB(db);

    // Best-effort: delete file from disk
    if (removed?.path) {
      const abs = path.join(__dirname, removed.path);
      fs.unlink(abs, () => {});
    }

    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Delete failed" });
  }
});
// ================================================================================

// ---------- Services ----------
app.get("/api/services", (req,res)=> res.json(readDB().services || []));
app.post("/api/services", (req,res)=>{ const db = readDB(); const s={ id: uuidv4(), ...req.body }; upsert(db,"services",s); writeDB(db); res.json(s); });
app.put("/api/services/:id", (req,res)=>{ const db=readDB(); const id=req.params.id; const s={ id, ...req.body }; upsert(db,"services",s); writeDB(db); res.json(s); });
app.delete("/api/services/:id", (req,res)=>{ const db=readDB(); remove(db,"services",req.params.id); writeDB(db); res.json({ok:true}); });

// ---------- Stocks ----------
app.get("/api/stocks", (req,res)=> res.json(readDB().stocks || []));
app.post("/api/stocks", (req,res)=>{ const db=readDB(); const i={ id: uuidv4(), quantity:0, reorderLevel:0, reorderQuantity:0, supplierId:'', notes:'', ...req.body }; upsert(db,"stocks",i); writeDB(db); res.json(i); });
app.put("/api/stocks/:id", (req,res)=>{ const db=readDB(); const id=req.params.id; const i={ id, ...req.body }; upsert(db,"stocks",i); writeDB(db); res.json(i); });
app.post("/api/stocks/:id/adjust", (req,res)=>{ const db=readDB(); const id=req.params.id; const { delta }=req.body; const item=(db.stocks||[]).find(s=>s.id===id); if(!item) return res.status(404).json({error:'not found'}); item.quantity=(item.quantity||0)+Number(delta||0); writeDB(db); res.json(item); });
app.delete("/api/stocks/:id", (req,res)=>{ const db=readDB(); remove(db,"stocks",req.params.id); writeDB(db); res.json({ok:true}); });

// ---------- Staff + nested (wages, history, procedures) ----------
app.get("/api/staff", (req,res)=> res.json(readDB().staff || []));
app.post("/api/staff", (req,res)=>{
  const db = readDB();
  const defaults = { info:{}, contact:{}, wages:[], history:[], procedures:[] };
  const s = { id: uuidv4(), ...defaults, ...req.body };
  upsert(db, "staff", s); writeDB(db); res.json(s);
});
app.put("/api/staff/:id", (req,res)=>{
  const db = readDB(); const id=req.params.id;
  const prev = (db.staff||[]).find(x=>x.id===id) || {};
  const s = { ...prev, ...req.body, id };
  upsert(db,"staff",s); writeDB(db); res.json(s);
});
app.delete("/api/staff/:id", (req,res)=>{ const db=readDB(); remove(db,"staff",req.params.id); writeDB(db); res.json({ok:true}); });

app.post("/api/staff/:id/wages", nestedPush("staff","wages"));
app.put("/api/staff/:id/wages/:rowId", nestedUpdate("staff","wages"));
app.delete("/api/staff/:id/wages/:rowId", nestedDelete("staff","wages"));

app.post("/api/staff/:id/history", nestedPush("staff","history"));
app.put("/api/staff/:id/history/:rowId", nestedUpdate("staff","history"));
app.delete("/api/staff/:id/history/:rowId", nestedDelete("staff","history"));

app.post("/api/staff/:id/procedures", nestedPush("staff","procedures"));
app.put("/api/staff/:id/procedures/:rowId", nestedUpdate("staff","procedures"));
app.delete("/api/staff/:id/procedures/:rowId", nestedDelete("staff","procedures"));

// ---------- Suppliers + nested contacts ----------
app.get("/api/suppliers", (req,res)=> res.json(readDB().suppliers || []));
app.post("/api/suppliers", (req,res)=>{
  const db = readDB();
  const defaults = {
    info:{ name:'', contactName:'' },
    contact:{ phone:'', email:'', address:'' },
    notes:'', preferred:false,
    contacts: [] // multiple contacts (Manager, Delivery, etc.)
  };
  const supplier = { id: uuidv4(), ...defaults, ...req.body };
  upsert(db, "suppliers", supplier); writeDB(db); res.json(supplier);
});
app.put("/api/suppliers/:id", (req,res)=>{
  const db = readDB(); const id = req.params.id;
  const prev = (db.suppliers||[]).find(x=>x.id===id) || {};
  const supplier = { ...prev, ...req.body, id };
  supplier.contacts = supplier.contacts || [];
  upsert(db, "suppliers", supplier); writeDB(db); res.json(supplier);
});
app.delete("/api/suppliers/:id", (req,res)=>{
  const db = readDB(); const id = req.params.id;
  // Guard: prevent deleting suppliers still referenced by stocks
  const inUse = (db.stocks||[]).some(it => it.supplierId === id);
  if (inUse) return res.status(400).json({ error: "Supplier has linked stock items." });
  remove(db, "suppliers", id); writeDB(db); res.json({ok:true});
});

// Nested contacts
app.post("/api/suppliers/:id/contacts", nestedPush("suppliers","contacts"));
app.put("/api/suppliers/:id/contacts/:rowId", nestedUpdate("suppliers","contacts"));
app.delete("/api/suppliers/:id/contacts/:rowId", nestedDelete("suppliers","contacts"));

// ---------- Appointments ----------
app.get("/api/appointments", (req,res)=> res.json(readDB().appointments || []));
app.post("/api/appointments", (req,res)=>{ const db=readDB(); const a={ id: uuidv4(), status:'scheduled', confirmationStatus:'pending', reminderSent:false, ...req.body }; upsert(db,"appointments",a); writeDB(db); res.json(a); });
app.put("/api/appointments/:id", (req,res)=>{ const db=readDB(); const id=req.params.id; const a={ id, ...req.body }; upsert(db,"appointments",a); writeDB(db); res.json(a); });
app.delete("/api/appointments/:id", (req,res)=>{ const db=readDB(); remove(db,"appointments",req.params.id); writeDB(db); res.json({ok:true}); });

// ---------- Invoices ----------
app.get("/api/invoices", (req,res)=> res.json(readDB().invoices || []));
app.post("/api/invoices", (req,res)=>{ const db=readDB(); const inv={ id: uuidv4(), status:'unpaid', ...req.body }; upsert(db,"invoices",inv); writeDB(db); res.json(inv); });
app.put("/api/invoices/:id", (req,res)=>{ const db=readDB(); const id=req.params.id; const inv={ id, ...req.body }; upsert(db,"invoices",inv); writeDB(db); res.json(inv); });
app.delete("/api/invoices/:id", (req,res)=>{ const db=readDB(); remove(db,"invoices",req.params.id); writeDB(db); res.json({ok:true}); });

// ---------- Payments ----------
app.get("/api/payments", (req,res)=> res.json(readDB().payments || []));
app.post("/api/payments", (req,res)=>{
  const db = readDB();
  const row = { id: uuidv4(), date: todayYMD('Asia/Manila'), amount: 0, method: 'Cash', notes: '', ...req.body };
  upsert(db, "payments", row); writeDB(db); res.json(row);
});
app.put("/api/payments/:id", (req,res)=>{
  const db = readDB(); const id = req.params.id;
  const row = { id, ...req.body }; upsert(db, "payments", row); writeDB(db); res.json(row);
});
app.delete("/api/payments/:id", (req,res)=>{
  const db = readDB(); remove(db, "payments", req.params.id); writeDB(db); res.json({ ok:true });
});

// ---------- Bills ----------
app.get("/api/bills", (req,res)=> res.json(readDB().bills || []));
app.post("/api/bills", (req,res)=>{
  const db = readDB();
  const row = { id: uuidv4(), date: todayYMD('Asia/Manila'), status: 'unpaid', vendor: '', amount: 0, notes: '', ...req.body };
  upsert(db, "bills", row); writeDB(db); res.json(row);
});
app.put("/api/bills/:id", (req,res)=>{
  const db = readDB(); const id = req.params.id;
  const row = { id, ...req.body }; upsert(db, "bills", row); writeDB(db); res.json(row);
});
app.delete("/api/bills/:id", (req,res)=>{
  const db = readDB(); const id = req.params.id;
  // Optional guard: prevent deleting bills that have payments recorded
  const hasPayments = (db.billPayments || []).some(p => p.billId === id);
  if (hasPayments) return res.status(400).json({ error: "Bill has recorded payments." });
  remove(db, "bills", id); writeDB(db); res.json({ ok:true });
});

// ---------- Bill Payments ----------
app.get("/api/billPayments", (req,res)=> res.json(readDB().billPayments || []));
app.post("/api/billPayments", (req,res)=>{
  const db = readDB();
  const row = { id: uuidv4(), date: todayYMD('Asia/Manila'), billId: '', amount: 0, method: 'Cash', notes: '', ...req.body };
  upsert(db, "billPayments", row); writeDB(db); res.json(row);
});
app.put("/api/billPayments/:id", (req,res)=>{
  const db = readDB(); const id = req.params.id;
  const row = { id, ...req.body }; upsert(db, "billPayments", row); writeDB(db); res.json(row);
});
app.delete("/api/billPayments/:id", (req,res)=>{
  const db = readDB(); remove(db, "billPayments", req.params.id); writeDB(db); res.json({ ok:true });
});

// ---------- Expenses ----------
app.get("/api/expenses", (req,res)=> res.json(readDB().expenses || []));
app.post("/api/expenses", (req,res)=>{
  const db = readDB();
  const row = { id: uuidv4(), date: todayYMD('Asia/Manila'), category: '', description: '', amount: 0, notes: '', ...req.body };
  upsert(db, "expenses", row); writeDB(db); res.json(row);
});
app.put("/api/expenses/:id", (req,res)=>{
  const db = readDB(); const id = req.params.id;
  const row = { id, ...req.body }; upsert(db, "expenses", row); writeDB(db); res.json(row);
});
app.delete("/api/expenses/:id", (req,res)=>{
  const db = readDB(); remove(db, "expenses", req.params.id); writeDB(db); res.json({ ok:true });
});

// ---------- Settings ----------
app.get("/api/settings", (req,res)=> res.json(readDB().settings || {}));
app.post("/api/settings", (req,res)=>{ const db=readDB(); db.settings = { ...(db.settings||{}), ...req.body }; writeDB(db); res.json(db.settings); });

// ---------- Financial report ----------
app.get("/api/reports/financial", (req, res) => {
  const db = readDB();
  const start = String(req.query.start || "").slice(0, 10);
  const end   = String(req.query.end   || "").slice(0, 10);

  const inRange = (d) => {
    if (!start || !end) return true;
    return d >= start && d <= end; // YYYY-MM-DD string compare works
  };

  const patients = db.patients || [];
  const services = db.services || [];
  const appts    = (db.appointments || []).filter(a => a.date && inRange(a.date));
  const invoices = (db.invoices    || []).filter(i => i.date && inRange(i.date));

  // Lookups
  const svcNameById = new Map(services.map(s => [s.id, s.name || "Service"]));
  const svcCostById = new Map(services.map(s => [s.id, Number(s.cost || 0)]));
  const patientNameById = new Map(
    patients.map(p => [p.id, `${p?.info?.lastName || ""}, ${p?.info?.firstName || ""}`.trim()])
  );

  // Totals
  const paidInvoices = invoices.filter(i => i.status === "paid");
  const unpaidInvoices = invoices.filter(i => i.status !== "paid");
  const totals = {
    paidRevenue: paidInvoices.reduce((s, i) => s + Number(i.total || 0), 0),
    unpaidTotal: unpaidInvoices.reduce((s, i) => s + Number(i.total || 0), 0),
  };

  // Revenue by month (from paid invoices)
  const revenueByMonth = {};
  for (const inv of paidInvoices) {
    const ym = String(inv.date).slice(0, 7); // YYYY-MM
    revenueByMonth[ym] = (revenueByMonth[ym] || 0) + Number(inv.total || 0);
  }

  // Revenue by payment type
  const revenueByPaymentType = {};
  for (const inv of paidInvoices) {
    const k = inv.paymentType || "Unspecified";
    revenueByPaymentType[k] = (revenueByPaymentType[k] || 0) + Number(inv.total || 0);
  }

  // Revenue by service
  const revenueByService = {};
  let usedInvoiceServiceIds = false;
  for (const inv of paidInvoices) {
    if (inv.serviceId) {
      usedInvoiceServiceIds = true;
      const name = svcNameById.get(inv.serviceId) || "Service";
      revenueByService[name] = (revenueByService[name] || 0) + Number(inv.total || 0);
    }
  }
  if (!usedInvoiceServiceIds) {
    const counts = new Map();
    for (const a of appts) {
      const id = a.serviceId;
      if (!id) continue;
      counts.set(id, (counts.get(id) || 0) + 1);
    }
    for (const [id, count] of counts) {
      const name = svcNameById.get(id) || "Service";
      const cost = svcCostById.get(id) || 0;
      revenueByService[name] = (revenueByService[name] || 0) + count * cost;
    }
  }

  // Outstanding invoices table
  const outstanding = unpaidInvoices.map(inv => ({
    id: inv.id,
    date: inv.date,
    patientName: patientNameById.get(inv.patientId) || inv.patientId || "—",
    total: Number(inv.total || 0),
    status: inv.status || "unpaid",
    paymentType: inv.paymentType || "—",
  })).sort((A, B) => (A.date || "").localeCompare(B.date || ""));

  res.json({
    start, end,
    totals,
    revenueByMonth,
    revenueByService,
    revenueByPaymentType,
    outstanding,
  });
});

// ---------- Listen ----------
const PORT = process.env.PORT || 4000;
app.listen(PORT, ()=> console.log(`Backend running on http://localhost:${PORT}`));
