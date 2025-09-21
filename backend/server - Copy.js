import express from "express";
import cors from "cors";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { v4 as uuidv4 } from "uuid";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_PATH = path.join(__dirname, "db.json");

const app = express();
app.use(cors({ origin: "http://localhost:5173" }));
app.use(express.json());

function readDB() { return JSON.parse(fs.readFileSync(DB_PATH, "utf-8")); }
function writeDB(db) { fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2)); }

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

// Summary
app.get("/api/summary", (req,res)=>{
  const db = readDB();
  const today = new Date().toISOString().slice(0,10);
  const patients = (db.patients||[]).length;
  const apptsToday = (db.appointments||[]).filter(a=>a.date===today).length;
  const revenueMTD = (db.invoices||[]).filter(i=>i.status==='paid' && i.date.slice(0,7)===today.slice(0,7)).reduce((s,i)=>s+i.total,0);
  const lowStock = (db.stocks||[]).filter(s=>s.quantity<=s.reorderLevel).length;
  res.json({ patients, apptsToday, revenueMTD, lowStock });
});

// Patients with nested sections
app.get("/api/patients", (req,res)=> res.json(readDB().patients || []));
app.post("/api/patients", (req,res)=>{
  const db = readDB();
  const defaults = { info:{}, contact:{}, insurance:{}, medicalHistory:[] };
  const p = { id: uuidv4(), createdAt: Date.now(), ...defaults, ...req.body };
  upsert(db, "patients", p); writeDB(db); res.json(p);
});
app.put("/api/patients/:id", (req,res)=>{
  const db = readDB(); const id = req.params.id;
  const prev = (db.patients||[]).find(x=>x.id===id) || {};
  const p = { ...prev, ...req.body, id };
  upsert(db, "patients", p); writeDB(db); res.json(p);
});
app.delete("/api/patients/:id", (req,res)=>{ const db = readDB(); remove(db,"patients",req.params.id); writeDB(db); res.json({ok:true}); });
// Medical history entries
app.post("/api/patients/:id/medical-history", (req,res)=>{
  const db = readDB(); const id = req.params.id;
  const p = (db.patients||[]).find(x=>x.id===id); if(!p) return res.status(404).json({error:"patient not found"});
  const entry = { id: uuidv4(), ...req.body };
  p.medicalHistory = p.medicalHistory || []; p.medicalHistory.push(entry);
  writeDB(db); res.json(entry);
});
app.put("/api/patients/:id/medical-history/:entryId", (req,res)=>{
  const db = readDB(); const { id, entryId } = req.params;
  const p = (db.patients||[]).find(x=>x.id===id); if(!p) return res.status(404).json({error:"patient not found"});
  const i = (p.medicalHistory||[]).findIndex(x=>x.id===entryId); if(i===-1) return res.status(404).json({error:"entry not found"});
  p.medicalHistory[i] = { ...p.medicalHistory[i], ...req.body, id: entryId };
  writeDB(db); res.json(p.medicalHistory[i]);
});
app.delete("/api/patients/:id/medical-history/:entryId", (req,res)=>{
  const db = readDB(); const { id, entryId } = req.params;
  const p = (db.patients||[]).find(x=>x.id===id); if(!p) return res.status(404).json({error:"patient not found"});
  p.medicalHistory = (p.medicalHistory||[]).filter(x=>x.id!==entryId); writeDB(db); res.json({ok:true});
});

// Services
app.get("/api/services", (req,res)=> res.json(readDB().services || []));
app.post("/api/services", (req,res)=>{ const db = readDB(); const s={ id: uuidv4(), ...req.body }; upsert(db,"services",s); writeDB(db); res.json(s); });
app.put("/api/services/:id", (req,res)=>{ const db=readDB(); const id=req.params.id; const s={ id, ...req.body }; upsert(db,"services",s); writeDB(db); res.json(s); });
app.delete("/api/services/:id", (req,res)=>{ const db=readDB(); remove(db,"services",req.params.id); writeDB(db); res.json({ok:true}); });

// Stocks
app.get("/api/stocks", (req,res)=> res.json(readDB().stocks || []));
app.post("/api/stocks", (req,res)=>{ const db=readDB(); const i={ id: uuidv4(), quantity:0, reorderLevel:0, reorderQuantity:0, supplierId:'', notes:'', ...req.body }; upsert(db,"stocks",i); writeDB(db); res.json(i); });
app.put("/api/stocks/:id", (req,res)=>{ const db=readDB(); const id=req.params.id; const i={ id, ...req.body }; upsert(db,"stocks",i); writeDB(db); res.json(i); });
app.post("/api/stocks/:id/adjust", (req,res)=>{ const db=readDB(); const id=req.params.id; const { delta }=req.body; const item=(db.stocks||[]).find(s=>s.id===id); if(!item) return res.status(404).json({error:'not found'}); item.quantity=(item.quantity||0)+Number(delta||0); writeDB(db); res.json(item); });
app.delete("/api/stocks/:id", (req,res)=>{ const db=readDB(); remove(db,"stocks",req.params.id); writeDB(db); res.json({ok:true}); });

// Staff with nested subsections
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

// Nested: wages, history, procedures (appointments/procedures log)
function nestedPush(dbKey, nestedKey){
  return (req,res)=>{
    const db = readDB(); const { id } = req.params;
    const emp = (db[dbKey]||[]).find(x=>x.id===id); if(!emp) return res.status(404).json({error:'not found'});
    const row = { id: uuidv4(), ...req.body }; emp[nestedKey] = emp[nestedKey]||[]; emp[nestedKey].push(row);
    writeDB(db); res.json(row);
  }
}
function nestedUpdate(dbKey, nestedKey){
  return (req,res)=>{
    const db=readDB(); const { id, rowId } = req.params;
    const emp=(db[dbKey]||[]).find(x=>x.id===id); if(!emp) return res.status(404).json({error:'not found'});
    const i=(emp[nestedKey]||[]).findIndex(x=>x.id===rowId); if(i===-1) return res.status(404).json({error:'row not found'});
    emp[nestedKey][i] = { ...emp[nestedKey][i], ...req.body, id: rowId };
    writeDB(db); res.json(emp[nestedKey][i]);
  }
}
function nestedDelete(dbKey, nestedKey){
  return (req,res)=>{
    const db=readDB(); const { id, rowId } = req.params;
    const emp=(db[dbKey]||[]).find(x=>x.id===id); if(!emp) return res.status(404).json({error:'not found'});
    emp[nestedKey] = (emp[nestedKey]||[]).filter(x=>x.id!==rowId);
    writeDB(db); res.json({ok:true});
  }
}

app.post("/api/staff/:id/wages", nestedPush("staff","wages"));
app.put("/api/staff/:id/wages/:rowId", nestedUpdate("staff","wages"));
app.delete("/api/staff/:id/wages/:rowId", nestedDelete("staff","wages"));

app.post("/api/staff/:id/history", nestedPush("staff","history"));
app.put("/api/staff/:id/history/:rowId", nestedUpdate("staff","history"));
app.delete("/api/staff/:id/history/:rowId", nestedDelete("staff","history"));

app.post("/api/staff/:id/procedures", nestedPush("staff","procedures"));
app.put("/api/staff/:id/procedures/:rowId", nestedUpdate("staff","procedures"));
app.delete("/api/staff/:id/procedures/:rowId", nestedDelete("staff","procedures"));

// Appointments
app.get("/api/appointments", (req,res)=> res.json(readDB().appointments || []));
app.post("/api/appointments", (req,res)=>{ const db=readDB(); const a={ id: uuidv4(), status:'scheduled', confirmationStatus:'pending', reminderSent:false, ...req.body }; upsert(db,"appointments",a); writeDB(db); res.json(a); });
app.put("/api/appointments/:id", (req,res)=>{ const db=readDB(); const id=req.params.id; const a={ id, ...req.body }; upsert(db,"appointments",a); writeDB(db); res.json(a); });
app.delete("/api/appointments/:id", (req,res)=>{ const db=readDB(); remove(db,"appointments",req.params.id); writeDB(db); res.json({ok:true}); });

// Invoices (kept simple)
app.get("/api/invoices", (req,res)=> res.json(readDB().invoices || []));
app.post("/api/invoices", (req,res)=>{ const db=readDB(); const inv={ id: uuidv4(), status:'unpaid', ...req.body }; upsert(db,"invoices",inv); writeDB(db); res.json(inv); });
app.put("/api/invoices/:id", (req,res)=>{ const db=readDB(); const id=req.params.id; const inv={ id, ...req.body }; upsert(db,"invoices",inv); writeDB(db); res.json(inv); });
app.delete("/api/invoices/:id", (req,res)=>{ const db=readDB(); remove(db,"invoices",req.params.id); writeDB(db); res.json({ok:true}); });

// Settings
app.get("/api/settings", (req,res)=> res.json(readDB().settings || {}));
app.post("/api/settings", (req,res)=>{ const db=readDB(); db.settings = { ...(db.settings||{}), ...req.body }; writeDB(db); res.json(db.settings); });

const PORT = process.env.PORT || 4000;
app.listen(PORT, ()=> console.log(`Backend running on http://localhost:${PORT}`));
