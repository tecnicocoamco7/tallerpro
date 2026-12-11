import { useState, useEffect, useRef, createContext, useContext } from "react";
import { supabase, STATE_TABLE, STATE_ROW_ID } from "./supabaseClient";

const AppCtx = createContext(null);
const useApp = () => useContext(AppCtx);
let _uidN = 0;
const uid = () => Date.now() * 1000 + (_uidN++ % 1000);
const fmt = (f) => f ? new Date(f).toLocaleDateString("es", { day:"2-digit", month:"short", year:"numeric" }) : "—";
const fmtDT = (f) => f ? new Date(f).toLocaleString("es", { day:"2-digit", month:"short", year:"numeric", hour:"2-digit", minute:"2-digit" }) : "—";
const diasDesde = (fecha) => Math.floor((Date.now() - new Date(fecha)) / 86400000);

// Reconstruye cuántos días (con decimales) un equipo estuvo "operativo" vs en otro estado,
// entre dos fechas, usando las fechas reales de cambio de estado (no la cantidad de clics).
function reconstruirDiasEstado(historial, estadoActual, desde, hasta) {
  if (hasta <= desde) return { diasOperativo: 0, diasInoperativo: 0 };
  const eventos = (historial||[]).slice().sort((a,b)=>new Date(a.fecha)-new Date(b.fecha));

  let estadoVigente = null;
  for (const h of eventos) { if (new Date(h.fecha) <= desde) estadoVigente = h.estado; }
  if (estadoVigente === null) estadoVigente = eventos.length ? eventos[0].estado : estadoActual;

  const enRango = eventos.filter(h=>{ const d=new Date(h.fecha); return d>desde && d<=hasta; });

  let diasOperativo=0, diasInoperativo=0, cursor=desde;
  for (const ev of enRango) {
    const f = new Date(ev.fecha);
    const dias = (f-cursor)/86400000;
    if (estadoVigente==="operativo") diasOperativo+=dias; else diasInoperativo+=dias;
    estadoVigente = ev.estado;
    cursor = f;
  }
  const diasFinales = (hasta-cursor)/86400000;
  if (estadoVigente==="operativo") diasOperativo+=diasFinales; else diasInoperativo+=diasFinales;
  return { diasOperativo, diasInoperativo };
}
const fonts = `@import url('https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=DM+Sans:wght@400;500;600&display=swap');`;

const PRIORIDADES = [
  { id:"alta",  label:"Alta",  color:"#ef4444" },
  { id:"media", label:"Media", color:"#f59e0b" },
  { id:"baja",  label:"Baja",  color:"#22c55e" },
];
const TIPOS_MANT = [
  { id:"preventivo", label:"Preventivo", color:"#22c55e" },
  { id:"correctivo", label:"Correctivo", color:"#ef4444" },
];
// ── VERSIONES ─────────────────────────────────────────────────────────────────
// Cada vez que hagamos una actualización: subir APP_VERSION y agregar una entrada
// al principio de CHANGELOG.
const APP_VERSION = "0.9.3";
const CHANGELOG = [
  { v:"0.9.3", fecha:"2026-12-10", cambios:["Los técnicos pueden volver a cambiar el estado de los equipos y a registrar, editar y marcar repuestos prestados (solo el administrador puede borrar)"] },
  { v:"0.9.2", fecha:"2026-12-10", cambios:["Dictado por voz: botón 🎤 en los campos de texto largo y en los comentarios (Chrome o Edge)","Técnicos en solo lectura: no pueden cambiar estados de equipos ni registrar o editar repuestos prestados; sí pueden comentar en sus órdenes"] },
  { v:"0.9.1", fecha:"2026-12-10", cambios:["Perfil del equipo: historial de reportes de DocuWare de esa máquina (fecha, tipo, horómetro, trabajo, causa)","El módulo Mantenimiento ahora se llama Análisis","Permisos: los técnicos ya no ven Clientes, Operatividad, Usuarios ni Actividad; ven Dashboard, Órdenes, Análisis, Llantas, Repuestos prestados y Equipos"] },
  { v:"0.9.0", fecha:"2026-12-10", cambios:["Usuarios: ahora se pueden eliminar definitivamente (además de desactivar)","Navegación: al tocar una serie se abre el perfil del equipo, y desde el equipo se abre el perfil del cliente (y al revés)","Mantenimiento: cargar la frecuencia de preventivo (ej. 250 h) a todos los equipos de un cliente de una vez"] },
  { v:"0.8.0", fecha:"2026-12-03", cambios:["Repuestos prestados entre máquinas: donante, receptora, número de parte, estado de la reposición, pedido de Oracle y recordatorios por antigüedad","Aviso en el menú con la cantidad de repuestos por reponer","Operatividad: elegir un cliente específico, todos, o solo los de alquiler"] },
  { v:"0.7.0", fecha:"2026-12-03", cambios:["Control de llantas: detecta los cambios de llanta en los reportes de DocuWare y calcula horas de uso, % consumido y descuento por vida útil","Lista de cambios con lado sin especificar para aclarar con un clic","Catálogo de vidas útiles (se puede importar del Excel) y costos por modelo","Descarga en Excel del control de llantas"] },
  { v:"0.6.0", fecha:"2026-12-03", cambios:["Control de preventivos calculado con los reportes importados de DocuWare","Comparación con el período anterior y navegación hacia atrás para usar reportes antiguos","Crear equipos automáticamente a partir de las series de los reportes","Corrección: identificadores únicos en importaciones masivas"] },
  { v:"0.5.0", fecha:"2026-12-02", cambios:["Importar reportes de DocuWare (Excel o CSV) en el tablero de Mantenimiento","Análisis de reportes: fallas por modelo, causas, inspectores, preventivo vs correctivo","Sistema de versiones"] },
  { v:"0.4.0", fecha:"2026-12-01", cambios:["Tablero de Mantenimiento con gráficos y control de preventivos","Tipo de mantenimiento (preventivo/correctivo) en las OT","Período de facturación por cliente (día de corte)","Frecuencia de preventivo (horas) por equipo"] },
  { v:"0.3.0", fecha:"2026-11-30", cambios:["Botón Descargar copia de seguridad (Excel + JSON)","Importar montacargas eléctricos desde Excel en el perfil del cliente","Protecciones para que no se borren los datos por errores de conexión"] },
  { v:"0.2.0", fecha:"2026-09-18", cambios:["Punto rojo de elementos nuevos en equipos y OT","Nombre del creador en las OT","Horómetro en las OT sincronizado con el equipo","Marcas y ubicaciones seleccionables, orden alfabético y filtros"] },
  { v:"0.1.0", fecha:"2026-08-01", cambios:["Primera versión: clientes, equipos, órdenes de trabajo, operatividad y usuarios con acceso seguro"] },
];

function ModalVersiones({ onClose }) {
  return <Modal title={`TallerPro v${APP_VERSION} — Historial de versiones`} onClose={onClose}>
    <div style={{display:"flex",flexDirection:"column",gap:16,maxHeight:"60vh",overflowY:"auto"}}>
      {CHANGELOG.map(c=><div key={c.v}>
        <div style={{fontFamily:"Syne,sans-serif",fontWeight:800,color:c.v===APP_VERSION?"#f97316":"#e2e8f0",fontSize:14}}>v{c.v} <span style={{fontFamily:"DM Sans,sans-serif",fontWeight:500,fontSize:11,color:"#64748b"}}>· {c.fecha}{c.v===APP_VERSION?" · actual":""}</span></div>
        <ul style={{margin:"6px 0 0",paddingLeft:18,fontFamily:"DM Sans,sans-serif",fontSize:12,color:"#94a3b8",lineHeight:1.6}}>{c.cambios.map(x=><li key={x}>{x}</li>)}</ul>
      </div>)}
    </div>
    <div style={{marginTop:16}}><Btn variant="secondary" onClick={onClose}>Cerrar</Btn></div>
  </Modal>;
}

const ESTADOS_SEED = [
  { id:"operativo",           label:"Operativo",           color:"#22c55e" },
  { id:"inoperativo",         label:"Inoperativo",         color:"#ef4444" },
  { id:"fuera_servicio",      label:"Fuera de servicio",   color:"#dc2626" },
];
const TIPOS_EQUIPO_SEED = ["Batería","Cargador","Generador","Compresor","Montacargas","Excavadora","Grúa","Camión","Otro"];
const ROLES = { admin:"Administrador", tecnico:"Técnico" };

const S_USUARIOS = [
  { id:1, nombre:"Admin Principal", usuario:"admin",  password:"admin123",   rol:"admin",   activo:true },
  { id:2, nombre:"Técnico",         usuario:"carlos", password:"tecnico123", rol:"tecnico", activo:true },
];

// Sin datos de ejemplo — el usuario los llena
const S_CLIENTES = [];
const S_EQUIPOS  = [];
const S_OT       = [];
const S_LOG      = [];
const S_NOTIF    = {};
// Etiquetas de tipo de cliente editables
const S_ETIQUETAS_CLIENTE = ["Alquiler", "Cliente propio"];

// ── UI BASE ───────────────────────────────────────────────────────────────────
function HistorialReportes({ equipo }) {
  const { reportes, equipos } = useApp();
  const [filtro, setFiltro] = useState("todos");
  const [verTodos, setVerTodos] = useState(false);
  let serieRef = equipo.serie, via = null;
  if(equipo.tipo==="Batería"||equipo.tipo==="Cargador"){
    const m = equipos.find(x=>x.tipo==="Montacargas"&&(x.bateriaAsignadaId===equipo.id||x.cargadorAsignadoId===equipo.id));
    if(m){ serieRef = m.serie; via = m; }
  }
  const key = String(serieRef||"").toUpperCase().trim();
  const todos = (reportes||[]).filter(r=>key&&String(r.serie||"").toUpperCase().trim()===key).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
  const lista = todos.filter(r=>filtro==="todos"||r.tipoMant===filtro);
  const vis = verTodos?lista:lista.slice(0,10);
  const cnt = t => todos.filter(r=>r.tipoMant===t).length;
  const pill = (v,l) => <button key={v} onClick={()=>{setFiltro(v);setVerTodos(false);}} style={{background:filtro===v?"#f97316":"#0d1525",color:filtro===v?"#fff":"#94a3b8",border:"1px solid #1e293b",borderRadius:20,padding:"4px 12px",fontSize:12,cursor:"pointer",fontFamily:"DM Sans,sans-serif"}}>{l}</button>;
  return <div style={{marginBottom:20}}>
    <div style={{fontFamily:"Syne,sans-serif",fontWeight:700,color:"#f1f5f9",fontSize:16,marginBottom:4}}>Historial de reportes DocuWare ({todos.length})</div>
    {via&&<div style={{fontFamily:"DM Sans,sans-serif",fontSize:12,color:"#64748b",marginBottom:8}}>Reportes del montacargas {via.serie} al que está asignado.</div>}
    {todos.length===0?<EmptyState msg="Todavía no hay reportes importados para esta serie."/>:<>
      <div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:10}}>
        {pill("todos",`Todos (${todos.length})`)}{pill("preventivo",`Preventivos (${cnt("preventivo")})`)}{pill("correctivo",`Correctivos (${cnt("correctivo")})`)}
      </div>
      {vis.map(r=><Card key={r.numero} style={{marginBottom:8,borderLeft:`4px solid ${r.tipoMant==="preventivo"?"#22c55e":r.tipoMant==="correctivo"?"#ef4444":"#64748b"}`}}>
        <div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap",marginBottom:4}}>
          <span style={{fontFamily:"Syne,sans-serif",fontWeight:700,color:"#f1f5f9",fontSize:13}}>{fmt(fechaLocal(r.fecha).toISOString())}</span>
          {r.tipoMant&&<Badge color={r.tipoMant==="preventivo"?"#22c55e":"#ef4444"} sm>{r.tipoMant==="preventivo"?"Preventivo":"Correctivo"}</Badge>}
          {r.tipoTrabajo&&<Badge color="#3b82f6" sm>{r.tipoTrabajo}</Badge>}
          {r.horometro!=null&&<span style={{fontFamily:"DM Sans,sans-serif",fontSize:12,color:"#94a3b8"}}>⏱ {r.horometro} h</span>}
          <span style={{fontFamily:"DM Sans,sans-serif",fontSize:11,color:"#475569"}}>Rep. {r.numero}</span>
        </div>
        <div style={{fontFamily:"DM Sans,sans-serif",fontSize:12,color:"#cbd5e1",lineHeight:1.5}}>
          {r.trabajo&&<div><b style={{color:"#94a3b8"}}>Trabajo:</b> {r.trabajo}</div>}
          {r.causa&&<div><b style={{color:"#94a3b8"}}>Causa:</b> {r.causa}</div>}
          {r.observaciones&&<div><b style={{color:"#94a3b8"}}>Obs.:</b> {r.observaciones}</div>}
          <div style={{color:"#64748b",marginTop:2}}>{[r.inspector&&`👤 ${r.inspector}`,r.lugar,r.estatus,r.repuesto&&"Requirió repuesto",r.garantia&&"Garantía"].filter(Boolean).join(" · ")}</div>
        </div>
      </Card>)}
      {lista.length>10&&<Btn variant="secondary" sm onClick={()=>setVerTodos(v=>!v)}>{verTodos?"Ver menos":`Ver los ${lista.length}`}</Btn>}
    </>}
  </div>;
}
function SerieLink({ serie, id, children, style }) {
  const { equipos, irAEquipo } = useApp();
  const eq = id ? equipos.find(e=>e.id===id) : equipos.find(e=>String(e.serie||"").toUpperCase().trim()===String(serie||"").toUpperCase().trim());
  const txt = children ?? serie;
  if(!eq) return <>{txt}</>;
  return <span title="Ver perfil del equipo" onClick={ev=>{ev.stopPropagation();irAEquipo(eq.id);}} style={{cursor:"pointer",textDecoration:"underline",textDecorationStyle:"dotted",textUnderlineOffset:3,...style}}>{txt}</span>;
}
function ClienteLink({ id, children, style }) {
  const { clientes, irACliente } = useApp();
  const { user } = useApp();
  const c = clientes.find(x=>x.id===id);
  const txt = children ?? c?.nombre;
  if(!c||user?.rol!=="admin") return <>{txt||"—"}</>;
  return <span title="Ver perfil del cliente" onClick={ev=>{ev.stopPropagation();irACliente(c.id);}} style={{cursor:"pointer",textDecoration:"underline",textDecorationStyle:"dotted",textUnderlineOffset:3,...style}}>{txt}</span>;
}
const iS = { background:"#070d1a", border:"1px solid #1e293b", borderRadius:8, color:"#e2e8f0", padding:"9px 12px", fontSize:13, fontFamily:"DM Sans,sans-serif", outline:"none", width:"100%", boxSizing:"border-box" };

function Badge({ color="#64748b", children, sm }) {
  return <span style={{ background:color+"22", color, border:`1px solid ${color}44`, borderRadius:20, padding:sm?"1px 8px":"3px 12px", fontSize:sm?10:11, fontWeight:700, whiteSpace:"nowrap", fontFamily:"DM Sans,sans-serif" }}>{children}</span>;
}
function Btn({ onClick, variant="primary", children, sm, full, disabled }) {
  const base = { cursor:disabled?"not-allowed":"pointer", border:"none", borderRadius:8, fontFamily:"DM Sans,sans-serif", fontWeight:600, transition:"all 0.15s", opacity:disabled?0.5:1, width:full?"100%":"auto" };
  const v = {
    primary:   { background:"#f97316", color:"#fff",        padding:sm?"5px 14px":"9px 20px", fontSize:sm?12:13 },
    secondary: { background:"transparent", color:"#94a3b8", border:"1px solid #1e293b",       padding:sm?"4px 12px":"8px 18px", fontSize:sm?12:13 },
    danger:    { background:"transparent", color:"#ef4444", border:"1px solid #ef444444",     padding:sm?"4px 12px":"8px 18px", fontSize:sm?12:13 },
    ghost:     { background:"transparent", color:"#64748b",                                   padding:sm?"4px 8px":"8px 12px",  fontSize:sm?12:13 },
    success:   { background:"#22c55e22",   color:"#22c55e", border:"1px solid #22c55e44",     padding:sm?"4px 12px":"8px 18px", fontSize:sm?12:13 },
  };
  return <button style={{...base,...v[variant]}} onClick={disabled?undefined:onClick}>{children}</button>;
}
function Card({ children, style, onClick }) {
  return <div onClick={onClick} style={{ background:"#0d1525", border:"1px solid #1e293b", borderRadius:14, padding:20, cursor:onClick?"pointer":"default", ...style }}>{children}</div>;
}
function Modal({ title, onClose, children, wide }) {
  return (
    <div style={{ position:"fixed", inset:0, background:"#000000cc", display:"flex", alignItems:"center", justifyContent:"center", zIndex:300, padding:16 }} onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div style={{ background:"#0d1525", border:"1px solid #1e293b", borderRadius:16, width:"100%", maxWidth:wide?720:500, maxHeight:"92vh", display:"flex", flexDirection:"column" }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"18px 24px", borderBottom:"1px solid #1e293b" }}>
          <span style={{ fontFamily:"Syne,sans-serif", fontWeight:700, fontSize:16, color:"#f1f5f9" }}>{title}</span>
          <Btn variant="ghost" sm onClick={onClose}>✕</Btn>
        </div>
        <div style={{ padding:24, overflowY:"auto" }}>{children}</div>
      </div>
    </div>
  );
}
function Field({ label, children, half, third }) {
  return (
    <div style={{ display:"flex", flexDirection:"column", gap:5, flex:third?"1 1 calc(33% - 8px)":half?"1 1 calc(50% - 8px)":"1 1 100%" }}>
      <label style={{ fontSize:11, color:"#64748b", fontWeight:600, textTransform:"uppercase", letterSpacing:"0.07em", fontFamily:"DM Sans,sans-serif" }}>{label}</label>
      {children}
    </div>
  );
}
function MicBtn({ onTexto, style }) {
  const SR = typeof window!=="undefined" && (window.SpeechRecognition||window.webkitSpeechRecognition);
  const [activo,setActivo]=useState(false);
  const rec=useRef(null);
  if(!SR) return null;
  function toggle(){
    if(activo){ rec.current?.stop(); return; }
    const r=new SR(); r.lang="es-PA"; r.continuous=true; r.interimResults=false;
    r.onresult=ev=>{ let t=""; for(let i=ev.resultIndex;i<ev.results.length;i++){ if(ev.results[i].isFinal) t+=ev.results[i][0].transcript; } if(t.trim()) onTexto(t.trim()); };
    r.onend=()=>setActivo(false);
    r.onerror=()=>setActivo(false);
    rec.current=r; setActivo(true);
    try{ r.start(); }catch(e){ setActivo(false); }
  }
  return <button type="button" onClick={toggle} title={activo?"Detener dictado":"Dictar por voz"} style={{background:activo?"#ef4444":"#1e293b",color:"#fff",border:"none",borderRadius:20,width:30,height:30,cursor:"pointer",fontSize:14,...style}}>{activo?"■":"🎤"}</button>;
}
function Input({ value, onChange, type="text", placeholder, textarea, ...rest }) {
  const vRef=useRef(value); vRef.current=value;
  return textarea
    ? <div style={{position:"relative"}}><textarea style={{...iS,minHeight:80,resize:"vertical",paddingRight:42}} value={value||""} onChange={onChange} placeholder={placeholder} {...rest}/><MicBtn style={{position:"absolute",right:8,top:8}} onTexto={t=>onChange({target:{value:(vRef.current?String(vRef.current).trimEnd()+" ":"")+t}})}/></div>
    : <input style={iS} type={type} value={value||""} onChange={onChange} placeholder={placeholder} {...rest}/>;
}
function Sel({ value, onChange, options }) {
  return <select style={iS} value={value||""} onChange={onChange}>{options.map(o=><option key={o.v} value={o.v}>{o.l}</option>)}</select>;
}
function PageHeader({ title, sub, onBack, action }) {
  return (
    <div style={{ marginBottom:24 }}>
      <button onClick={onBack} style={{ background:"none", border:"none", color:"#f97316", cursor:"pointer", fontFamily:"DM Sans,sans-serif", fontSize:12, fontWeight:600, marginBottom:12, padding:0 }}>← Dashboard</button>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start" }}>
        <div>
          <h1 style={{ fontFamily:"Syne,sans-serif", fontSize:22, fontWeight:800, color:"#f1f5f9", margin:0 }}>{title}</h1>
          {sub && <p style={{ fontFamily:"DM Sans,sans-serif", fontSize:13, color:"#64748b", margin:"4px 0 0" }}>{sub}</p>}
        </div>
        {action}
      </div>
    </div>
  );
}
function EmptyState({ msg }) {
  return <div style={{ textAlign:"center", color:"#475569", padding:"32px 20px", fontFamily:"DM Sans,sans-serif", fontSize:14 }}>{msg}</div>;
}
function SecLabel({ children, color }) {
  return <div style={{ fontFamily:"DM Sans,sans-serif", fontSize:11, fontWeight:700, color:color||"#64748b", textTransform:"uppercase", letterSpacing:"0.1em", marginBottom:10 }}>{children}</div>;
}
function Dot() {
  return <span style={{ display:"inline-block", width:8, height:8, borderRadius:"50%", background:"#ef4444", flexShrink:0 }}/>;
}

// ── BUSCADOR EQUIPO ───────────────────────────────────────────────────────────
function BuscadorEquipo({ equipos, clientes, onSelect, selected }) {
  const [q, setQ] = useState("");
  const res = q.length > 1 ? equipos.filter(e =>
    e.serie?.toLowerCase().includes(q.toLowerCase()) ||
    e.marca?.toLowerCase().includes(q.toLowerCase()) ||
    e.modelo?.toLowerCase().includes(q.toLowerCase())
  ) : [];
  const sel = equipos.find(e=>e.id===selected);
  return (
    <div style={{ position:"relative" }}>
      <input style={iS} value={q} onChange={e=>setQ(e.target.value)} placeholder="Buscar por serie, marca o modelo..."/>
      {sel && !q && <div style={{ marginTop:6, padding:"8px 12px", background:"#f9731622", border:"1px solid #f9731644", borderRadius:8, fontFamily:"DM Sans,sans-serif", fontSize:13, color:"#f97316", display:"flex", justifyContent:"space-between" }}>
        <span>✓ {sel.marca} {sel.modelo} — {sel.serie}</span>
        <button onClick={()=>onSelect(null)} style={{ background:"none", border:"none", color:"#64748b", cursor:"pointer" }}>✕</button>
      </div>}
      {res.length > 0 && q && <div style={{ position:"absolute", top:"100%", left:0, right:0, zIndex:50, background:"#0d1525", border:"1px solid #1e293b", borderRadius:8, marginTop:4, maxHeight:200, overflowY:"auto" }}>
        {res.map(e=>{
          const cli=clientes.find(c=>c.id===e.clienteId);
          return <div key={e.id} onClick={()=>{onSelect(e.id);setQ("");}}
            style={{ padding:"10px 14px", cursor:"pointer", borderBottom:"1px solid #1e293b", fontFamily:"DM Sans,sans-serif" }}
            onMouseEnter={el=>el.currentTarget.style.background="#1e293b"} onMouseLeave={el=>el.currentTarget.style.background="transparent"}>
            <div style={{ fontWeight:600, color:"#f1f5f9", fontSize:13 }}>{e.marca} {e.modelo}</div>
            <div style={{ color:"#64748b", fontSize:11 }}>Serie: {e.serie} · {cli?.nombre}</div>
          </div>;
        })}
      </div>}
      {q.length>1&&res.length===0&&<div style={{ marginTop:6, padding:"8px 12px", background:"#070d1a", border:"1px solid #1e293b", borderRadius:8, fontFamily:"DM Sans,sans-serif", fontSize:12, color:"#64748b" }}>No se encontró ningún equipo.</div>}
    </div>
  );
}

// ── FORMULARIO OT ─────────────────────────────────────────────────────────────
function OTForm({ data, equipos, clientes, usuarios, onSave, onCancel }) {
  const [f, setF] = useState(data);
  const set = (k,v) => setF(p=>({...p,[k]:v}));
  const tecnicos = usuarios.filter(u=>u.activo);
  const clientesOrdenados = [...(clientes||[])].sort((a,b)=>String(a.nombre).localeCompare(String(b.nombre),"es",{sensitivity:"base"}));
  return (
    <div style={{ display:"flex", flexWrap:"wrap", gap:14 }}>
      <Field label="Título de la OT">
        <Input value={f.titulo} onChange={e=>set("titulo",e.target.value)} placeholder="Ej: Cliente reporta equipo apagado"/>
      </Field>
      <Field label="Equipo">
        <BuscadorEquipo equipos={equipos} clientes={clientes} selected={f.equipoId}
          onSelect={id=>{ set("equipoId",id); const eq=equipos.find(e=>e.id===id); if(eq){ set("clienteId",eq.clienteId); if(!f.horometro) set("horometro",eq.horometro||""); } }}/>
      </Field>
      <Field label="Cliente" half>
        <Sel value={f.clienteId||""} onChange={e=>set("clienteId",Number(e.target.value))} options={[{v:"",l:"— Seleccionar —"},...clientesOrdenados.map(c=>({v:c.id,l:c.nombre}))]}/>
      </Field>
      <Field label="Técnico asignado" half>
        <Sel value={f.tecnicoId||""} onChange={e=>set("tecnicoId",Number(e.target.value))} options={[{v:"",l:"— Sin asignar —"},...tecnicos.map(u=>({v:u.id,l:`${u.nombre} (${ROLES[u.rol]})`}))]}/>
      </Field>
      <Field label="Prioridad" half>
        <Sel value={f.prioridad} onChange={e=>set("prioridad",e.target.value)} options={PRIORIDADES.map(p=>({v:p.id,l:p.label}))}/>
      </Field>
      <Field label="Tipo de mantenimiento" half>
        <Sel value={f.tipoMantenimiento||"correctivo"} onChange={e=>set("tipoMantenimiento",e.target.value)} options={TIPOS_MANT.map(t=>({v:t.id,l:t.label}))}/>
      </Field>
      <Field label="Horómetro actual (h)" half>
        <Input value={f.horometro||""} onChange={e=>set("horometro",e.target.value)} type="number" placeholder="Opcional"/>
      </Field>
      <Field label="Descripción / detalles">
        <Input value={f.descripcion} onChange={e=>set("descripcion",e.target.value)} textarea placeholder="Describe detalladamente el trabajo a realizar, síntomas, observaciones..."/>
      </Field>
      <div style={{ display:"flex", gap:10, width:"100%", marginTop:4 }}>
        <Btn onClick={()=>{ if(!f.titulo.trim()){alert("Escribe un título.");return;} onSave({...f, tipoMantenimiento:f.tipoMantenimiento||"correctivo"}); }}>Guardar OT</Btn>
        <Btn variant="secondary" onClick={onCancel}>Cancelar</Btn>
      </div>
    </div>
  );
}

// ── DETALLE OT ────────────────────────────────────────────────────────────────
function OTDetalle({ ot, onClose }) {
  const { equipos, setEquipos, clientes, usuarios, ordenesTrabajos, setOrdenesTrabajo, user, addLog, notificaciones, setNotificaciones, marcarVistoOT } = useApp();
  const [editando,      setEditando]      = useState(false);
  const [nuevoComentario, setNuevoComentario] = useState("");
  const esAdmin = user.rol==="admin";
  const eq  = equipos.find(e=>e.id===ot.equipoId);
  const cli = clientes.find(c=>c.id===ot.clienteId);
  const tec = usuarios.find(u=>u.id===ot.tecnicoId);
  const creador = usuarios.find(u=>u.id===ot.creadoPor);
  const pri = PRIORIDADES.find(p=>p.id===ot.prioridad);
  const comentarios = ot.comentarios||[];

  useEffect(()=>{ marcarVistoOT(ot.id); }, [ot.id]);

  function agregarComentario() {
    if (!nuevoComentario.trim()) return;
    const nuevo = { id:uid(), texto:nuevoComentario, autor:user.nombre, fecha:new Date().toISOString() };
    const actualizada = {...ot, comentarios:[...comentarios, nuevo]};
    setOrdenesTrabajo(ordenesTrabajos.map(o=>o.id===ot.id?actualizada:o));
    addLog(`Comentario en OT "${ot.titulo}"`);
    // notificar admin si es técnico
    if (user.rol==="tecnico") {
      const admins=usuarios.filter(u=>u.rol==="admin");
      const nn={...notificaciones};
      admins.forEach(a=>{nn[a.id]=[...(nn[a.id]||[]),{id:uid(),tipo:"comentario",referenciaId:ot.id,visto:false,fecha:new Date().toISOString(),texto:`Nuevo comentario en OT "${ot.titulo}" por ${user.nombre}`}];});
      setNotificaciones(nn);
    }
    setNuevoComentario("");
  }

  function eliminarComentario(comentarioId) {
    if (!window.confirm("¿Eliminar este comentario?")) return;
    const actualizada = {...ot, comentarios: comentarios.filter(c=>c.id!==comentarioId)};
    setOrdenesTrabajo(ordenesTrabajos.map(o=>o.id===ot.id?actualizada:o));
    addLog(`Eliminó un comentario en OT "${ot.titulo}"`);
  }

  function guardarEdicion(data) {
    setOrdenesTrabajo(ordenesTrabajos.map(o=>o.id===ot.id?{...o,...data,comentarios:ot.comentarios}:o));
    if (data.horometro && data.equipoId) {
      setEquipos(equipos.map(e=>e.id===data.equipoId?{...e,horometro:data.horometro}:e));
      addLog(`Actualizó horómetro de equipo a ${data.horometro} h (desde OT "${data.titulo}")`);
    }
    addLog(`Editó OT: ${data.titulo}`);
    setEditando(false);
    onClose();
  }

  function cerrarOT() {
    setOrdenesTrabajo(ordenesTrabajos.map(o=>o.id===ot.id?{...o,estado:"cerrada",fechaCierre:new Date().toISOString()}:o));
    addLog(`Cerró OT: ${ot.titulo}`);
    onClose();
  }

  function eliminarOT() {
    if (!window.confirm(`¿Seguro que querés eliminar la OT "${ot.titulo}"? Esta acción no se puede deshacer.`)) return;
    setOrdenesTrabajo(ordenesTrabajos.filter(o=>o.id!==ot.id));
    addLog(`Eliminó OT: ${ot.titulo}`);
    onClose();
  }

  if (editando) return (
    <div>
      <button onClick={()=>setEditando(false)} style={{ background:"none", border:"none", color:"#f97316", cursor:"pointer", fontFamily:"DM Sans,sans-serif", fontSize:12, fontWeight:600, marginBottom:16 }}>← Volver</button>
      <OTForm data={ot} equipos={equipos} clientes={clientes} usuarios={usuarios} onSave={guardarEdicion} onCancel={()=>setEditando(false)}/>
    </div>
  );

  return (
    <div>
      <div style={{ display:"flex", gap:8, marginBottom:16, flexWrap:"wrap" }}>
        <Badge color={ot.estado==="abierta"?"#f97316":"#22c55e"}>{ot.estado==="abierta"?"Abierta":"Cerrada"}</Badge>
        <Badge color={pri?.color||"#64748b"}>{pri?.label}</Badge>
        <Badge color="#64748b" sm>{diasDesde(ot.fecha)} días abierta</Badge>
      </div>

      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8, marginBottom:16 }}>
        {[["Equipo",eq?`${eq.marca} ${eq.modelo}`:"—"],["Serie",eq?<SerieLink id={eq.id}>{eq.serie}</SerieLink>:"—"],["Cliente",cli?<ClienteLink id={cli.id}/>:"—"],["Técnico",tec?.nombre||"Sin asignar"],["Tipo",TIPOS_MANT.find(t=>t.id===ot.tipoMantenimiento)?.label||"Sin clasificar"],["Horómetro",ot.horometro?`${ot.horometro} h`:"—"],["Creado por",creador?.nombre||"—"],["Abierta",fmtDT(ot.fecha)],["Cerrada",ot.fechaCierre?fmtDT(ot.fechaCierre):"—"]].map(([l,v])=>(
          <div key={l} style={{ padding:"8px 0", borderBottom:"1px solid #1e293b" }}>
            <div style={{ fontFamily:"DM Sans,sans-serif", color:"#64748b", fontSize:11, fontWeight:600, textTransform:"uppercase" }}>{l}</div>
            <div style={{ fontFamily:"DM Sans,sans-serif", color:"#e2e8f0", fontSize:13, marginTop:2 }}>{v}</div>
          </div>
        ))}
      </div>

      {ot.descripcion && <div style={{ marginBottom:16, padding:"12px", background:"#070d1a", borderRadius:8, fontFamily:"DM Sans,sans-serif", color:"#94a3b8", fontSize:13, lineHeight:1.6 }}>{ot.descripcion}</div>}

      {esAdmin && <div style={{ display:"flex", gap:8, marginBottom:20, flexWrap:"wrap" }}>
        {ot.estado==="abierta" && <Btn variant="secondary" sm onClick={()=>setEditando(true)}>✏️ Editar</Btn>}
        {ot.estado==="abierta" && <Btn variant="success"   sm onClick={cerrarOT}>✅ Cerrar OT</Btn>}
        <Btn variant="danger" sm onClick={eliminarOT}>🗑 Eliminar OT</Btn>
      </div>}

      {/* Comentarios */}
      <div style={{ borderTop:"1px solid #1e293b", paddingTop:16 }}>
        <SecLabel>Comentarios y seguimiento ({comentarios.length})</SecLabel>
        {comentarios.length===0 && <div style={{ fontFamily:"DM Sans,sans-serif", color:"#475569", fontSize:13, marginBottom:12 }}>Sin comentarios aún.</div>}
        {comentarios.map(c=>(
          <div key={c.id} style={{ marginBottom:10, padding:"10px 12px", background:"#070d1a", borderRadius:8, borderLeft:"3px solid #f97316" }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", gap:8, marginBottom:4 }}>
              <div style={{ fontFamily:"DM Sans,sans-serif", fontWeight:600, color:"#f97316", fontSize:11 }}>{c.autor} · {fmtDT(c.fecha)}</div>
              {(esAdmin || c.autor===user.nombre) && <button onClick={()=>eliminarComentario(c.id)} style={{ background:"none", border:"none", color:"#ef4444", cursor:"pointer", fontSize:13, padding:0, flexShrink:0 }}>🗑</button>}
            </div>
            <div style={{ fontFamily:"DM Sans,sans-serif", color:"#e2e8f0", fontSize:13, lineHeight:1.6 }}>{c.texto}</div>
          </div>
        ))}
        {ot.estado==="abierta" && <div style={{ display:"flex", gap:8, marginTop:12 }}>
          <input style={{...iS,flex:1}} value={nuevoComentario} onChange={e=>setNuevoComentario(e.target.value)} placeholder="Agregar comentario..." onKeyDown={e=>e.key==="Enter"&&!e.shiftKey&&agregarComentario()}/>
          <MicBtn onTexto={t=>setNuevoComentario(c=>(c?c.trimEnd()+" ":"")+t)}/>
          <Btn sm onClick={agregarComentario}>Enviar</Btn>
        </div>}
      </div>
    </div>
  );
}

// ── DASHBOARD 16:9 ────────────────────────────────────────────────────────────
function Dashboard({ setModulo }) {
  const { equipos, clientes, ordenesTrabajos, setOrdenesTrabajo, estadosEquipo, user, etiquetasCliente, vistos, marcarVistoOT, usuarios } = useApp();
  const [verOT,       setVerOT]       = useState(null);
  const [columnaHover, setColumnaHover] = useState(null);
  const [autoScroll,  setAutoScroll]  = useState(false);
  const scrollRef   = useRef(null);
  const timerRef    = useRef(null);
  const scrollTimer = useRef(null);

  const otAbiertas = ordenesTrabajos.filter(o=>o.estado==="abierta");
  const porFechaDesc = (a,b)=>new Date(b.fecha)-new Date(a.fecha);
  const otRecientes  = otAbiertas.filter(o=>diasDesde(o.fecha)<7).sort(porFechaDesc);
  const otMasDe7    = otAbiertas.filter(o=>diasDesde(o.fecha)>=7 && diasDesde(o.fecha)<30).sort(porFechaDesc);
  const otMasDeUnMes = otAbiertas.filter(o=>diasDesde(o.fecha)>=30).sort(porFechaDesc);

  const totalEq      = equipos.length;
  const operativos   = equipos.filter(e=>e.estado==="operativo").length;
  const inoperativos = equipos.filter(e=>e.estado!=="operativo").length;

  // Operatividad de clientes de alquiler
  const clientesAlquiler = clientes.filter(c=>c.etiqueta==="Alquiler");
  const opClientes = clientesAlquiler.map(c=>{
    const eqsCliente = equipos.filter(e=>e.clienteId===c.id && e.tipo!=="Batería" && e.tipo!=="Cargador");
    if (!eqsCliente.length) return { ...c, pct:100 };
    const diaCorte = Math.min(31, Math.max(1, c.diaCorteMes || 1));
    const hoy = new Date();
    let mesN = hoy.getMonth()+1, anio = hoy.getFullYear();
    if (hoy.getDate() < diaCorte) { mesN -= 1; if (mesN===0) { mesN=12; anio-=1; } }
    const inicioMes = new Date(anio, mesN-1, diaCorte, 0,0,0,0);
    const finMes = new Date(anio, mesN, diaCorte, 0,0,0,0);
    const finEfectivo = hoy<finMes ? hoy : finMes;
    const diasTranscurridos = Math.max(0.0001, (finEfectivo-inicioMes)/86400000);
    let totalPct = 0;
    eqsCliente.forEach(eq=>{
      const ingreso = eq.fechaIngreso ? new Date(eq.fechaIngreso) : inicioMes;
      const inicioEq = ingreso > inicioMes ? ingreso : inicioMes;
      const diasTranscurridosEq = Math.max(0.0001, (finEfectivo-inicioEq)/86400000);
      const { diasInoperativo } = reconstruirDiasEstado(eq.historialEstado, eq.estado, inicioEq, finEfectivo);
      const diasInop = Math.min(diasInoperativo, diasTranscurridosEq);
      totalPct += Math.max(0, ((diasTranscurridosEq-diasInop)/diasTranscurridosEq)*100);
    });
    return { ...c, pct: Math.round(totalPct/eqsCliente.length) };
  }).sort((a,b)=>b.pct-a.pct);

  // Auto-scroll tras 30s de inactividad
  useEffect(()=>{
    const reset=()=>{ setAutoScroll(false); clearTimeout(timerRef.current); timerRef.current=setTimeout(()=>setAutoScroll(true),30000); };
    window.addEventListener("mousemove",reset); window.addEventListener("keydown",reset); window.addEventListener("touchstart",reset);
    reset();
    return ()=>{ window.removeEventListener("mousemove",reset); window.removeEventListener("keydown",reset); window.removeEventListener("touchstart",reset); clearTimeout(timerRef.current); };
  },[]);

  useEffect(()=>{
    if (!autoScroll||!scrollRef.current) return;
    scrollTimer.current=setInterval(()=>{ if(scrollRef.current){ scrollRef.current.scrollTop+=1; if(scrollRef.current.scrollTop+scrollRef.current.clientHeight>=scrollRef.current.scrollHeight) scrollRef.current.scrollTop=0; }},30);
    return ()=>clearInterval(scrollTimer.current);
  },[autoScroll]);

  const OTCard=({ot,accentColor})=>{
    const eq=equipos.find(e=>e.id===ot.equipoId);
    const cli=clientes.find(c=>c.id===ot.clienteId);
    const tec=useApp().usuarios.find(u=>u.id===ot.tecnicoId);
    const creador=usuarios.find(u=>u.id===ot.creadoPor);
    const pri=PRIORIDADES.find(p=>p.id===ot.prioridad);
    const dias=diasDesde(ot.fecha);
    const esNuevo = !vistos[user.id]?.ordenes?.[ot.id];
    return (
      <div onClick={()=>{marcarVistoOT(ot.id);setVerOT(ot);}} style={{ background:"#0d1525", border:`1px solid ${accentColor}44`, borderLeft:`4px solid ${accentColor}`, borderRadius:12, padding:"14px 16px", cursor:"pointer", marginBottom:10, transition:"all 0.15s", position:"relative" }}
        onMouseEnter={el=>el.currentTarget.style.background="#111827"} onMouseLeave={el=>el.currentTarget.style.background="#0d1525"}>
        {esNuevo&&<span title="Nuevo" style={{position:"absolute",top:10,right:10,width:9,height:9,borderRadius:"50%",background:"#ef4444",boxShadow:"0 0 0 3px #ef444433"}}/>}
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:8 }}>
          <div style={{ fontFamily:"Syne,sans-serif", fontWeight:700, color:"#f1f5f9", fontSize:14, flex:1, marginRight:8 }}>{ot.titulo}</div>
          <Badge color={pri?.color||"#64748b"} sm>{pri?.label}</Badge>
        </div>
        {(cli||eq)&&<div style={{ display:"flex", flexWrap:"wrap", gap:"4px 14px", alignItems:"center", marginBottom:8, padding:"6px 10px", background:"#070d1a", borderRadius:8 }}>
          {cli&&<span style={{ fontFamily:"Syne,sans-serif", fontWeight:800, color:"#f1f5f9", fontSize:15 }}>👤 {cli.nombre}</span>}
          {eq&&<span style={{ fontFamily:"Syne,sans-serif", fontWeight:800, color:"#f97316", fontSize:15 }}>🔧 <SerieLink id={eq.id}>{eq.serie}</SerieLink></span>}
        </div>}
        <div style={{ fontFamily:"DM Sans,sans-serif", color:"#64748b", fontSize:12, display:"flex", flexWrap:"wrap", gap:"2px 10px" }}>
          {eq&&<span>{eq.marca} {eq.modelo}</span>}
          {tec&&<span>🛠 {tec.nombre}</span>}
          {creador&&<span>✍️ {creador.nombre}</span>}
          {ot.horometro&&<span>⏱ {ot.horometro} h</span>}
          <span style={{color:accentColor}}>📅 {fmt(ot.fecha)} · hace {dias} día{dias!==1?"s":""}</span>
        </div>
        {ot.descripcion&&<div style={{ fontFamily:"DM Sans,sans-serif", color:"#e2e8f0", fontSize:12, marginTop:8 }}>{ot.descripcion.substring(0,80)}{ot.descripcion.length>80?"…":""}</div>}
      </div>
    );
  };

  const ColHeader=({label,count,color})=>(
    <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:14, paddingBottom:10, borderBottom:`2px solid ${color}` }}>
      <div style={{ width:10, height:10, borderRadius:"50%", background:color, flexShrink:0 }}/>
      <span style={{ fontFamily:"Syne,sans-serif", fontWeight:800, color, fontSize:14, textTransform:"uppercase", letterSpacing:"0.06em" }}>{label}</span>
      <span style={{ background:color+"22", color, border:`1px solid ${color}44`, borderRadius:20, padding:"1px 10px", fontSize:12, fontWeight:700, marginLeft:"auto" }}>{count}</span>
    </div>
  );

  const otVer = verOT ? ordenesTrabajos.find(o=>o.id===verOT.id) : null;

  return (
    <div style={{ height:"100%", display:"flex", flexDirection:"column" }}>
      {/* HEADER BAR */}
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:16, flexShrink:0 }}>
        <div>
          <h1 style={{ fontFamily:"Syne,sans-serif", fontSize:20, fontWeight:800, color:"#f1f5f9", margin:0 }}>Dashboard — Órdenes Pendientes</h1>
          <p style={{ fontFamily:"DM Sans,sans-serif", fontSize:12, color:"#64748b", margin:"2px 0 0" }}>
            {otAbiertas.length} OT abiertas · {autoScroll&&<span style={{color:"#f97316"}}>▶ Auto-scroll activo</span>}
          </p>
        </div>
        <div style={{ display:"flex", gap:10, alignItems:"center" }}>
          {/* Mini panel equipos */}
          <div style={{ background:"#0d1525", border:"1px solid #1e293b", borderRadius:10, padding:"8px 14px", display:"flex", gap:16 }}>
            <div style={{ textAlign:"center" }}>
              <div style={{ fontFamily:"Syne,sans-serif", fontWeight:800, fontSize:20, color:"#3b82f6" }}>{totalEq}</div>
              <div style={{ fontFamily:"DM Sans,sans-serif", fontSize:10, color:"#64748b", textTransform:"uppercase" }}>Total</div>
            </div>
            <div style={{ textAlign:"center" }}>
              <div style={{ fontFamily:"Syne,sans-serif", fontWeight:800, fontSize:20, color:"#22c55e" }}>{operativos}</div>
              <div style={{ fontFamily:"DM Sans,sans-serif", fontSize:10, color:"#64748b", textTransform:"uppercase" }}>Operativos</div>
            </div>
            <div style={{ textAlign:"center" }}>
              <div style={{ fontFamily:"Syne,sans-serif", fontWeight:800, fontSize:20, color:"#ef4444" }}>{inoperativos}</div>
              <div style={{ fontFamily:"DM Sans,sans-serif", fontSize:10, color:"#64748b", textTransform:"uppercase" }}>Inoperativos</div>
            </div>
          </div>
        </div>
      </div>

      {/* Operatividad de clientes de alquiler: franja horizontal, se ven todos */}
      {opClientes.length>0&&<div style={{ marginBottom:16, flexShrink:0 }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:8 }}>
          <span style={{ fontFamily:"DM Sans,sans-serif", fontSize:11, color:"#f97316", fontWeight:700, textTransform:"uppercase" }}>Operatividad (clientes de alquiler)</span>
          <button onClick={()=>setModulo("operatividad")} style={{ background:"none", border:"none", color:"#64748b", cursor:"pointer", fontSize:11, fontFamily:"DM Sans,sans-serif" }}>Ver todo →</button>
        </div>
        <div style={{ display:"flex", gap:10, overflowX:"auto", paddingBottom:4 }}>
          {opClientes.map(c=>(
            <div key={c.id} onClick={()=>setModulo("operatividad")} style={{ background:"#0d1525", border:"1px solid #1e293b", borderRadius:10, padding:"8px 14px", cursor:"pointer", flexShrink:0, minWidth:140 }}>
              <div style={{ fontFamily:"DM Sans,sans-serif", fontSize:12, color:"#e2e8f0", fontWeight:600, whiteSpace:"nowrap", marginBottom:4 }}>{c.nombre}</div>
              <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                <div style={{ background:"#1e293b", borderRadius:6, height:6, width:60, overflow:"hidden" }}>
                  <div style={{ background:c.pct>=90?"#22c55e":c.pct>=70?"#f59e0b":"#ef4444", height:"100%", width:`${c.pct}%`, borderRadius:6 }}/>
                </div>
                <span style={{ fontFamily:"Syne,sans-serif", fontSize:14, fontWeight:800, color:c.pct>=90?"#22c55e":c.pct>=70?"#f59e0b":"#ef4444" }}>{c.pct}%</span>
              </div>
            </div>
          ))}
        </div>
      </div>}

      {/* COLUMNAS OT */}
      <div ref={scrollRef} style={{ display:"grid", gridTemplateColumns:`${columnaHover===null?"1fr":columnaHover==="recientes"?"2.6fr":"0.7fr"} ${columnaHover===null?"1fr":columnaHover==="masDe7"?"2.6fr":"0.7fr"} ${columnaHover===null?"1fr":columnaHover==="masDeUnMes"?"2.6fr":"0.7fr"}`, gap:16, flex:1, overflowY:"auto", paddingBottom:8, transition:"grid-template-columns 0.25s ease" }}>
        {/* Recientes < 7 dias */}
        <div onMouseEnter={()=>setColumnaHover("recientes")} onMouseLeave={()=>setColumnaHover(null)}>
          <ColHeader label="Recientes" count={otRecientes.length} color="#22c55e"/>
          {otRecientes.length===0&&<div style={{ fontFamily:"DM Sans,sans-serif", color:"#334155", fontSize:13, textAlign:"center", padding:"20px 0" }}>Sin OT recientes</div>}
          {otRecientes.map(ot=><OTCard key={ot.id} ot={ot} accentColor="#22c55e"/>)}
        </div>
        {/* Mas de 7 dias */}
        <div onMouseEnter={()=>setColumnaHover("masDe7")} onMouseLeave={()=>setColumnaHover(null)}>
          <ColHeader label="Mas de 7 dias" count={otMasDe7.length} color="#f59e0b"/>
          {otMasDe7.length===0&&<div style={{ fontFamily:"DM Sans,sans-serif", color:"#334155", fontSize:13, textAlign:"center", padding:"20px 0" }}>Sin OT en este rango</div>}
          {otMasDe7.map(ot=><OTCard key={ot.id} ot={ot} accentColor="#f59e0b"/>)}
        </div>
        {/* Mas de 1 mes */}
        <div onMouseEnter={()=>setColumnaHover("masDeUnMes")} onMouseLeave={()=>setColumnaHover(null)}>
          <ColHeader label="Mas de 1 mes" count={otMasDeUnMes.length} color="#ef4444"/>
          {otMasDeUnMes.length===0&&<div style={{ fontFamily:"DM Sans,sans-serif", color:"#334155", fontSize:13, textAlign:"center", padding:"20px 0" }}>Sin OT en este rango</div>}
          {otMasDeUnMes.map(ot=><OTCard key={ot.id} ot={ot} accentColor="#ef4444"/>)}
        </div>
      </div>

      {verOT&&otVer&&<Modal title={otVer.titulo} onClose={()=>setVerOT(null)} wide>
        <OTDetalle ot={otVer} onClose={()=>setVerOT(null)}/>
      </Modal>}
    </div>
  );
}

// ── ÓRDENES DE TRABAJO ────────────────────────────────────────────────────────
function OrdenesTrabajo({ setModulo }) {
  const { ordenesTrabajos, setOrdenesTrabajo, equipos, setEquipos, clientes, usuarios, user, addLog, notificaciones, setNotificaciones, vistos, marcarVistoOT } = useApp();
  const [form,         setForm]         = useState(null);
  const [verOT,        setVerOT]        = useState(null);
  const [filtroEstado, setFiltroEstado] = useState("abiertas");
  const [filtroTec,    setFiltroTec]    = useState("todos");
  const [filtroMes,    setFiltroMes]    = useState("todos");
  const esAdmin = user.rol==="admin";
  const tecnicos = usuarios.filter(u=>u.activo);
  const meses = [...new Set(ordenesTrabajos.map(o=>o.fecha?.substring(0,7)))].sort().reverse();

  const misFiltro = user.rol==="tecnico" ? ordenesTrabajos.filter(o=>o.tecnicoId===user.id) : ordenesTrabajos;
  const filtradas = misFiltro.filter(o=>{
    if(filtroEstado==="abiertas"&&o.estado!=="abierta") return false;
    if(filtroEstado==="cerradas"&&o.estado!=="cerrada") return false;
    if(filtroTec!=="todos"&&String(o.tecnicoId)!==filtroTec) return false;
    if(filtroMes!=="todos"&&!o.fecha?.startsWith(filtroMes)) return false;
    return true;
  }).sort((a,b)=>new Date(b.fecha)-new Date(a.fecha));

  function guardar(data) {
    const nueva={...data,id:uid(),estado:"abierta",fecha:new Date().toISOString(),fechaCierre:null,comentarios:[],creadoPor:user.id};
    setOrdenesTrabajo([...ordenesTrabajos,nueva]);
    addLog(`Creó OT: ${data.titulo}`);
    if(data.horometro && data.equipoId){
      setEquipos(equipos.map(e=>e.id===data.equipoId?{...e,horometro:data.horometro}:e));
    }
    if(data.tecnicoId){
      const nn={...notificaciones};
      nn[data.tecnicoId]=[...(nn[data.tecnicoId]||[]),{id:uid(),tipo:"ot_asignada",referenciaId:nueva.id,visto:false,fecha:new Date().toISOString(),texto:`Se te asignó una OT: ${data.titulo}`}];
      setNotificaciones(nn);
    }
    setForm(null);
  }

  function marcarVista(otId){
    const nn={...notificaciones};
    nn[user.id]=(nn[user.id]||[]).map(n=>n.referenciaId===otId?{...n,visto:true}:n);
    setNotificaciones(nn);
  }

  const otVer=verOT?ordenesTrabajos.find(o=>o.id===verOT):null;
  const notifCount=(notificaciones[user.id]||[]).filter(n=>!n.visto).length;

  return (
    <div>
      <PageHeader title="Órdenes de Trabajo" sub={`${ordenesTrabajos.filter(o=>o.estado==="abierta").length} abiertas`} onBack={()=>setModulo("dashboard")} action={esAdmin&&<Btn onClick={()=>setForm({titulo:"",descripcion:"",equipoId:null,clienteId:"",tecnicoId:"",prioridad:"media",tipoMantenimiento:"correctivo",horometro:""})}>+ Nueva OT</Btn>}/>

      <Card style={{marginBottom:20,padding:"14px 16px"}}>
        <div style={{display:"flex",flexWrap:"wrap",gap:14,alignItems:"center"}}>
          <div style={{display:"flex",gap:6,alignItems:"center",flexWrap:"wrap"}}>
            <span style={{fontFamily:"DM Sans,sans-serif",fontSize:11,color:"#64748b",fontWeight:600,textTransform:"uppercase"}}>Estado:</span>
            {[{v:"todas",l:"Todas"},{v:"abiertas",l:"Abiertas"},{v:"cerradas",l:"Cerradas"}].map(f=>(
              <button key={f.v} onClick={()=>setFiltroEstado(f.v)} style={{padding:"4px 12px",borderRadius:20,border:`1px solid ${filtroEstado===f.v?"#f97316":"#1e293b"}`,background:filtroEstado===f.v?"#f9731622":"transparent",color:filtroEstado===f.v?"#f97316":"#64748b",cursor:"pointer",fontSize:12,fontFamily:"DM Sans,sans-serif",fontWeight:600}}>{f.l}</button>
            ))}
          </div>
          {esAdmin&&<div style={{display:"flex",gap:6,alignItems:"center"}}>
            <span style={{fontFamily:"DM Sans,sans-serif",fontSize:11,color:"#64748b",fontWeight:600,textTransform:"uppercase"}}>Técnico:</span>
            <select style={{...iS,width:"auto",padding:"4px 10px",fontSize:12}} value={filtroTec} onChange={e=>setFiltroTec(e.target.value)}>
              <option value="todos">Todos</option>
              {tecnicos.map(u=><option key={u.id} value={String(u.id)}>{u.nombre}</option>)}
            </select>
          </div>}
          <div style={{display:"flex",gap:6,alignItems:"center"}}>
            <span style={{fontFamily:"DM Sans,sans-serif",fontSize:11,color:"#64748b",fontWeight:600,textTransform:"uppercase"}}>Mes:</span>
            <select style={{...iS,width:"auto",padding:"4px 10px",fontSize:12}} value={filtroMes} onChange={e=>setFiltroMes(e.target.value)}>
              <option value="todos">Todos</option>
              {meses.map(m=><option key={m} value={m}>{m}</option>)}
            </select>
          </div>
        </div>
      </Card>

      <div style={{display:"flex",flexDirection:"column",gap:10}}>
        {filtradas.map(ot=>{
          const eq=equipos.find(e=>e.id===ot.equipoId);
          const tec=usuarios.find(u=>u.id===ot.tecnicoId);
          const cli=clientes.find(c=>c.id===ot.clienteId);
          const pri=PRIORIDADES.find(p=>p.id===ot.prioridad);
          const dias=diasDesde(ot.fecha);
          const notifNoVista=(notificaciones[user.id]||[]).some(n=>n.referenciaId===ot.id&&!n.visto);
          const creador=usuarios.find(u=>u.id===ot.creadoPor);
          const esNuevo = !vistos[user.id]?.ordenes?.[ot.id];
          return <Card key={ot.id} style={{cursor:"pointer",borderLeft:`4px solid ${pri?.color||"#f97316"}`,position:"relative"}} onClick={()=>{setVerOT(ot.id);marcarVista(ot.id);marcarVistoOT(ot.id);}}>
            {esNuevo&&<span title="Nuevo" style={{position:"absolute",top:10,right:10,width:9,height:9,borderRadius:"50%",background:"#ef4444",boxShadow:"0 0 0 3px #ef444433"}}/>}
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
              <div style={{flex:1}}>
                <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:4,flexWrap:"wrap"}}>
                  <span style={{fontFamily:"Syne,sans-serif",fontWeight:700,color:"#f1f5f9",fontSize:14}}>{ot.titulo}</span>
                  {notifNoVista&&<Dot/>}
                  <Badge color={ot.estado==="abierta"?"#f97316":"#22c55e"} sm>{ot.estado==="abierta"?"Abierta":"Cerrada"}</Badge>
                  <Badge color={pri?.color||"#64748b"} sm>{pri?.label}</Badge>
                  {ot.tipoMantenimiento&&<Badge color={TIPOS_MANT.find(t=>t.id===ot.tipoMantenimiento)?.color||"#64748b"} sm>{TIPOS_MANT.find(t=>t.id===ot.tipoMantenimiento)?.label}</Badge>}
                  <Badge color={dias>=30?"#ef4444":dias>=7?"#f59e0b":"#22c55e"} sm>{dias}d</Badge>
                </div>
                <div style={{fontFamily:"DM Sans,sans-serif",color:"#64748b",fontSize:12,display:"flex",flexWrap:"wrap",gap:"3px 12px"}}>
                  {eq&&<span>🔧 {eq.marca} {eq.modelo} — <SerieLink id={eq.id}>{eq.serie}</SerieLink></span>}
                  {cli&&<span>👤 {cli.nombre}</span>}
                  {tec&&<span>🛠 {tec.nombre}</span>}
                  {creador&&<span>✍️ {creador.nombre}</span>}
                  {ot.horometro&&<span>⏱ {ot.horometro} h</span>}
                  <span>📅 {fmt(ot.fecha)}</span>
                  <span>💬 {(ot.comentarios||[]).length} comentarios</span>
                </div>
              </div>
              <span style={{color:"#475569",fontSize:18,marginLeft:10}}>›</span>
            </div>
          </Card>;
        })}
        {filtradas.length===0&&<EmptyState msg="No hay órdenes de trabajo con estos filtros."/>}
      </div>

      {form&&<Modal title="Nueva Orden de Trabajo" onClose={()=>setForm(null)} wide><OTForm data={form} equipos={equipos} clientes={clientes} usuarios={usuarios} onSave={guardar} onCancel={()=>setForm(null)}/></Modal>}
      {otVer&&<Modal title={otVer.titulo} onClose={()=>setVerOT(null)} wide><OTDetalle ot={otVer} onClose={()=>setVerOT(null)}/></Modal>}
    </div>
  );
}

// ── EQUIPOS ───────────────────────────────────────────────────────────────────
function Equipos({ setModulo }) {
  const { equipos, setEquipos, clientes, estadosEquipo, setEstadosEquipo, tiposEquipo, setTiposEquipo, modelosPorTipo, setModelosPorTipo, marcasPorTipo, setMarcasPorTipo, ubicaciones, setUbicaciones, user, addLog, vistos } = useApp();
  const [perfilId,    setPerfilId]    = useState(null);
  const { navTarget, limpiarNav } = useApp();
  useEffect(()=>{ if(navTarget?.tipo==="equipo"){ setPerfilId(navTarget.id); limpiarNav(); } },[navTarget]);
  const [form,        setForm]        = useState(null);
  const [gestorTipos, setGestorTipos] = useState(false);
  const [gestorMod,   setGestorMod]   = useState(false);
  const [gestorMarca, setGestorMarca] = useState(false);
  const [gestorUbic,  setGestorUbic]  = useState(false);
  const [busqueda,    setBusqueda]    = useState("");
  const [filtroTipo,  setFiltroTipo]  = useState("todos");
  const [filtroEst,   setFiltroEst]   = useState("todos");
  const [filtroModelo,setFiltroModelo]= useState("todos");
  const [filtroMarca, setFiltroMarca] = useState("todos");
  const [filtroUbic,  setFiltroUbic]  = useState("todos");
  const esAdmin = user.rol==="admin";

  const totalEq      = equipos.length;
  const operativos   = equipos.filter(e=>e.estado==="operativo").length;
  const inoperativos = equipos.filter(e=>e.estado!=="operativo").length;

  const desgloseTotal       = tiposEquipo.map(t=>({tipo:t,count:equipos.filter(e=>e.tipo===t).length})).filter(x=>x.count>0);
  const desgloseOperativos  = tiposEquipo.map(t=>({tipo:t,count:equipos.filter(e=>e.tipo===t&&e.estado==="operativo").length})).filter(x=>x.count>0);
  const desgloseInoperativos= tiposEquipo.map(t=>({tipo:t,count:equipos.filter(e=>e.tipo===t&&e.estado!=="operativo").length})).filter(x=>x.count>0);

  if (perfilId) return <PerfilEquipo key={perfilId} equipoId={perfilId} onVolver={()=>setPerfilId(null)} setModulo={setModulo}/>;

  const modelosDelTipo = filtroTipo!=="todos" ? ordenAlfa(modelosPorTipo[filtroTipo]||[]) : [];
  const marcasDelTipo = filtroTipo!=="todos" ? ordenAlfa(marcasPorTipo[filtroTipo]||[]) : [];
  const ubicacionesOrdenadas = ordenAlfa(ubicaciones);

  const filtrados = equipos.filter(eq=>{
    const q=busqueda.toLowerCase();
    const ok=!busqueda||eq.serie?.toLowerCase().includes(q)||eq.marca?.toLowerCase().includes(q)||eq.modelo?.toLowerCase().includes(q)||clientes.find(c=>c.id===eq.clienteId)?.nombre?.toLowerCase().includes(q);
    return ok&&(filtroTipo==="todos"||eq.tipo===filtroTipo)&&(filtroEst==="todos"||eq.estado===filtroEst)&&(filtroModelo==="todos"||eq.modelo===filtroModelo)&&(filtroMarca==="todos"||eq.marca===filtroMarca)&&(filtroUbic==="todos"||eq.ubicacion===filtroUbic);
  });

  function guardar(data) {
    if(data.id){setEquipos(equipos.map(e=>e.id===data.id?{...e,...data}:e));addLog(`Editó equipo: ${data.serie}`);}
    else{setEquipos([...equipos,{...data,id:uid(),historialEstado:[],fechaIngreso:new Date().toISOString().split("T")[0]}]);addLog(`Creó equipo: ${data.serie}`);}
    setForm(null);
  }

  return (
    <div>
      <PageHeader title="Equipos" onBack={()=>setModulo("dashboard")}
        action={<div style={{display:"flex",gap:8}}>
          {esAdmin&&<Btn variant="secondary" onClick={()=>setGestorTipos(true)}>⚙ Tipos</Btn>}
          {esAdmin&&<Btn onClick={()=>setForm({tipo:tiposEquipo[0]||"",marca:"",modelo:"",serie:"",horometro:"",clienteId:"",ubicacion:"",estado:estadosEquipo[0]?.id||"operativo",observaciones:"",esElectrico:false,bateriaAsignadaId:null,cargadorAsignadoId:null,esperandoRepuestos:false})}>+ Nuevo equipo</Btn>}
        </div>}/>

      {/* Contadores */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:12,marginBottom:20}}>
        {[{l:"Total equipos",v:totalEq,c:"#3b82f6",desglose:desgloseTotal},{l:"Operativos",v:operativos,c:"#22c55e",desglose:desgloseOperativos},{l:"Inoperativos",v:inoperativos,c:"#ef4444",desglose:desgloseInoperativos}].map(s=>(
          <Card key={s.l} style={{padding:"14px"}}>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12}}>
              <div style={{textAlign:"center",flexShrink:0}}>
                <div style={{fontFamily:"Syne,sans-serif",fontSize:26,fontWeight:800,color:s.c}}>{s.v}</div>
                <div style={{fontFamily:"DM Sans,sans-serif",fontSize:11,color:"#64748b",textTransform:"uppercase",whiteSpace:"nowrap"}}>{s.l}</div>
              </div>
              {s.desglose.length>0&&<div style={{display:"flex",flexDirection:"column",gap:2,textAlign:"right",overflow:"hidden"}}>
                {s.desglose.map(d=>(
                  <div key={d.tipo} style={{fontFamily:"DM Sans,sans-serif",fontSize:11,color:"#94a3b8",display:"flex",justifyContent:"space-between",gap:8,whiteSpace:"nowrap"}}>
                    <span style={{overflow:"hidden",textOverflow:"ellipsis"}}>{d.tipo}</span><span style={{color:s.c,fontWeight:700}}>{d.count}</span>
                  </div>
                ))}
              </div>}
            </div>
          </Card>
        ))}
      </div>

      <div style={{marginBottom:12}}><Input value={busqueda} onChange={e=>setBusqueda(e.target.value)} placeholder="🔍 Buscar por serie, marca, modelo o cliente..."/></div>

      <div style={{display:"flex",gap:8,marginBottom:10,flexWrap:"wrap"}}>
        {["todos",...tiposEquipo].map(t=>(
          <button key={t} onClick={()=>{setFiltroTipo(t);setFiltroModelo("todos");setFiltroMarca("todos");}}
            style={{padding:"4px 14px",borderRadius:20,border:`1px solid ${filtroTipo===t?"#f97316":"#1e293b"}`,background:filtroTipo===t?"#f9731622":"transparent",color:filtroTipo===t?"#f97316":"#64748b",cursor:"pointer",fontSize:12,fontFamily:"DM Sans,sans-serif",fontWeight:600}}>
            {t==="todos"?"Todos tipos":t}
          </button>
        ))}
      </div>
      <div style={{display:"flex",gap:8,marginBottom:18,flexWrap:"wrap"}}>
        {[{v:"todos",l:"Todos estados"},...estadosEquipo.map(e=>({v:e.id,l:e.label}))].map(f=>(
          <button key={f.v} onClick={()=>setFiltroEst(f.v)}
            style={{padding:"4px 14px",borderRadius:20,border:`1px solid ${filtroEst===f.v?"#8b5cf6":"#1e293b"}`,background:filtroEst===f.v?"#8b5cf622":"transparent",color:filtroEst===f.v?"#8b5cf6":"#64748b",cursor:"pointer",fontSize:12,fontFamily:"DM Sans,sans-serif",fontWeight:600}}>
            {f.l}
          </button>
        ))}
      </div>

      {filtroTipo!=="todos"&&<div style={{marginBottom:18}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
          <span style={{fontFamily:"DM Sans,sans-serif",fontSize:11,color:"#64748b",fontWeight:600,textTransform:"uppercase"}}>Modelos de {filtroTipo}</span>
          {esAdmin&&<button onClick={()=>setGestorMod(true)} style={{background:"none",border:"1px solid #1e293b",borderRadius:6,color:"#64748b",cursor:"pointer",padding:"3px 8px",fontSize:12}}>⚙ Modelos</button>}
        </div>
        <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
          {[{v:"todos",l:"Todos modelos"},...modelosDelTipo.map(m=>({v:m,l:m}))].map(f=>{
            const cant = f.v==="todos" ? equipos.filter(e=>e.tipo===filtroTipo).length : equipos.filter(e=>e.tipo===filtroTipo&&e.modelo===f.v).length;
            return <button key={f.v} onClick={()=>setFiltroModelo(f.v)}
              style={{display:"flex",alignItems:"center",gap:6,padding:"4px 14px",borderRadius:20,border:`1px solid ${filtroModelo===f.v?"#3b82f6":"#1e293b"}`,background:filtroModelo===f.v?"#3b82f622":"transparent",color:filtroModelo===f.v?"#3b82f6":"#64748b",cursor:"pointer",fontSize:12,fontFamily:"DM Sans,sans-serif",fontWeight:600}}>
              {f.l}
              <span style={{background:"#ffffff14",borderRadius:10,padding:"0px 6px",fontSize:10}}>{cant}</span>
            </button>;
          })}
          {modelosDelTipo.length===0&&<span style={{fontFamily:"DM Sans,sans-serif",fontSize:12,color:"#475569"}}>Sin modelos cargados para este tipo todavía.</span>}
        </div>
      </div>}

      {filtroTipo!=="todos"&&<div style={{marginBottom:18}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
          <span style={{fontFamily:"DM Sans,sans-serif",fontSize:11,color:"#64748b",fontWeight:600,textTransform:"uppercase"}}>Marcas de {filtroTipo}</span>
          {esAdmin&&<button onClick={()=>setGestorMarca(true)} style={{background:"none",border:"1px solid #1e293b",borderRadius:6,color:"#64748b",cursor:"pointer",padding:"3px 8px",fontSize:12}}>⚙ Marcas</button>}
        </div>
        <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
          {[{v:"todos",l:"Todas marcas"},...marcasDelTipo.map(m=>({v:m,l:m}))].map(f=>{
            const cant = f.v==="todos" ? equipos.filter(e=>e.tipo===filtroTipo).length : equipos.filter(e=>e.tipo===filtroTipo&&e.marca===f.v).length;
            return <button key={f.v} onClick={()=>setFiltroMarca(f.v)}
              style={{display:"flex",alignItems:"center",gap:6,padding:"4px 14px",borderRadius:20,border:`1px solid ${filtroMarca===f.v?"#3b82f6":"#1e293b"}`,background:filtroMarca===f.v?"#3b82f622":"transparent",color:filtroMarca===f.v?"#3b82f6":"#64748b",cursor:"pointer",fontSize:12,fontFamily:"DM Sans,sans-serif",fontWeight:600}}>
              {f.l}
              <span style={{background:"#ffffff14",borderRadius:10,padding:"0px 6px",fontSize:10}}>{cant}</span>
            </button>;
          })}
          {marcasDelTipo.length===0&&<span style={{fontFamily:"DM Sans,sans-serif",fontSize:12,color:"#475569"}}>Sin marcas cargadas para este tipo todavía.</span>}
        </div>
      </div>}

      <div style={{marginBottom:18}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
          <span style={{fontFamily:"DM Sans,sans-serif",fontSize:11,color:"#64748b",fontWeight:600,textTransform:"uppercase"}}>Ubicaciones</span>
          {esAdmin&&<button onClick={()=>setGestorUbic(true)} style={{background:"none",border:"1px solid #1e293b",borderRadius:6,color:"#64748b",cursor:"pointer",padding:"3px 8px",fontSize:12}}>⚙ Ubicaciones</button>}
        </div>
        <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
          {[{v:"todos",l:"Todas ubicaciones"},...ubicacionesOrdenadas.map(u=>({v:u,l:u}))].map(f=>{
            const cant = f.v==="todos" ? equipos.length : equipos.filter(e=>e.ubicacion===f.v).length;
            return <button key={f.v} onClick={()=>setFiltroUbic(f.v)}
              style={{display:"flex",alignItems:"center",gap:6,padding:"4px 14px",borderRadius:20,border:`1px solid ${filtroUbic===f.v?"#22c55e":"#1e293b"}`,background:filtroUbic===f.v?"#22c55e22":"transparent",color:filtroUbic===f.v?"#22c55e":"#64748b",cursor:"pointer",fontSize:12,fontFamily:"DM Sans,sans-serif",fontWeight:600}}>
              {f.l}
              <span style={{background:"#ffffff14",borderRadius:10,padding:"0px 6px",fontSize:10}}>{cant}</span>
            </button>;
          })}
          {ubicacionesOrdenadas.length===0&&<span style={{fontFamily:"DM Sans,sans-serif",fontSize:12,color:"#475569"}}>Sin ubicaciones cargadas todavía.</span>}
        </div>
      </div>

      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(260px,1fr))",gap:14}}>
        {filtrados.map(eq=>{
          const cli=clientes.find(c=>c.id===eq.clienteId);
          const est=estadosEquipo.find(e=>e.id===eq.estado)||{color:"#64748b",label:eq.estado};
          const esNuevo = !vistos[user.id]?.equipos?.[eq.id];
          return <Card key={eq.id} style={{cursor:"pointer",borderLeft:`4px solid ${est.color}`,position:"relative"}} onClick={()=>setPerfilId(eq.id)}>
            {esNuevo&&<span title="Nuevo" style={{position:"absolute",top:10,right:10,width:9,height:9,borderRadius:"50%",background:"#ef4444",boxShadow:"0 0 0 3px #ef444433"}}/>}
            <div style={{display:"flex",justifyContent:"space-between",marginBottom:6,gap:6,flexWrap:"wrap"}}>
              <span style={{fontFamily:"DM Sans,sans-serif",fontWeight:700,color:"#f97316",fontSize:11,textTransform:"uppercase"}}>{eq.tipo}</span>
              <div style={{display:"flex",gap:6,flexWrap:"wrap",justifyContent:"flex-end"}}>
                <Badge color={est.color} sm>{est.label}</Badge>
                {eq.esperandoRepuestos&&<Badge color="#f59e0b" sm>⏳ Repuestos</Badge>}
              </div>
            </div>
            <div style={{fontFamily:"Syne,sans-serif",fontWeight:700,color:"#f1f5f9",fontSize:15,marginBottom:6}}>{eq.marca} {eq.modelo}</div>
            <div style={{fontFamily:"DM Sans,sans-serif",color:"#64748b",fontSize:12,display:"flex",flexDirection:"column",gap:2}}>
              <div>🔢 <span style={{color:"#e2e8f0",fontWeight:600}}>{eq.serie}</span></div>
              <div>👤 {cli?.nombre||"—"}</div>
              {eq.horometro&&<div>⏱ {eq.horometro} h</div>}
              <div>📍 {eq.ubicacion||"—"}</div>
            </div>
          </Card>;
        })}
        {filtrados.length===0&&<div style={{gridColumn:"1/-1"}}><EmptyState msg="No se encontraron equipos."/></div>}
      </div>

      {form&&<Modal title={form.id?"Editar equipo":"Nuevo equipo"} onClose={()=>setForm(null)} wide>
        <EquipoForm data={form} equipos={equipos} clientes={clientes} tiposEquipo={tiposEquipo} estadosEquipo={estadosEquipo} modelosPorTipo={modelosPorTipo} setModelosPorTipo={setModelosPorTipo} marcasPorTipo={marcasPorTipo} setMarcasPorTipo={setMarcasPorTipo} ubicaciones={ubicaciones} setUbicaciones={setUbicaciones} onSave={guardar} onCancel={()=>setForm(null)}/>
      </Modal>}
      {gestorTipos&&<Modal title="Gestionar tipos de equipo" onClose={()=>setGestorTipos(false)}>
        <GestorLista items={tiposEquipo} setItems={setTiposEquipo} placeholder="Nuevo tipo..." onClose={()=>setGestorTipos(false)}/>
      </Modal>}
      {gestorMod&&<Modal title={`Gestionar modelos de ${filtroTipo}`} onClose={()=>setGestorMod(false)}>
        <GestorLista items={modelosPorTipo[filtroTipo]||[]} setItems={(nuevos)=>setModelosPorTipo(prev=>({...prev,[filtroTipo]:nuevos}))} placeholder="Nuevo modelo..." onClose={()=>setGestorMod(false)} sorted/>
      </Modal>}
      {gestorMarca&&<Modal title={`Gestionar marcas de ${filtroTipo}`} onClose={()=>setGestorMarca(false)}>
        <GestorLista items={marcasPorTipo[filtroTipo]||[]} setItems={(nuevos)=>setMarcasPorTipo(prev=>({...prev,[filtroTipo]:nuevos}))} placeholder="Nueva marca..." onClose={()=>setGestorMarca(false)} sorted/>
      </Modal>}
      {gestorUbic&&<Modal title="Gestionar ubicaciones" onClose={()=>setGestorUbic(false)}>
        <GestorLista items={ubicaciones} setItems={setUbicaciones} placeholder="Nueva ubicación..." onClose={()=>setGestorUbic(false)} sorted/>
      </Modal>}
    </div>
  );
}

function PerfilEquipo({ equipoId, onVolver, setModulo }) {
  const { equipos, setEquipos, clientes, estadosEquipo, setEstadosEquipo, tiposEquipo, modelosPorTipo, setModelosPorTipo, marcasPorTipo, setMarcasPorTipo, ubicaciones, setUbicaciones, ordenesTrabajos, setOrdenesTrabajo, user, addLog, notificaciones, setNotificaciones, usuarios, marcarVistoEquipo } = useApp();
  const [formEditar, setFormEditar] = useState(null);
  const [gestorEst,  setGestorEst]  = useState(false);
  const [formOT,     setFormOT]     = useState(null);
  const [verOT,      setVerOT]      = useState(null);
  const esAdmin = user.rol==="admin";
  const eq = equipos.find(e=>e.id===equipoId);
  useEffect(()=>{ marcarVistoEquipo(equipoId); }, [equipoId]);
  if (!eq) return null;
  const cliente = clientes.find(c=>c.id===eq.clienteId);
  const est = estadosEquipo.find(e=>e.id===eq.estado)||{label:eq.estado,color:"#64748b"};
  const otEq = ordenesTrabajos.filter(o=>o.equipoId===eq.id).sort((a,b)=>new Date(b.fecha)-new Date(a.fecha));

  function cambiarEstado(id){
    const ahora=new Date().toISOString();
    setEquipos(equipos.map(e=>e.id===eq.id?{...e,estado:id,historialEstado:[...(e.historialEstado||[]),{estado:id,fecha:ahora}]}:e));
    addLog(`Estado de ${eq.serie} → ${id}`);
  }

  function toggleEsperaRepuestos(){
    const nuevo = !eq.esperandoRepuestos;
    setEquipos(equipos.map(e=>e.id===eq.id?{...e,esperandoRepuestos:nuevo}:e));
    addLog(`${eq.serie}: ${nuevo?"marcado":"desmarcado"} como esperando repuestos`);
  }

  function eliminarEquipo(){
    if(!window.confirm(`¿Seguro que querés eliminar el equipo ${eq.serie}? Esta acción no se puede deshacer.`)) return;
    setEquipos(equipos.filter(e=>e.id!==eq.id));
    addLog(`Eliminó equipo: ${eq.serie}`);
    onVolver();
  }

  function guardarOT(data){
    const nueva={...data,id:uid(),equipoId:eq.id,clienteId:eq.clienteId,estado:"abierta",fecha:new Date().toISOString(),fechaCierre:null,comentarios:[],creadoPor:user.id};
    setOrdenesTrabajo([...ordenesTrabajos,nueva]);
    addLog(`Creó OT en ${eq.serie}: ${data.titulo}`);
    if(data.horometro){
      setEquipos(equipos.map(e=>e.id===eq.id?{...e,horometro:data.horometro}:e));
    }
    if(data.tecnicoId){const nn={...notificaciones};nn[data.tecnicoId]=[...(nn[data.tecnicoId]||[]),{id:uid(),tipo:"ot_asignada",referenciaId:nueva.id,visto:false,fecha:new Date().toISOString(),texto:`OT asignada: ${data.titulo}`}];setNotificaciones(nn);}
    setFormOT(null);
  }

  const otVer=verOT?ordenesTrabajos.find(o=>o.id===verOT):null;

  return <div>
    <button onClick={onVolver} style={{background:"none",border:"none",color:"#f97316",cursor:"pointer",fontFamily:"DM Sans,sans-serif",fontSize:12,fontWeight:600,marginBottom:16,padding:0}}>← Volver a equipos</button>
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:20}}>
      <div>
        <div style={{fontFamily:"Syne,sans-serif",fontWeight:800,fontSize:22,color:"#f1f5f9"}}>{eq.marca} {eq.modelo}</div>
        <div style={{fontFamily:"DM Sans,sans-serif",color:"#64748b",fontSize:13,marginTop:2}}>{eq.tipo} · Serie: <span style={{color:"#f97316",fontWeight:700}}>{eq.serie}</span></div>
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:8,alignItems:"flex-end"}}>
        <div style={{display:"flex",gap:6,flexWrap:"wrap",justifyContent:"flex-end"}}>
          <Badge color={est.color}>{est.label}</Badge>
          {eq.esperandoRepuestos&&<Badge color="#f59e0b">⏳ Esperando repuestos</Badge>}
        </div>
        <div style={{display:"flex",gap:6}}>
          {esAdmin&&<Btn variant="secondary" sm onClick={()=>setFormEditar({...eq})}>✏️ Editar</Btn>}
          {esAdmin&&<Btn variant="danger" sm onClick={eliminarEquipo}>🗑 Eliminar</Btn>}
        </div>
      </div>
    </div>

    <Card style={{marginBottom:16}}>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
        {[["Tipo",eq.tipo],["Marca",eq.marca],["Modelo",eq.modelo],["Serie",eq.serie],["Horómetro",eq.horometro?`${eq.horometro} h`:"—"],["Cliente",cliente?<ClienteLink id={cliente.id} style={{color:"#f97316",fontWeight:700}}/>:"—"],["Ubicación",eq.ubicacion||"—"],["Ingreso",fmt(eq.fechaIngreso)]].map(([l,v])=>(
          <div key={l} style={{padding:"8px 0",borderBottom:"1px solid #1e293b"}}>
            <div style={{fontFamily:"DM Sans,sans-serif",color:"#64748b",fontSize:11,fontWeight:600,textTransform:"uppercase"}}>{l}</div>
            <div style={{fontFamily:"DM Sans,sans-serif",color:"#e2e8f0",fontSize:13,marginTop:2}}>{v}</div>
          </div>
        ))}
      </div>
      {eq.observaciones&&<div style={{marginTop:12,padding:10,background:"#070d1a",borderRadius:8,fontFamily:"DM Sans,sans-serif",color:"#94a3b8",fontSize:13}}>{eq.observaciones}</div>}
    </Card>

    {(eq.tipo==="Montacargas"&&eq.esElectrico&&(eq.bateriaAsignadaId||eq.cargadorAsignadoId))&&<Card style={{marginBottom:16}}>
      <SecLabel>Componentes asignados</SecLabel>
      <div style={{display:"flex",flexDirection:"column",gap:8,marginTop:10}}>
        {eq.bateriaAsignadaId&&(()=>{const b=equipos.find(x=>x.id===eq.bateriaAsignadaId);return b?<div style={{fontFamily:"DM Sans,sans-serif",fontSize:13,color:"#e2e8f0"}}>🔋 Batería: {b.marca} {b.modelo} — Serie: <span style={{color:"#f97316",fontWeight:700}}><SerieLink id={b.id}>{b.serie}</SerieLink></span></div>:null;})()}
        {eq.cargadorAsignadoId&&(()=>{const c=equipos.find(x=>x.id===eq.cargadorAsignadoId);return c?<div style={{fontFamily:"DM Sans,sans-serif",fontSize:13,color:"#e2e8f0"}}>🔌 Cargador: {c.marca} {c.modelo} — Serie: <span style={{color:"#f97316",fontWeight:700}}><SerieLink id={c.id}>{c.serie}</SerieLink></span></div>:null;})()}
      </div>
    </Card>}
    {(eq.tipo==="Batería"||eq.tipo==="Cargador")&&(()=>{
      const m=equipos.find(x=>x.tipo==="Montacargas"&&x.esElectrico&&(x.bateriaAsignadaId===eq.id||x.cargadorAsignadoId===eq.id));
      return m?<Card style={{marginBottom:16}}>
        <SecLabel>Asignado a</SecLabel>
        <div style={{fontFamily:"DM Sans,sans-serif",fontSize:13,color:"#e2e8f0",marginTop:10}}>🏗 Montacargas: {m.marca} {m.modelo} — Serie: <span style={{color:"#f97316",fontWeight:700}}><SerieLink id={m.id}>{m.serie}</SerieLink></span></div>
      </Card>:null;
    })()}

    {(()=>{
      const desde = eq.fechaIngreso ? new Date(eq.fechaIngreso) : (eq.historialEstado&&eq.historialEstado.length ? new Date(eq.historialEstado[0].fecha) : new Date());
      const { diasOperativo, diasInoperativo } = reconstruirDiasEstado(eq.historialEstado, eq.estado, desde, new Date());
      return <Card style={{marginBottom:16}}>
        <SecLabel>Días acumulados (desde el ingreso)</SecLabel>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginTop:10}}>
          <div style={{textAlign:"center",padding:"10px",background:"#070d1a",borderRadius:8}}>
            <div style={{fontFamily:"Syne,sans-serif",fontWeight:800,fontSize:22,color:"#22c55e"}}>{Math.round(diasOperativo)}</div>
            <div style={{fontFamily:"DM Sans,sans-serif",fontSize:11,color:"#64748b",textTransform:"uppercase"}}>Días operativo</div>
          </div>
          <div style={{textAlign:"center",padding:"10px",background:"#070d1a",borderRadius:8}}>
            <div style={{fontFamily:"Syne,sans-serif",fontWeight:800,fontSize:22,color:"#ef4444"}}>{Math.round(diasInoperativo)}</div>
            <div style={{fontFamily:"DM Sans,sans-serif",fontSize:11,color:"#64748b",textTransform:"uppercase"}}>Días inoperativo</div>
          </div>
        </div>
      </Card>;
    })()}

    <Card style={{marginBottom:16}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
        <SecLabel>Cambiar estado</SecLabel>
        {esAdmin&&<button onClick={()=>setGestorEst(true)} style={{background:"none",border:"1px solid #1e293b",borderRadius:6,color:"#64748b",cursor:"pointer",padding:"3px 8px",fontSize:13}}>⚙</button>}
      </div>
      <div style={{display:"flex",flexWrap:"wrap",gap:8}}>
        {estadosEquipo.map(e=>(
          <button key={e.id} onClick={()=>cambiarEstado(e.id)}
            style={{padding:"5px 14px",borderRadius:20,border:`1px solid ${e.color}55`,background:eq.estado===e.id?e.color+"33":"transparent",color:e.color,cursor:"pointer",fontSize:11,fontFamily:"DM Sans,sans-serif",fontWeight:700}}>
            {e.label}
          </button>
        ))}
      </div>
      <div style={{marginTop:12,paddingTop:12,borderTop:"1px solid #1e293b"}}>
        <div style={{fontFamily:"DM Sans,sans-serif",fontSize:11,color:"#64748b",marginBottom:8}}>Esta etiqueta se puede combinar con el estado (ej: operativo + esperando repuestos)</div>
        <button onClick={toggleEsperaRepuestos}
          style={{padding:"5px 14px",borderRadius:20,border:"1px solid #f59e0b55",background:eq.esperandoRepuestos?"#f59e0b33":"transparent",color:"#f59e0b",cursor:"pointer",fontSize:11,fontFamily:"DM Sans,sans-serif",fontWeight:700}}>
          ⏳ {eq.esperandoRepuestos?"Esperando repuestos (activo)":"Marcar esperando repuestos"}
        </button>
      </div>
    </Card>

    <RepuestosDeEquipo equipoId={eq.id}/>
    <HistorialReportes equipo={eq}/>
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
      <div style={{fontFamily:"Syne,sans-serif",fontWeight:700,color:"#f1f5f9",fontSize:16}}>Órdenes de Trabajo ({otEq.length})</div>
      {esAdmin&&<Btn sm onClick={()=>setFormOT({titulo:"",descripcion:"",tecnicoId:"",prioridad:"media",clienteId:eq.clienteId,equipoId:eq.id,tipoMantenimiento:"correctivo",horometro:eq.horometro||""})}>+ Nueva OT</Btn>}
    </div>
    {otEq.length===0&&<EmptyState msg="Sin OT para este equipo."/>}
    {otEq.map(ot=>{
      const pri=PRIORIDADES.find(p=>p.id===ot.prioridad);
      const dias=diasDesde(ot.fecha);
      return <Card key={ot.id} style={{marginBottom:10,cursor:"pointer",borderLeft:`4px solid ${pri?.color||"#f97316"}`}} onClick={()=>setVerOT(ot.id)}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
          <div>
            <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:4}}>
              <span style={{fontFamily:"Syne,sans-serif",fontWeight:700,color:"#f1f5f9",fontSize:14}}>{ot.titulo}</span>
              <Badge color={ot.estado==="abierta"?"#f97316":"#22c55e"} sm>{ot.estado==="abierta"?"Abierta":"Cerrada"}</Badge>
              <Badge color={pri?.color||"#64748b"} sm>{pri?.label}</Badge>
            </div>
            <div style={{fontFamily:"DM Sans,sans-serif",color:"#64748b",fontSize:12}}>{fmtDT(ot.fecha)} · {dias}d · 💬 {(ot.comentarios||[]).length}</div>
          </div>
          <span style={{color:"#475569",fontSize:18}}>›</span>
        </div>
      </Card>;
    })}

    {formEditar&&<Modal title="Editar equipo" onClose={()=>setFormEditar(null)} wide>
      <EquipoForm data={formEditar} equipos={equipos} clientes={clientes} tiposEquipo={tiposEquipo} estadosEquipo={estadosEquipo} modelosPorTipo={modelosPorTipo} setModelosPorTipo={setModelosPorTipo} marcasPorTipo={marcasPorTipo} setMarcasPorTipo={setMarcasPorTipo} ubicaciones={ubicaciones} setUbicaciones={setUbicaciones} onSave={d=>{setEquipos(equipos.map(e=>e.id===eq.id?{...e,...d}:e));addLog(`Editó equipo: ${eq.serie}`);setFormEditar(null);}} onCancel={()=>setFormEditar(null)}/>
    </Modal>}
    {gestorEst&&<Modal title="Gestionar estados" onClose={()=>setGestorEst(false)}><GestorEstados estados={estadosEquipo} setEstados={setEstadosEquipo} onClose={()=>setGestorEst(false)}/></Modal>}
    {formOT&&<Modal title="Nueva OT" onClose={()=>setFormOT(null)} wide><OTForm data={formOT} equipos={equipos} clientes={clientes} usuarios={usuarios} onSave={guardarOT} onCancel={()=>setFormOT(null)}/></Modal>}
    {otVer&&<Modal title={otVer.titulo} onClose={()=>setVerOT(null)} wide><OTDetalle ot={otVer} onClose={()=>setVerOT(null)}/></Modal>}
  </div>;
}

function EquipoForm({ data, equipos, clientes, tiposEquipo, estadosEquipo, modelosPorTipo, setModelosPorTipo, marcasPorTipo, setMarcasPorTipo, ubicaciones, setUbicaciones, onSave, onCancel }) {
  const [f,setF]=useState(data); const set=(k,v)=>setF(p=>({...p,[k]:v}));
  const [gestorMod,setGestorMod]=useState(false);
  const [gestorMarca,setGestorMarca]=useState(false);
  const [gestorUbic,setGestorUbic]=useState(false);
  function setTipo(v){
    setF(p=>({...p, tipo:v, modelo:"", marca:"", ...(v!=="Montacargas"?{esElectrico:false,bateriaAsignadaId:null,cargadorAsignadoId:null}:{})}));
  }
  const modelosDelTipo = ordenAlfa((modelosPorTipo && modelosPorTipo[f.tipo]) || []);
  const marcasDelTipo = ordenAlfa((marcasPorTipo && marcasPorTipo[f.tipo]) || []);
  const ubicacionesOrdenadas = ordenAlfa(ubicaciones||[]);
  const clientesOrdenados = [...(clientes||[])].sort((a,b)=>String(a.nombre).localeCompare(String(b.nombre),"es",{sensitivity:"base"}));
  const otrosEquipos = (equipos||[]).filter(e=>e.id!==f.id);
  const bateriasDisponibles = otrosEquipos.filter(e=>e.tipo==="Batería");
  const cargadoresDisponibles = otrosEquipos.filter(e=>e.tipo==="Cargador");
  return <div style={{display:"flex",flexWrap:"wrap",gap:14}}>
    <Field label="Tipo"><Sel value={f.tipo} onChange={e=>setTipo(e.target.value)} options={tiposEquipo.map(t=>({v:t,l:t}))}/></Field>
    <Field label="Marca" half>
      <div style={{display:"flex",gap:6}}>
        <div style={{flex:1}}><Sel value={f.marca||""} onChange={e=>set("marca",e.target.value)} options={[{v:"",l:"— Elegir marca —"},...marcasDelTipo.map(m=>({v:m,l:m}))]}/></div>
        <button type="button" onClick={()=>setGestorMarca(true)} style={{background:"none",border:"1px solid #1e293b",borderRadius:6,color:"#64748b",cursor:"pointer",padding:"0 10px",fontSize:13}}>⚙</button>
      </div>
    </Field>
    <Field label="Modelo" half>
      <div style={{display:"flex",gap:6}}>
        <div style={{flex:1}}><Sel value={f.modelo||""} onChange={e=>set("modelo",e.target.value)} options={[{v:"",l:"— Elegir modelo —"},...modelosDelTipo.map(m=>({v:m,l:m}))]}/></div>
        <button type="button" onClick={()=>setGestorMod(true)} style={{background:"none",border:"1px solid #1e293b",borderRadius:6,color:"#64748b",cursor:"pointer",padding:"0 10px",fontSize:13}}>⚙</button>
      </div>
    </Field>
    <Field label="Número de serie"><Input value={f.serie} onChange={e=>set("serie",e.target.value)} placeholder="CRW-2024-001"/></Field>
    <Field label="Horómetro (h)" half><Input value={f.horometro} onChange={e=>set("horometro",e.target.value)} type="number" placeholder="Opcional"/></Field>
    <Field label="Preventivo cada (h)" half><Input value={f.frecuenciaMant||""} onChange={e=>set("frecuenciaMant",e.target.value)} type="number" placeholder="Ej: 250 o 500"/></Field>
    <Field label="Cliente" half><Sel value={f.clienteId||""} onChange={e=>set("clienteId",Number(e.target.value))} options={[{v:"",l:"— Sin cliente —"},...clientesOrdenados.map(c=>({v:c.id,l:c.nombre}))]}/></Field>
    <Field label="Ubicación" half>
      <div style={{display:"flex",gap:6}}>
        <div style={{flex:1}}><Sel value={f.ubicacion||""} onChange={e=>set("ubicacion",e.target.value)} options={[{v:"",l:"— Elegir ubicación —"},...ubicacionesOrdenadas.map(u=>({v:u,l:u}))]}/></div>
        <button type="button" onClick={()=>setGestorUbic(true)} style={{background:"none",border:"1px solid #1e293b",borderRadius:6,color:"#64748b",cursor:"pointer",padding:"0 10px",fontSize:13}}>⚙</button>
      </div>
    </Field>
    <Field label="Estado"><Sel value={f.estado} onChange={e=>set("estado",e.target.value)} options={estadosEquipo.map(e=>({v:e.id,l:e.label}))}/></Field>
    {f.tipo==="Montacargas"&&<div style={{width:"100%",display:"flex",flexDirection:"column",gap:10,padding:12,background:"#070d1a",border:"1px solid #1e293b",borderRadius:8}}>
      <label style={{display:"flex",alignItems:"center",gap:8,cursor:"pointer",fontFamily:"DM Sans,sans-serif",fontSize:13,color:"#e2e8f0"}}>
        <input type="checkbox" checked={!!f.esElectrico} onChange={e=>set("esElectrico",e.target.checked)}/>
        ¿Es eléctrico? (tiene batería y cargador asignados)
      </label>
      {f.esElectrico&&<>
        <Field label="Batería asignada"><BuscadorEquipo equipos={bateriasDisponibles} clientes={clientes} selected={f.bateriaAsignadaId} onSelect={id=>set("bateriaAsignadaId",id)}/></Field>
        <Field label="Cargador asignado"><BuscadorEquipo equipos={cargadoresDisponibles} clientes={clientes} selected={f.cargadorAsignadoId} onSelect={id=>set("cargadorAsignadoId",id)}/></Field>
      </>}
    </div>}
    <Field label="Observaciones"><Input value={f.observaciones} onChange={e=>set("observaciones",e.target.value)} textarea/></Field>
    <div style={{display:"flex",gap:10,width:"100%",marginTop:4}}><Btn onClick={()=>onSave(f)}>Guardar</Btn><Btn variant="secondary" onClick={onCancel}>Cancelar</Btn></div>
    {gestorMod&&<Modal title={`Gestionar modelos de ${f.tipo}`} onClose={()=>setGestorMod(false)}>
      <GestorLista items={(modelosPorTipo && modelosPorTipo[f.tipo]) || []} setItems={(nuevos)=>setModelosPorTipo(prev=>({...prev,[f.tipo]:nuevos}))} placeholder="Nuevo modelo..." onClose={()=>setGestorMod(false)} sorted/>
    </Modal>}
    {gestorMarca&&<Modal title={`Gestionar marcas de ${f.tipo}`} onClose={()=>setGestorMarca(false)}>
      <GestorLista items={(marcasPorTipo && marcasPorTipo[f.tipo]) || []} setItems={(nuevos)=>setMarcasPorTipo(prev=>({...prev,[f.tipo]:nuevos}))} placeholder="Nueva marca..." onClose={()=>setGestorMarca(false)} sorted/>
    </Modal>}
    {gestorUbic&&<Modal title="Gestionar ubicaciones" onClose={()=>setGestorUbic(false)}>
      <GestorLista items={ubicaciones||[]} setItems={setUbicaciones} placeholder="Nueva ubicación..." onClose={()=>setGestorUbic(false)} sorted/>
    </Modal>}
  </div>;
}

// ── CLIENTES ──────────────────────────────────────────────────────────────────
function Clientes({ setModulo }) {
  const { clientes, setClientes, equipos, user, addLog, etiquetasCliente, setEtiquetasCliente } = useApp();
  const [form,         setForm]         = useState(null);
  const [ver,          setVer]          = useState(null);
  const { navTarget, limpiarNav } = useApp();
  useEffect(()=>{ if(navTarget?.tipo==="cliente"){ const c=clientes.find(x=>x.id===navTarget.id); if(c) setVer(c); limpiarNav(); } },[navTarget]);
  const [gestorEtiq,   setGestorEtiq]   = useState(false);
  const esAdmin = user.rol==="admin";
  const clientesOrdenados = [...clientes].sort((a,b)=>String(a.nombre).localeCompare(String(b.nombre),"es",{sensitivity:"base"}));

  function guardar(data){
    if(data.id){setClientes(clientes.map(c=>c.id===data.id?data:c));}
    else{setClientes([...clientes,{...data,id:uid()}]);}
    addLog(`Cliente: ${data.nombre}`); setForm(null);
  }

  return <div>
    <PageHeader title="Clientes" sub={`${clientes.length} clientes`} onBack={()=>setModulo("dashboard")}
      action={<div style={{display:"flex",gap:8}}>
        {esAdmin&&<Btn variant="secondary" onClick={()=>setGestorEtiq(true)}>⚙ Etiquetas</Btn>}
        {esAdmin&&<Btn onClick={()=>setForm({nombre:"",contacto:"",correo:"",telefono:"",direccion:"",observaciones:"",etiqueta:etiquetasCliente[0]||"",diaCorteMes:1})}>+ Nuevo cliente</Btn>}
      </div>}/>

    <div style={{display:"flex",flexDirection:"column",gap:10}}>
      {clientesOrdenados.map(c=>{
        const eqsCliente=equipos.filter(e=>e.clienteId===c.id);
        return <Card key={c.id} style={{cursor:"pointer"}} onClick={()=>setVer(c)}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
            <div>
              <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:4}}>
                <span style={{fontFamily:"Syne,sans-serif",fontWeight:700,color:"#f1f5f9",fontSize:15}}>{c.nombre}</span>
                {c.etiqueta&&<Badge color="#f97316" sm>{c.etiqueta}</Badge>}
              </div>
              {c.contacto&&<div style={{fontFamily:"DM Sans,sans-serif",color:"#64748b",fontSize:12}}>👤 {c.contacto}</div>}
              {c.telefono&&<div style={{fontFamily:"DM Sans,sans-serif",color:"#64748b",fontSize:12}}>📞 {c.telefono}</div>}
              {c.correo&&<div style={{fontFamily:"DM Sans,sans-serif",color:"#64748b",fontSize:12}}>✉️ {c.correo}</div>}
              <div style={{fontFamily:"DM Sans,sans-serif",color:"#64748b",fontSize:12,marginTop:4}}>🏗 {eqsCliente.length} equipo{eqsCliente.length!==1?"s":""} asignado{eqsCliente.length!==1?"s":""}</div>
            </div>
            {esAdmin&&<div style={{display:"flex",gap:8}} onClick={e=>e.stopPropagation()}>
              <Btn variant="secondary" sm onClick={()=>setForm(c)}>Editar</Btn>
              <Btn variant="danger" sm onClick={()=>{setClientes(clientes.filter(x=>x.id!==c.id));addLog(`Eliminó cliente: ${c.nombre}`);}}>✕</Btn>
            </div>}
          </div>
        </Card>;
      })}
      {clientes.length===0&&<EmptyState msg="No hay clientes registrados."/>}
    </div>

    {form&&<Modal title={form.id?"Editar cliente":"Nuevo cliente"} onClose={()=>setForm(null)}>
      <div style={{display:"flex",flexWrap:"wrap",gap:14}}>
        <Field label="Nombre"><Input value={form.nombre} onChange={e=>setForm(p=>({...p,nombre:e.target.value}))} placeholder="Empresa o persona"/></Field>
        <Field label="Etiqueta / Tipo">
          <Sel value={form.etiqueta||""} onChange={e=>setForm(p=>({...p,etiqueta:e.target.value}))} options={[{v:"",l:"— Sin etiqueta —"},...etiquetasCliente.map(et=>({v:et,l:et}))]}/>
        </Field>
        <Field label="Día de corte del mes" half>
          <Input value={form.diaCorteMes||1} onChange={e=>setForm(p=>({...p,diaCorteMes:Math.min(31,Math.max(1,Number(e.target.value)||1))}))} type="number" placeholder="1"/>
          <span style={{fontFamily:"DM Sans,sans-serif",fontSize:11,color:"#475569",marginTop:2}}>Ej: 20 = el mes se cuenta del 20 al 19 del mes siguiente. Dejar en 1 para mes calendario normal.</span>
        </Field>
        <Field label="Contacto"><Input value={form.contacto} onChange={e=>setForm(p=>({...p,contacto:e.target.value}))}/></Field>
        <Field label="Correo" half><Input value={form.correo} onChange={e=>setForm(p=>({...p,correo:e.target.value}))} type="email"/></Field>
        <Field label="Teléfono" half><Input value={form.telefono} onChange={e=>setForm(p=>({...p,telefono:e.target.value}))}/></Field>
        <Field label="Dirección"><Input value={form.direccion} onChange={e=>setForm(p=>({...p,direccion:e.target.value}))}/></Field>
        <Field label="Observaciones"><Input value={form.observaciones} onChange={e=>setForm(p=>({...p,observaciones:e.target.value}))} textarea/></Field>
        <div style={{display:"flex",gap:10,width:"100%",marginTop:4}}><Btn onClick={()=>guardar(form)}>Guardar</Btn><Btn variant="secondary" onClick={()=>setForm(null)}>Cancelar</Btn></div>
      </div>
    </Modal>}

    {ver&&<Modal title={ver.nombre} onClose={()=>setVer(null)} wide>
      <ClienteDetalle cliente={ver} onEdit={()=>{setForm(ver);setVer(null);}}/>
    </Modal>}

    {gestorEtiq&&<Modal title="Gestionar etiquetas de cliente" onClose={()=>setGestorEtiq(false)}>
      <GestorLista items={etiquetasCliente} setItems={setEtiquetasCliente} placeholder="Nueva etiqueta (ej: Alquiler, Cliente propio...)" onClose={()=>setGestorEtiq(false)}/>
    </Modal>}
  </div>;
}

function ClienteDetalle({ cliente: c, onEdit }) {
  const { equipos, estadosEquipo, esAdmin, user } = useApp();
  const [importar, setImportar] = useState(false);
  const eqsCliente = equipos.filter(e=>e.clienteId===c.id);
  const esA = user.rol==="admin";

  // Montacargas electricos con bateria Y cargador asignados: se muestran en fila (tabla).
  const montacargasCompletos = eqsCliente.filter(eq => eq.tipo==="Montacargas" && eq.esElectrico && eq.bateriaAsignadaId && eq.cargadorAsignadoId);
  const idsUsados = new Set();
  const filasCompletas = montacargasCompletos.map(mtc => {
    const bat = equipos.find(e=>e.id===mtc.bateriaAsignadaId);
    const car = equipos.find(e=>e.id===mtc.cargadorAsignadoId);
    idsUsados.add(mtc.id);
    if (bat) idsUsados.add(bat.id);
    if (car) idsUsados.add(car.id);
    return { mtc, bat, car };
  });
  // El resto (montacargas sin ambos asignados, baterias/cargadores sueltos, y otros tipos de equipo) va como lista normal.
  const eqsResto = eqsCliente.filter(eq => !idsUsados.has(eq.id));

  return <div>
    <div style={{display:"flex",gap:8,marginBottom:16}}>
      {c.etiqueta&&<Badge color="#f97316">{c.etiqueta}</Badge>}
    </div>
    <div style={{display:"flex",flexDirection:"column",gap:4,marginBottom:16}}>
      {[["Contacto",c.contacto],["Correo",c.correo],["Teléfono",c.telefono],["Dirección",c.direccion],["Observaciones",c.observaciones]].map(([l,v])=>v?<div key={l} style={{display:"flex",justifyContent:"space-between",padding:"8px 0",borderBottom:"1px solid #1e293b"}}><span style={{fontFamily:"DM Sans,sans-serif",color:"#64748b",fontSize:12,fontWeight:600}}>{l}</span><span style={{fontFamily:"DM Sans,sans-serif",color:"#e2e8f0",fontSize:13,maxWidth:"60%",textAlign:"right"}}>{v}</span></div>:null)}
    </div>
    <SecLabel>Equipos asignados ({eqsCliente.length})</SecLabel>

    {filasCompletas.length>0&&<div style={{marginTop:10,marginBottom:6}}>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8,padding:"0 8px 6px",fontFamily:"DM Sans,sans-serif",fontSize:10,color:"#64748b",fontWeight:700,textTransform:"uppercase"}}>
        <span>Montacargas</span><span>Batería</span><span>Cargador</span>
      </div>
      {filasCompletas.map(({mtc,bat,car})=>(
        <div key={mtc.id} style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8,padding:"10px 8px",background:"#0d1525",border:"1px solid #1e293b",borderRadius:8,marginBottom:8,alignItems:"center"}}>
          <div>
            <div style={{fontFamily:"DM Sans,sans-serif",fontWeight:700,color:"#f1f5f9",fontSize:13}}>{mtc.marca} {mtc.modelo}</div>
            <div style={{fontFamily:"DM Sans,sans-serif",color:"#f97316",fontSize:11}}><SerieLink id={mtc.id}>{mtc.serie}</SerieLink></div>
          </div>
          <div>
            {bat ? <>
              <div style={{fontFamily:"DM Sans,sans-serif",fontWeight:600,color:"#e2e8f0",fontSize:13}}>{bat.marca} {bat.modelo}</div>
              <div style={{fontFamily:"DM Sans,sans-serif",color:"#f97316",fontSize:11}}><SerieLink id={bat.id}>{bat.serie}</SerieLink></div>
            </> : <span style={{color:"#475569",fontSize:12}}>—</span>}
          </div>
          <div>
            {car ? <>
              <div style={{fontFamily:"DM Sans,sans-serif",fontWeight:600,color:"#e2e8f0",fontSize:13}}>{car.marca} {car.modelo}</div>
              <div style={{fontFamily:"DM Sans,sans-serif",color:"#f97316",fontSize:11}}><SerieLink id={car.id}>{car.serie}</SerieLink></div>
            </> : <span style={{color:"#475569",fontSize:12}}>—</span>}
          </div>
        </div>
      ))}
    </div>}

    {eqsCliente.length===0&&<EmptyState msg="Sin equipos asignados."/>}
    {eqsResto.map(eq=>{
      const est=estadosEquipo.find(e=>e.id===eq.estado)||{color:"#64748b",label:eq.estado};
      return <div key={eq.id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"8px 0",borderBottom:"1px solid #1e293b"}}>
        <div>
          <div style={{fontFamily:"DM Sans,sans-serif",fontWeight:600,color:"#f1f5f9",fontSize:13}}>{eq.marca} {eq.modelo}</div>
          <div style={{fontFamily:"DM Sans,sans-serif",color:"#64748b",fontSize:11}}>{eq.tipo} · Serie: <SerieLink id={eq.id} style={{color:"#f97316"}}>{eq.serie}</SerieLink> · {eq.ubicacion}</div>
        </div>
        <Badge color={est.color} sm>{est.label}</Badge>
      </div>;
    })}
    {esA&&<div style={{marginTop:16,display:"flex",gap:8,flexWrap:"wrap"}}>
      <Btn variant="secondary" sm onClick={onEdit}>✏️ Editar cliente</Btn>
      <Btn variant="secondary" sm onClick={()=>setImportar(true)}>📥 Importar montacargas desde Excel</Btn>
    </div>}
    {importar&&<Modal title={`Importar montacargas eléctricos — ${c.nombre}`} onClose={()=>setImportar(false)} wide>
      <ImportarEquiposExcel cliente={c} onClose={()=>setImportar(false)}/>
    </Modal>}
  </div>;
}

function ImportarEquiposExcel({ cliente, onClose }) {
  const { equipos, setEquipos, modelosPorTipo, setModelosPorTipo, marcasPorTipo, setMarcasPorTipo, ubicaciones, setUbicaciones, estadosEquipo, addLog, user } = useApp();
  const [filas, setFilas] = useState(null);
  const [errores, setErrores] = useState([]);
  const [importando, setImportando] = useState(false);
  const [resultado, setResultado] = useState(null);

  function normaliza(v) { return (v===undefined || v===null) ? "" : String(v).trim(); }

  function buscaCol(row, ...nombres) {
    for (const n of nombres) {
      for (const k of Object.keys(row)) {
        if (k.trim().toLowerCase() === n.toLowerCase()) return normaliza(row[k]);
      }
    }
    return "";
  }

  async function descargarPlantilla() {
    const XLSX = await import("xlsx");
    const headers = ["Serie Montacargas","Marca Montacargas","Modelo Montacargas","Horómetro","Ubicación","Serie Batería","Marca Batería","Modelo Batería","Serie Cargador","Marca Cargador","Modelo Cargador"];
    const ejemplo = ["MTC-001","Crown","FC4500","1250","Planta 1","BAT-001","Enersys","24V-600Ah","CAR-001","Enersys","Cargador 24V"];
    const ws = XLSX.utils.aoa_to_sheet([headers, ejemplo]);
    ws["!cols"] = headers.map(()=>({wch:20}));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Equipos");
    XLSX.writeFile(wb, "plantilla_montacargas_electricos.xlsx");
  }

  function procesarFilas(filasCrudas) {
    const seriesExistentes = new Set(equipos.map(e=>e.serie?.toLowerCase()).filter(Boolean));
    const vistasEnArchivo = new Set();
    const procesadas = [];
    const errs = [];
    filasCrudas.forEach((row, i) => {
      const serieMtc = buscaCol(row, "Serie Montacargas", "Serie Montacarga", "Serie");
      if (!serieMtc) return; // fila vacía, se ignora sin avisar
      const n = i + 2; // fila real en el excel (la 1 es el encabezado)
      const fila = {
        n, serieMtc,
        marcaMtc:  buscaCol(row, "Marca Montacargas", "Marca"),
        modeloMtc: buscaCol(row, "Modelo Montacargas", "Modelo"),
        horometro: buscaCol(row, "Horómetro", "Horometro"),
        ubicacion: buscaCol(row, "Ubicación", "Ubicacion"),
        serieBat:  buscaCol(row, "Serie Batería", "Serie Bateria"),
        marcaBat:  buscaCol(row, "Marca Batería", "Marca Bateria"),
        modeloBat: buscaCol(row, "Modelo Batería", "Modelo Bateria"),
        serieCar:  buscaCol(row, "Serie Cargador"),
        marcaCar:  buscaCol(row, "Marca Cargador"),
        modeloCar: buscaCol(row, "Modelo Cargador"),
      };
      const claveMtc = serieMtc.toLowerCase();
      if (seriesExistentes.has(claveMtc) || vistasEnArchivo.has(claveMtc)) {
        errs.push(`Fila ${n}: la serie de montacargas "${serieMtc}" ya existe o está repetida — se omite.`);
        return;
      }
      vistasEnArchivo.add(claveMtc);
      if (fila.serieBat) {
        const k = fila.serieBat.toLowerCase();
        if (vistasEnArchivo.has(k)) errs.push(`Fila ${n}: la serie de batería "${fila.serieBat}" está repetida en el archivo.`);
        vistasEnArchivo.add(k);
      }
      if (fila.serieCar) {
        const k = fila.serieCar.toLowerCase();
        if (vistasEnArchivo.has(k)) errs.push(`Fila ${n}: la serie de cargador "${fila.serieCar}" está repetida en el archivo.`);
        vistasEnArchivo.add(k);
      }
      procesadas.push(fila);
    });
    setFilas(procesadas);
    setErrores(errs);
    setResultado(null);
  }

  function manejarArchivo(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const XLSX = await import("xlsx");
        const data = new Uint8Array(ev.target.result);
        const wb = XLSX.read(data, { type: "array" });
        const hoja = wb.Sheets[wb.SheetNames[0]];
        const filasCrudas = XLSX.utils.sheet_to_json(hoja, { defval: "" });
        procesarFilas(filasCrudas);
      } catch (err) {
        setErrores([`No se pudo leer el archivo: ${err.message}`]);
        setFilas(null);
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = "";
  }

  function confirmarImportacion() {
    if (!filas || filas.length === 0) return;
    setImportando(true);
    const hoy = new Date().toISOString().split("T")[0];
    const estadoDefault = estadosEquipo[0]?.id || "operativo";
    const nuevosEquipos = [];
    const nuevasMarcas = { ...marcasPorTipo };
    const nuevosModelos = { ...modelosPorTipo };
    const nuevasUbicaciones = new Set(ubicaciones);

    function registrar(tipo, marca, modelo, ubicacion) {
      if (marca) { nuevasMarcas[tipo] = nuevasMarcas[tipo] ? [...nuevasMarcas[tipo]] : []; if (!nuevasMarcas[tipo].includes(marca)) nuevasMarcas[tipo].push(marca); }
      if (modelo) { nuevosModelos[tipo] = nuevosModelos[tipo] ? [...nuevosModelos[tipo]] : []; if (!nuevosModelos[tipo].includes(modelo)) nuevosModelos[tipo].push(modelo); }
      if (ubicacion) nuevasUbicaciones.add(ubicacion);
    }

    filas.forEach(fila => {
      let bateriaId = null, cargadorId = null;
      if (fila.serieBat) {
        const existente = equipos.find(e => e.tipo === "Batería" && e.serie?.toLowerCase() === fila.serieBat.toLowerCase());
        if (existente) { bateriaId = existente.id; }
        else {
          const nueva = { id: uid(), tipo: "Batería", marca: fila.marcaBat, modelo: fila.modeloBat, serie: fila.serieBat, horometro: "", clienteId: cliente.id, ubicacion: fila.ubicacion, estado: estadoDefault, observaciones: "", esElectrico: false, bateriaAsignadaId: null, cargadorAsignadoId: null, esperandoRepuestos: false, historialEstado: [], fechaIngreso: hoy };
          nuevosEquipos.push(nueva);
          bateriaId = nueva.id;
          registrar("Batería", fila.marcaBat, fila.modeloBat, fila.ubicacion);
        }
      }
      if (fila.serieCar) {
        const existente = equipos.find(e => e.tipo === "Cargador" && e.serie?.toLowerCase() === fila.serieCar.toLowerCase());
        if (existente) { cargadorId = existente.id; }
        else {
          const nuevo = { id: uid(), tipo: "Cargador", marca: fila.marcaCar, modelo: fila.modeloCar, serie: fila.serieCar, horometro: "", clienteId: cliente.id, ubicacion: fila.ubicacion, estado: estadoDefault, observaciones: "", esElectrico: false, bateriaAsignadaId: null, cargadorAsignadoId: null, esperandoRepuestos: false, historialEstado: [], fechaIngreso: hoy };
          nuevosEquipos.push(nuevo);
          cargadorId = nuevo.id;
          registrar("Cargador", fila.marcaCar, fila.modeloCar, fila.ubicacion);
        }
      }
      const mtc = { id: uid(), tipo: "Montacargas", marca: fila.marcaMtc, modelo: fila.modeloMtc, serie: fila.serieMtc, horometro: fila.horometro, clienteId: cliente.id, ubicacion: fila.ubicacion, estado: estadoDefault, observaciones: "", esElectrico: true, bateriaAsignadaId: bateriaId, cargadorAsignadoId: cargadorId, esperandoRepuestos: false, historialEstado: [], fechaIngreso: hoy };
      nuevosEquipos.push(mtc);
      registrar("Montacargas", fila.marcaMtc, fila.modeloMtc, fila.ubicacion);
    });

    setEquipos([...equipos, ...nuevosEquipos]);
    setMarcasPorTipo(nuevasMarcas);
    setModelosPorTipo(nuevosModelos);
    setUbicaciones([...nuevasUbicaciones]);
    addLog(`Importó ${filas.length} montacargas eléctricos (${nuevosEquipos.length} equipos en total) desde Excel para cliente ${cliente.nombre}`);
    setResultado({ montacargas: filas.length, creados: nuevosEquipos.length });
    setImportando(false);
    setFilas(null);
  }

  return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
    <div style={{ fontFamily: "DM Sans,sans-serif", color: "#94a3b8", fontSize: 13, lineHeight: 1.6 }}>
      Este importador es para <b>montacargas eléctricos</b>: cada fila carga un montacargas y, si completás las columnas de batería y/o cargador, esos equipos se crean (o se reutilizan si ya existe una serie igual) y quedan asignados automáticamente. Para otros tipos de equipo, por ahora seguí cargándolos manualmente.
    </div>
    <div><Btn variant="secondary" sm onClick={descargarPlantilla}>⬇️ Descargar plantilla Excel</Btn></div>
    <Field label="Archivo Excel (.xlsx)"><input type="file" accept=".xlsx,.xls" onChange={manejarArchivo} style={iS} /></Field>

    {errores.length > 0 && <div style={{ background: "#7c2d1233", border: "1px solid #f97316", borderRadius: 8, padding: "10px 12px" }}>
      {errores.map((e, i) => <div key={i} style={{ fontFamily: "DM Sans,sans-serif", color: "#fdba74", fontSize: 12, marginBottom: 4 }}>⚠️ {e}</div>)}
    </div>}

    {filas && filas.length > 0 && !resultado && <>
      <SecLabel>Vista previa ({filas.length} montacargas a crear)</SecLabel>
      <div style={{ maxHeight: 280, overflowY: "auto", border: "1px solid #1e293b", borderRadius: 8 }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontFamily: "DM Sans,sans-serif", fontSize: 12 }}>
          <thead>
            <tr style={{ background: "#070d1a", color: "#64748b", textAlign: "left" }}>
              <th style={{ padding: "6px 8px" }}>Montacargas</th>
              <th style={{ padding: "6px 8px" }}>Batería</th>
              <th style={{ padding: "6px 8px" }}>Cargador</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f, i) => (
              <tr key={i} style={{ borderTop: "1px solid #1e293b" }}>
                <td style={{ padding: "6px 8px", color: "#e2e8f0" }}>{f.marcaMtc} {f.modeloMtc} — <span style={{ color: "#f97316" }}>{f.serieMtc}</span></td>
                <td style={{ padding: "6px 8px", color: "#e2e8f0" }}>{f.serieBat ? `${f.marcaBat} ${f.modeloBat} — ${f.serieBat}` : "—"}</td>
                <td style={{ padding: "6px 8px", color: "#e2e8f0" }}>{f.serieCar ? `${f.marcaCar} ${f.modeloCar} — ${f.serieCar}` : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{ display: "flex", gap: 10 }}>
        <Btn disabled={importando} onClick={confirmarImportacion}>{importando ? "Importando…" : `Confirmar e importar ${filas.length}`}</Btn>
        <Btn variant="secondary" onClick={() => { setFilas(null); setErrores([]); }}>Cancelar</Btn>
      </div>
    </>}

    {resultado && <div style={{ background: "#052e1633", border: "1px solid #22c55e", borderRadius: 8, padding: "12px 14px" }}>
      <div style={{ fontFamily: "DM Sans,sans-serif", color: "#86efac", fontSize: 13 }}>✅ Se importaron {resultado.montacargas} montacargas ({resultado.creados} equipos en total, incluyendo baterías y cargadores nuevos).</div>
      <div style={{ marginTop: 10 }}><Btn sm onClick={onClose}>Cerrar</Btn></div>
    </div>}
  </div>;
}


// ── TABLERO DE MANTENIMIENTO ──────────────────────────────────────────────────
function Mantenimiento({ setModulo }) {
  const { ordenesTrabajos, equipos, setEquipos, clientes, usuarios, reportes, user, addLog } = useApp();
  const [bulk, setBulk] = useState({ clienteId:"", modelo:"", horas:"", soloVacios:true });
  const [importarRep, setImportarRep] = useState(false);
  const [rango, setRango] = useState("30");
  const [clienteF, setClienteF] = useState("todos");
  const [offsetFact, setOffsetFact] = useState(0);
  const num = v => { const n = parseFloat(String(v??"").replace(",",".")); return isNaN(n) ? null : n; };
  const key = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
  const hoy = new Date();
  // Período de facturación del cliente (ej. corte 21: del 21 de un mes al 20 del siguiente)
  const clienteSel = clienteF==="todos" ? null : clientes.find(c=>String(c.id)===clienteF);
  const corte = clienteSel ? Math.min(31, Math.max(1, Number(clienteSel.diaCorteMes)||1)) : null;
  const usaFact = rango==="fact" && !!clienteSel;
  let desde, hasta, desdePrev=null, hastaPrev=null;
  if (usaFact) {
    let mBase = hoy.getDate()>=corte ? hoy.getMonth() : hoy.getMonth()-1;
    mBase -= offsetFact;
    desde = new Date(hoy.getFullYear(), mBase, corte);
    hasta = new Date(hoy.getFullYear(), mBase+1, corte);
    desdePrev = new Date(hoy.getFullYear(), mBase-1, corte); hastaPrev = desde;
  } else if (rango==="anio") {
    const yr = hoy.getFullYear()-offsetFact;
    desde = new Date(yr,0,1); hasta = new Date(yr+1,0,1);
    desdePrev = new Date(yr-1,0,1); hastaPrev = desde;
  } else if (rango==="todo") {
    desde = new Date(2000,0,1); hasta = new Date(hoy.getFullYear()+5,0,1);
  } else {
    const len = rango==="7" ? 7 : 30;
    hasta = new Date(hoy.getFullYear(),hoy.getMonth(),hoy.getDate()+1-offsetFact*len);
    desde = new Date(hasta.getFullYear(),hasta.getMonth(),hasta.getDate()-len);
    desdePrev = new Date(desde.getFullYear(),desde.getMonth(),desde.getDate()-len); hastaPrev = desde;
  }
  const ots = ordenesTrabajos.filter(o=>o.fecha && new Date(o.fecha)>=desde && new Date(o.fecha)<hasta && (clienteF==="todos"||String(o.clienteId)===clienteF));
  const prev = ots.filter(o=>o.tipoMantenimiento==="preventivo").length;
  const corr = ots.filter(o=>o.tipoMantenimiento==="correctivo").length;
  const sinTipo = ots.length-prev-corr;
  const pctPrev = prev+corr>0 ? Math.round(prev/(prev+corr)*100) : 0;
  const abiertas = ots.filter(o=>o.estado==="abierta").length;
  const eqsReales = equipos.filter(e=>e.tipo!=="Batería"&&e.tipo!=="Cargador");
  const inoperativos = eqsReales.filter(e=>e.estado!=="operativo").length;

  // Serie de tiempo: diaria para 7/30 días, mensual para año/todo
  const mensual = !usaFact && (rango==="anio"||rango==="todo");
  const buckets = {};
  ots.forEach(o=>{
    const d=new Date(o.fecha); const k = mensual ? key(d).slice(0,7) : key(d);
    if(!buckets[k]) buckets[k]={p:0,c:0,s:0};
    if(o.tipoMantenimiento==="preventivo") buckets[k].p++; else if(o.tipoMantenimiento==="correctivo") buckets[k].c++; else buckets[k].s++;
  });
  let claves;
  if(mensual){ claves = Object.keys(buckets).sort(); }
  else { claves=[]; const fin=new Date(Math.min(hasta.getTime()-86400000, hoy.getTime())); for(let d=new Date(desde); d<=fin; d=new Date(d.getFullYear(),d.getMonth(),d.getDate()+1)) claves.push(key(d)); }
  const maxB = Math.max(1,...claves.map(k=>{const b=buckets[k]||{p:0,c:0,s:0};return b.p+b.c+b.s;}));

  // Reportes por equipo
  const porEquipo = {};
  ots.forEach(o=>{ if(!o.equipoId) return; const b=porEquipo[o.equipoId]||(porEquipo[o.equipoId]={n:0,c:0,p:0}); b.n++; if(o.tipoMantenimiento==="correctivo") b.c++; if(o.tipoMantenimiento==="preventivo") b.p++; });
  const topEquipos = Object.entries(porEquipo).map(([id,b])=>({eq:equipos.find(e=>String(e.id)===id),...b})).filter(x=>x.eq).sort((a,b)=>b.n-a.n).slice(0,10);
  const maxEq = Math.max(1,...topEquipos.map(x=>x.n));

  // Por técnico
  const porTec = {};
  ots.forEach(o=>{ const k=o.tecnicoId||"sin"; porTec[k]=(porTec[k]||0)+1; });
  const tecList = Object.entries(porTec).map(([id,n])=>({nombre:id==="sin"?"Sin asignar":(usuarios.find(u=>String(u.id)===id)?.nombre||"—"),n})).sort((a,b)=>b.n-a.n);
  const maxTec = Math.max(1,...tecList.map(t=>t.n));

  // Control de preventivos: usa el último preventivo registrado, ya sea un reporte importado
  // de DocuWare (por número de serie) o una OT preventiva cerrada con horómetro.
  const aClave = iso => key(new Date(iso));
  const repsPorSerie = {};
  reportes.forEach(r=>{ if(r.serie) (repsPorSerie[r.serie]||(repsPorSerie[r.serie]=[])).push(r); });
  const control = eqsReales.filter(e=>num(e.frecuenciaMant)>0).map(e=>{
    const freq = num(e.frecuenciaMant);
    const rs = repsPorSerie[String(e.serie||"").toUpperCase().trim()] || [];
    const otsEq = ordenesTrabajos.filter(o=>o.equipoId===e.id && num(o.horometro)!==null);
    const hechos = [
      ...rs.filter(r=>r.tipoMant==="preventivo" && r.horometro!=null).map(r=>({fecha:r.fecha,h:r.horometro,src:"Reporte"})),
      ...otsEq.filter(o=>o.tipoMantenimiento==="preventivo" && o.estado==="cerrada").map(o=>({fecha:aClave(o.fechaCierre||o.fecha),h:num(o.horometro),src:"OT"})),
    ].sort((a,b)=>b.fecha.localeCompare(a.fecha));
    const ultRep = rs.filter(r=>r.horometro!=null).sort((a,b)=>b.fecha.localeCompare(a.fecha))[0];
    const cands = [num(e.horometro), ultRep?ultRep.horometro:null].filter(v=>v!==null);
    const actual = cands.length ? Math.max(...cands) : null;
    if(!hechos.length || actual===null) return { eq:e, freq, estado:"SIN DATOS", restante:null, ultimo:hechos[0], actual };
    const restante = hechos[0].h+freq-actual;
    const estado = restante<=0 ? "REALIZAR" : restante<=freq*0.2 ? "PRÓXIMO" : "AL DÍA";
    return { eq:e, freq, estado, restante, proximo:hechos[0].h+freq, actual, ultimo:hechos[0] };
  }).sort((a,b)=>(a.restante??1e9)-(b.restante??1e9));
  const colorEst = { "REALIZAR":"#ef4444", "PRÓXIMO":"#f59e0b", "AL DÍA":"#22c55e", "SIN DATOS":"#64748b" };
  const cnt = e => control.filter(c=>c.estado===e).length;

  const kpi = (label,valor,color,sub)=><Card style={{padding:"14px 16px"}}>
    <div style={{fontFamily:"DM Sans,sans-serif",fontSize:11,color:"#64748b",fontWeight:700,textTransform:"uppercase"}}>{label}</div>
    <div style={{fontFamily:"Syne,sans-serif",fontSize:28,fontWeight:800,color,marginTop:4}}>{valor}</div>
    {sub&&<div style={{fontFamily:"DM Sans,sans-serif",fontSize:11,color:"#64748b"}}>{sub}</div>}
  </Card>;
  const pill = (v,l)=><button key={v} onClick={()=>{setRango(v);setOffsetFact(0);}} style={{padding:"4px 14px",borderRadius:20,border:`1px solid ${rango===v?"#f97316":"#1e293b"}`,background:rango===v?"#f9731622":"transparent",color:rango===v?"#f97316":"#64748b",cursor:"pointer",fontSize:12,fontFamily:"DM Sans,sans-serif",fontWeight:600}}>{l}</button>;
  const barra = (n,max,color)=><div style={{flex:1,height:8,background:"#0d1525",borderRadius:4}}><div style={{width:`${Math.round(n/max*100)}%`,height:"100%",background:color,borderRadius:4}}/></div>;

  return <div>
    <PageHeader action={user.rol==="admin"&&<Btn variant="secondary" sm onClick={()=>setImportarRep(true)}>📥 Importar reportes (DocuWare)</Btn>} title="Análisis de mantenimiento" sub={rango!=="todo"?`${ots.length} órdenes · ${fmt(desde.toISOString())} al ${fmt(new Date(hasta.getTime()-86400000).toISOString())}`:`${ots.length} órdenes en el período`} onBack={()=>setModulo("dashboard")}/>
    <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center",marginBottom:16}}>
      {pill("7","7 días")}{pill("30","30 días")}{pill("anio","Este año")}{pill("todo","Todo")}
      {clienteSel&&pill("fact",`Facturación (corte día ${corte})`)}
      <select style={{...iS,width:"auto",padding:"4px 10px",fontSize:12}} value={clienteF} onChange={e=>setClienteF(e.target.value)}>
        <option value="todos">Todos los clientes</option>
        {[...clientes].sort((a,b)=>String(a.nombre).localeCompare(String(b.nombre),"es",{sensitivity:"base"})).map(c=><option key={c.id} value={String(c.id)}>{c.nombre}</option>)}
      </select>
    </div>

    {rango!=="todo"&&<div style={{display:"flex",gap:8,alignItems:"center",marginBottom:14,flexWrap:"wrap",fontFamily:"DM Sans,sans-serif",fontSize:12,color:"#94a3b8"}}>
      <Btn variant="secondary" sm onClick={()=>setOffsetFact(o=>o+1)}>← Anterior</Btn>
      <span>{offsetFact===0?"Período actual":`Hace ${offsetFact} período${offsetFact>1?"s":""}`}</span>
      {offsetFact>0&&<Btn variant="secondary" sm onClick={()=>setOffsetFact(o=>o-1)}>Siguiente →</Btn>}
    </div>}
    {rango==="fact"&&!clienteSel&&<div style={{fontFamily:"DM Sans,sans-serif",fontSize:12,color:"#f59e0b",marginBottom:10}}>Elegí un cliente para ver su período de facturación.</div>}
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:12,marginBottom:20}}>
      {kpi("Órdenes",ots.length,"#3b82f6",`${abiertas} abiertas`)}
      {kpi("Preventivos",prev,"#22c55e",`${pctPrev}% del total clasificado`)}
      {kpi("Correctivos",corr,"#ef4444")}
      {kpi("Sin clasificar",sinTipo,"#64748b","OT sin tipo de mantenimiento")}
      {kpi("Equipos inoperativos",inoperativos,"#f59e0b",`de ${eqsReales.length} equipos`)}
    </div>

    <SecLabel>Servicios {mensual?"por mes":"por día"}</SecLabel>
    <Card style={{marginBottom:20,padding:"14px 16px"}}>
      {claves.length===0?<EmptyState msg="Sin órdenes en este período."/>:
      <div style={{display:"flex",alignItems:"flex-end",gap:mensual?10:3,height:150,overflowX:"auto"}}>
        {claves.map(k=>{const b=buckets[k]||{p:0,c:0,s:0};const t=b.p+b.c+b.s;const h=v=>Math.round(v/maxB*110);
          return <div key={k} title={`${k}: ${b.p} preventivos, ${b.c} correctivos, ${b.s} sin clasificar`} style={{flex:"1 0 "+(mensual?"36px":"12px"),display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"flex-end",height:"100%"}}>
            {t>0&&<div style={{fontSize:10,color:"#94a3b8",marginBottom:2}}>{t}</div>}
            <div style={{width:"100%",display:"flex",flexDirection:"column-reverse"}}>
              <div style={{height:h(b.p),background:"#22c55e"}}/><div style={{height:h(b.c),background:"#ef4444"}}/><div style={{height:h(b.s),background:"#64748b"}}/>
            </div>
            <div style={{fontSize:9,color:"#475569",marginTop:3,whiteSpace:"nowrap"}}>{mensual?k:k.slice(8)}</div>
          </div>;})}
      </div>}
      <div style={{display:"flex",gap:14,marginTop:10,fontFamily:"DM Sans,sans-serif",fontSize:11,color:"#64748b"}}>
        <span><span style={{color:"#22c55e"}}>■</span> Preventivo</span><span><span style={{color:"#ef4444"}}>■</span> Correctivo</span><span><span style={{color:"#64748b"}}>■</span> Sin clasificar</span>
      </div>
    </Card>

    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(320px,1fr))",gap:16,marginBottom:20}}>
      <div>
        <SecLabel>Equipos con más reportes (top 10)</SecLabel>
        <Card style={{padding:"12px 16px"}}>
          {topEquipos.length===0?<EmptyState msg="Sin datos."/>:topEquipos.map(x=>(
            <div key={x.eq.id} style={{marginBottom:10}}>
              <div style={{display:"flex",justifyContent:"space-between",fontFamily:"DM Sans,sans-serif",fontSize:12,color:"#e2e8f0"}}>
                <span><b style={{color:"#f97316"}}><SerieLink id={x.eq.id}>{x.eq.serie}</SerieLink></b> · {x.eq.marca} {x.eq.modelo}</span><span>{x.n} <span style={{color:"#64748b"}}>({x.c} corr.)</span></span>
              </div>
              <div style={{display:"flex",marginTop:3}}>{barra(x.n,maxEq,"#3b82f6")}</div>
            </div>))}
        </Card>
      </div>
      <div>
        <SecLabel>Órdenes por técnico</SecLabel>
        <Card style={{padding:"12px 16px"}}>
          {tecList.length===0?<EmptyState msg="Sin datos."/>:tecList.map(t=>(
            <div key={t.nombre} style={{marginBottom:10}}>
              <div style={{display:"flex",justifyContent:"space-between",fontFamily:"DM Sans,sans-serif",fontSize:12,color:"#e2e8f0"}}><span>{t.nombre}</span><span>{t.n}</span></div>
              <div style={{display:"flex",marginTop:3}}>{barra(t.n,maxTec,"#8b5cf6")}</div>
            </div>))}
        </Card>
      </div>
    </div>

    <AnalisisReportes reportes={reportes} desde={desde} hasta={hasta} desdePrev={desdePrev} hastaPrev={hastaPrev} mensual={mensual} usaFact={usaFact} rango={rango} clienteSel={clienteSel} onImportar={user.rol==="admin"?()=>setImportarRep(true):null}/>

    <SecLabel>Control de mantenimientos preventivos</SecLabel>
    <div style={{fontFamily:"DM Sans,sans-serif",fontSize:12,color:"#64748b",marginBottom:10,lineHeight:1.5}}>
      Se calcula con la frecuencia de cada equipo (campo "Preventivo cada (h)") y el horómetro del último mantenimiento preventivo, ya sea un <b>reporte de DocuWare importado</b> (se une por número de serie) o una OT preventiva cerrada. Las horas actuales son el mayor valor entre el horómetro del equipo y el del último reporte.
    </div>
    {user.rol==="admin"&&(()=>{
      const cid = bulk.clienteId || (clienteSel?clienteSel.id:"");
      const base = equipos.filter(e=>String(e.clienteId)===String(cid)&&e.tipo!=="Batería"&&e.tipo!=="Cargador");
      const modelos = [...new Set(base.map(e=>e.modelo).filter(Boolean))].sort();
      const objetivo = base.filter(e=>(!bulk.modelo||e.modelo===bulk.modelo)&&(!bulk.soloVacios||!e.frecuenciaMant));
      const h = Number(bulk.horas);
      const aplicar = () => {
        if(!(h>0)||!objetivo.length) return;
        if(!window.confirm(`Poner "Preventivo cada ${h} h" a ${objetivo.length} equipo(s)?`)) return;
        const ids = new Set(objetivo.map(e=>e.id));
        setEquipos(equipos.map(e=>ids.has(e.id)?{...e,frecuenciaMant:String(h)}:e));
        addLog(`Frecuencia de preventivo ${h} h cargada a ${objetivo.length} equipos`);
        setBulk(b=>({...b,horas:""}));
      };
      return <Card style={{marginBottom:12}}>
        <div style={{fontFamily:"Syne,sans-serif",fontWeight:700,color:"#f1f5f9",fontSize:13,marginBottom:8}}>⚙️ Cargar frecuencia de preventivo a varios equipos</div>
        <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center"}}>
          <select value={cid} onChange={e=>setBulk({...bulk,clienteId:e.target.value,modelo:""})} style={{...iS,width:"auto",minWidth:160}}>
            <option value="">Elegí cliente…</option>
            {clientes.map(c=><option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
          <select value={bulk.modelo} onChange={e=>setBulk({...bulk,modelo:e.target.value})} style={{...iS,width:"auto",minWidth:140}}>
            <option value="">Todos los modelos</option>
            {modelos.map(m=><option key={m} value={m}>{m}</option>)}
          </select>
          <input type="number" min="1" placeholder="Cada (h)" value={bulk.horas} onChange={e=>setBulk({...bulk,horas:e.target.value})} style={{...iS,width:110}}/>
          <label style={{fontFamily:"DM Sans,sans-serif",fontSize:12,color:"#94a3b8",display:"flex",gap:6,alignItems:"center"}}><input type="checkbox" checked={bulk.soloVacios} onChange={e=>setBulk({...bulk,soloVacios:e.target.checked})}/>Solo los que no tienen frecuencia</label>
          <Btn sm onClick={aplicar} disabled={!cid||!(h>0)||!objetivo.length}>Aplicar a {cid?objetivo.length:0} equipo{objetivo.length===1?"":"s"}</Btn>
        </div>
      </Card>;
    })()}
    {control.length===0?<EmptyState msg='Ningún equipo tiene frecuencia de preventivo cargada todavía. Editá un equipo y completá "Preventivo cada (h)".'/>:<>
      <div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:10}}>
        {["REALIZAR","PRÓXIMO","AL DÍA","SIN DATOS"].map(e=><Badge key={e} color={colorEst[e]}>{e}: {cnt(e)}</Badge>)}
      </div>
      <Card style={{padding:0,overflowX:"auto"}}>
        <table style={{width:"100%",borderCollapse:"collapse",fontFamily:"DM Sans,sans-serif",fontSize:12,minWidth:640}}>
          <thead><tr style={{background:"#070d1a",color:"#64748b",textAlign:"left"}}>
            {["Serie","Equipo","Cliente","Cada (h)","Horas actual","Próximo (h)","Restan (h)","Último prev.","Estado"].map(h=><th key={h} style={{padding:"8px 10px",fontWeight:700,whiteSpace:"nowrap"}}>{h}</th>)}
          </tr></thead>
          <tbody>{control.map(c=>(
            <tr key={c.eq.id} style={{borderTop:"1px solid #1e293b",color:"#e2e8f0"}}>
              <td style={{padding:"8px 10px",color:"#f97316",fontWeight:700}}><SerieLink id={c.eq.id}>{c.eq.serie}</SerieLink></td>
              <td style={{padding:"8px 10px"}}>{c.eq.marca} {c.eq.modelo}</td>
              <td style={{padding:"8px 10px"}}>{clientes.find(x=>x.id===c.eq.clienteId)?.nombre||"—"}</td>
              <td style={{padding:"8px 10px"}}>{c.freq}</td>
              <td style={{padding:"8px 10px"}}>{c.actual??"—"}</td>
              <td style={{padding:"8px 10px"}}>{c.proximo!=null?Math.round(c.proximo*10)/10:"—"}</td>
              <td style={{padding:"8px 10px",color:colorEst[c.estado],fontWeight:700}}>{c.restante!=null?Math.round(c.restante*10)/10:"—"}</td>
              <td style={{padding:"8px 10px"}}>{c.ultimo?`${fmt(fechaLocal(c.ultimo.fecha).toISOString())} · ${c.ultimo.src}`:"—"}</td>
              <td style={{padding:"8px 10px"}}><Badge color={colorEst[c.estado]} sm>{c.estado}</Badge></td>
            </tr>))}</tbody>
        </table>
      </Card>
    </>}
    {importarRep&&<Modal title="Importar reportes de DocuWare" onClose={()=>setImportarRep(false)} wide><ImportarReportes onClose={()=>setImportarRep(false)}/></Modal>}
  </div>;
}

// ── REPORTES DE DOCUWARE ──────────────────────────────────────────────────────
const sinAcentos = s => String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"");
const claveTxt = s => sinAcentos(s).toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const fechaLocal = iso => { const [y,m,d]=String(iso).split("-").map(Number); return new Date(y,(m||1)-1,d||1); };

function ImportarReportes({ onClose }) {
  const { reportes, setReportes, equipos, setEquipos, clientes, setClientes, modelosPorTipo, setModelosPorTipo, ubicaciones, setUbicaciones, estadosEquipo, etiquetasCliente, addLog } = useApp();
  const [freqDef, setFreqDef] = useState("");
  const [creados, setCreados] = useState(null);
  const [prev, setPrev] = useState(null);
  const [error, setError] = useState("");
  const [resultado, setResultado] = useState(null);

  const normHdr = h => sinAcentos(h).toLowerCase().replace(/[^a-z0-9]+/g,"_").replace(/^_+|_+$/g,"");
  const txt = v => (v===undefined||v===null) ? "" : String(v).trim();
  const siNo = v => ["si","s","yes","true","1"].includes(claveTxt(v));
  const aFecha = v => {
    if (v instanceof Date && !isNaN(v)) { const d=new Date(v.getTime()+12*3600*1000); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; }
    const s = txt(v); let m;
    if ((m=s.match(/^(\d{4})-(\d{2})-(\d{2})/))) return `${m[1]}-${m[2]}-${m[3]}`;
    if ((m=s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/))) return `${m[3]}-${String(m[2]).padStart(2,"0")}-${String(m[1]).padStart(2,"0")}`;
    return "";
  };
  const num = v => { const n=parseFloat(String(v??"").replace(",",".")); return isNaN(n)?null:n; };
  const TRABAJO = { reparacion:"Reparación", diagnostico:"Diagnóstico", mantenimiento:"Mantenimiento" };

  function leerFilas(wb, XLSX) {
    const nombre = wb.SheetNames.find(n=>/bd/i.test(n)) || wb.SheetNames[0];
    return XLSX.utils.sheet_to_json(wb.Sheets[nombre], { defval:"", raw:true });
  }

  function procesar(filasCrudas) {
    if (!filasCrudas.length) { setError("El archivo no tiene filas."); setPrev(null); return; }
    const filas = filasCrudas.map(r => { const o={}; Object.keys(r).forEach(k=>{ o[normHdr(k)]=r[k]; }); return o; });
    const g = (o, ...ks) => { for (const k of ks) if (o[k]!==undefined && txt(o[k])!=="") return o[k]; return ""; };
    if (!("numero_de_documento" in filas[0]) || !("fecha_inspeccion" in filas[0] || "fecha_archivado" in filas[0])) {
      setError('No encuentro las columnas "Número de documento" y "fecha_inspeccion". Usá el archivo exportado de DocuWare (igual que la hoja BD_2026).'); setPrev(null); return;
    }
    const existentes = new Set(reportes.map(r=>String(r.numero)));
    const vistos = new Set(); const nuevos = []; let dup=0, sinFecha=0, sinSerie=0;
    filas.forEach(o => {
      const numero = txt(g(o,"numero_de_documento")); if (!numero) return;
      if (existentes.has(numero) || vistos.has(numero)) { dup++; return; }
      vistos.add(numero);
      const fecha = aFecha(g(o,"fecha_inspeccion","fecha_archivado"));
      if (!fecha) { sinFecha++; return; }
      const serie = txt(g(o,"no_serie")).split("/")[0].trim().toUpperCase();
      if (!serie) sinSerie++;
      const cliRaw = txt(g(o,"nombre_cliente")).split("/")[0].replace(/\s+/g," ").trim();
      const tm = claveTxt(g(o,"tipo_mantenimiento"));
      const tt = claveTxt(g(o,"tipodetrabajo"));
      const comp = txt(g(o,"montacargaelectrico"));
      nuevos.push({
        numero, fecha, tipoDoc: txt(g(o,"tipo_documento")), inspector: txt(g(o,"inspector")),
        serie, modelo: txt(g(o,"tipo_maquina","modelo")), cliente: cliRaw.toUpperCase(),
        horometro: num(g(o,"horometro")), ubicacion: txt(g(o,"ubicacion")),
        tipoMant: tm==="preventivo"?"preventivo":tm==="correctivo"?"correctivo":"",
        estatus: txt(g(o,"estatus_equipo")), lugar: txt(g(o,"taller_campo")), garantia: siNo(g(o,"garantia")),
        tipoTrabajo: TRABAJO[tt] || txt(g(o,"tipodetrabajo")),
        repuesto: siNo(g(o,"requiere_repuesto")), danoOperativo: siNo(g(o,"dano_operativo")),
        causa: txt(g(o,"causado_por")).slice(0,200), trabajo: txt(g(o,"trabajo_realizado")).slice(0,400),
        observaciones: txt(g(o,"observaciones")).slice(0,300),
        componente: /no aplica/i.test(comp)?"":comp,
      });
    });
    const fechas = nuevos.map(n=>n.fecha).sort();
    const seriesEq = new Set(equipos.map(e=>String(e.serie||"").toUpperCase()));
    const seriesSinEquipo = [...new Set(nuevos.map(n=>n.serie).filter(s=>s&&!seriesEq.has(s)))];
    setPrev({ nuevos, dup, sinFecha, sinSerie, desde:fechas[0], hasta:fechas[fechas.length-1], seriesSinEquipo, total:filas.length });
    setError(""); setResultado(null);
  }

  function archivo(e) {
    const file = e.target.files[0]; if (!file) return;
    const rd = new FileReader();
    rd.onload = async ev => {
      try {
        const XLSX = await import("xlsx");
        const wb = XLSX.read(new Uint8Array(ev.target.result), { type:"array", cellDates:true });
        procesar(leerFilas(wb, XLSX));
      } catch (err) { setError("No se pudo leer el archivo: "+err.message); setPrev(null); }
    };
    rd.readAsArrayBuffer(file); e.target.value="";
  }

  function confirmar() {
    setReportes([...reportes, ...prev.nuevos]);
    addLog(`Importó ${prev.nuevos.length} reportes de DocuWare`);
    setResultado(prev.nuevos.length); setPrev(null);
  }
  const seriesEq = new Set(equipos.map(e=>String(e.serie||"").toUpperCase().trim()));
  const faltantes = (() => { const m={}; reportes.forEach(r=>{ if(!r.serie||seriesEq.has(r.serie)) return; if(!m[r.serie]||r.fecha>m[r.serie].fecha) m[r.serie]=r; }); return Object.values(m); })();
  function crearEquipos() {
    const hoyS = new Date().toISOString().split("T")[0];
    const estOp = estadosEquipo.find(e=>e.id==="operativo")?.id || estadosEquipo[0]?.id || "operativo";
    const estFuera = estadosEquipo.find(e=>e.id==="fuera_servicio")?.id || estOp;
    const cls = [...clientes]; const nuevosCl = [];
    const bonito = t => t.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase());
    const clienteDe = nombre => { const k=claveTxt(nombre); if(!k) return null; let c=cls.find(x=>{const ck=claveTxt(x.nombre);return ck&&(ck.includes(k)||k.includes(ck));}); if(!c){ c={id:uid(),nombre:bonito(nombre),contacto:"",correo:"",telefono:"",direccion:"",observaciones:"",etiqueta:etiquetasCliente[0]||"",diaCorteMes:1}; cls.push(c); nuevosCl.push(c);} return c; };
    const mods = [...(modelosPorTipo.Montacargas||[])]; const ubis = [...ubicaciones];
    const canon = (lista,v) => { if(!v) return ""; const k=claveTxt(v); const ex=lista.find(x=>claveTxt(x)===k); if(ex) return ex; lista.push(v); return v; };
    const nuevos = faltantes.map(r => { const c=clienteDe(r.cliente); return { id:uid(), tipo:"Montacargas", marca:"", modelo:canon(mods,r.modelo), serie:r.serie, horometro:r.horometro!=null?String(r.horometro):"", clienteId:c?c.id:"", ubicacion:canon(ubis,r.ubicacion), estado:/fuera/i.test(r.estatus)?estFuera:estOp, observaciones:"", esElectrico:false, bateriaAsignadaId:null, cargadorAsignadoId:null, esperandoRepuestos:false, historialEstado:[], fechaIngreso:hoyS, frecuenciaMant:freqDef||"" }; });
    if (nuevosCl.length) setClientes([...clientes, ...nuevosCl]);
    setEquipos([...equipos, ...nuevos]);
    setModelosPorTipo(p=>({...p, Montacargas:mods})); setUbicaciones(ubis);
    addLog(`Creó ${nuevos.length} equipos a partir de reportes de DocuWare`);
    setCreados({ equipos:nuevos.length, clientes:nuevosCl.length });
  }
  function borrarTodo() {
    if (!window.confirm(`¿Borrar los ${reportes.length} reportes importados? Las órdenes de trabajo y los equipos no se tocan.`)) return;
    setReportes([]); addLog("Borró todos los reportes importados");
  }

  return <div style={{display:"flex",flexDirection:"column",gap:14}}>
    <div style={{fontFamily:"DM Sans,sans-serif",color:"#94a3b8",fontSize:13,lineHeight:1.6}}>
      Subí el archivo exportado de DocuWare (<b>Excel .xlsx o CSV</b>, con las mismas columnas de la hoja BD_2026). Solo se lee texto. Podés subir reportes de cualquier fecha, incluso de meses o años atrás, para tener más historia y poder comparar. Los reportes que ya estaban cargados (mismo número de documento) se omiten, así que podés subir el mismo período más de una vez sin duplicar.
    </div>
    <div style={{fontFamily:"DM Sans,sans-serif",color:"#64748b",fontSize:12}}>Reportes ya cargados: <b style={{color:"#e2e8f0"}}>{reportes.length}</b></div>
    <Field label="Archivo (.xlsx, .xls o .csv)"><input type="file" accept=".xlsx,.xls,.csv" onChange={archivo} style={iS}/></Field>
    {error&&<div style={{background:"#7c2d1233",border:"1px solid #f97316",borderRadius:8,padding:"10px 12px",fontFamily:"DM Sans,sans-serif",color:"#fdba74",fontSize:12}}>⚠️ {error}</div>}
    {prev&&<>
      <SecLabel>Vista previa</SecLabel>
      <div style={{fontFamily:"DM Sans,sans-serif",fontSize:13,color:"#e2e8f0",lineHeight:1.7}}>
        <div>📄 Filas en el archivo: <b>{prev.total}</b></div>
        <div>✅ Reportes nuevos a importar: <b>{prev.nuevos.length}</b>{prev.desde&&<span style={{color:"#64748b"}}> ({prev.desde} a {prev.hasta})</span>}</div>
        {prev.dup>0&&<div>↩️ Ya cargados (se omiten): <b>{prev.dup}</b></div>}
        {prev.sinFecha>0&&<div style={{color:"#fdba74"}}>⚠️ Sin fecha válida (se omiten): <b>{prev.sinFecha}</b></div>}
        {prev.sinSerie>0&&<div style={{color:"#fdba74"}}>⚠️ Sin serie: <b>{prev.sinSerie}</b> (se importan, pero no se vinculan a un equipo)</div>}
        {prev.seriesSinEquipo.length>0&&<div style={{color:"#94a3b8"}}>ℹ️ {prev.seriesSinEquipo.length} series todavía no existen como equipo en la app (se importan igual).</div>}
      </div>
      <div style={{display:"flex",gap:10}}>
        <Btn disabled={prev.nuevos.length===0} onClick={confirmar}>Importar {prev.nuevos.length} reportes</Btn>
        <Btn variant="secondary" onClick={()=>setPrev(null)}>Cancelar</Btn>
      </div>
    </>}
    {resultado!==null&&<div style={{background:"#052e1633",border:"1px solid #22c55e",borderRadius:8,padding:"12px 14px",fontFamily:"DM Sans,sans-serif",color:"#86efac",fontSize:13}}>✅ Se importaron {resultado} reportes. Ya se ven en el tablero.<div style={{marginTop:10}}><Btn sm onClick={onClose}>Cerrar</Btn></div></div>}
    {faltantes.length>0&&<div style={{borderTop:"1px solid #1e293b",paddingTop:12,display:"flex",flexDirection:"column",gap:10}}>
      <SecLabel>Equipos que faltan en la app</SecLabel>
      <div style={{fontFamily:"DM Sans,sans-serif",fontSize:12,color:"#94a3b8",lineHeight:1.6}}>
        Hay <b style={{color:"#e2e8f0"}}>{faltantes.length}</b> series en los reportes que todavía no existen como equipo (por ejemplo: {faltantes.slice(0,4).map(r=>r.serie).join(", ")}…). Podés crearlos automáticamente con su modelo, cliente, ubicación y último horómetro. Se crean como tipo <b>Montacargas</b> y después los podés editar uno por uno.
      </div>
      <Field label="Preventivo cada (h) para todos (opcional, ej. 250)"><Input value={freqDef} onChange={e=>setFreqDef(e.target.value)} type="number" placeholder="Se puede completar después"/></Field>
      <div><Btn onClick={crearEquipos}>Crear {faltantes.length} equipos</Btn></div>
    </div>}
    {creados&&<div style={{background:"#052e1633",border:"1px solid #22c55e",borderRadius:8,padding:"12px 14px",fontFamily:"DM Sans,sans-serif",color:"#86efac",fontSize:13}}>✅ Se crearon {creados.equipos} equipos{creados.clientes>0?` y ${creados.clientes} cliente(s) nuevo(s)`:""}.</div>}
    {reportes.length>0&&<div style={{borderTop:"1px solid #1e293b",paddingTop:12}}><Btn variant="danger" sm onClick={borrarTodo}>🗑 Borrar todos los reportes importados</Btn></div>}
  </div>;
}

function AnalisisReportes({ reportes, desde, hasta, desdePrev, hastaPrev, mensual, usaFact, rango, clienteSel, onImportar }) {
  const key = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
  const hoy = new Date();
  const cK = clienteSel ? claveTxt(clienteSel.nombre) : null;
  const filtrar = (d,h) => reportes.filter(r => {
    const f = fechaLocal(r.fecha);
    if (f<d || f>=h) return false;
    if (!cK) return true;
    const rk = claveTxt(r.cliente);
    return rk.includes(cK) || cK.includes(rk);
  });
  const stats = lista => { const sv=lista.filter(r=>r.tipoMant); const p=sv.filter(r=>r.tipoMant==="preventivo").length; return { n:sv.length, p, c:sv.length-p, fuera:sv.filter(r=>/fuera/i.test(r.estatus)).length, rep:sv.filter(r=>r.repuesto).length, dano:sv.filter(r=>r.danoOperativo).length, sv }; };
  const reps = filtrar(desde,hasta);
  const ant = desdePrev ? stats(filtrar(desdePrev,hastaPrev)) : null;
  const serv = reps.filter(r=>r.tipoMant);
  const prev = serv.filter(r=>r.tipoMant==="preventivo").length;
  const corr = serv.length-prev;
  const pct = serv.length ? Math.round(prev/serv.length*100) : 0;
  const fuera = serv.filter(r=>/fuera/i.test(r.estatus)).length;
  const conRep = serv.filter(r=>r.repuesto).length;
  const dano = serv.filter(r=>r.danoOperativo).length;
  const garantia = serv.filter(r=>r.garantia).length;
  const insp = reps.length-serv.length;

  // serie de tiempo
  const buckets = {};
  serv.forEach(r=>{ const k = mensual ? r.fecha.slice(0,7) : r.fecha; const b=buckets[k]||(buckets[k]={p:0,c:0}); if(r.tipoMant==="preventivo") b.p++; else b.c++; });
  let claves;
  if (mensual) claves = Object.keys(buckets).sort();
  else { claves=[]; const fin=new Date(Math.min(hasta.getTime()-86400000, hoy.getTime())); for(let d=new Date(desde); d<=fin; d=new Date(d.getFullYear(),d.getMonth(),d.getDate()+1)) claves.push(key(d)); }
  const maxB = Math.max(1,...claves.map(k=>{const b=buckets[k]||{p:0,c:0};return b.p+b.c;}));

  const agrupar = (fn, top=10) => { const m={}; serv.forEach(r=>{ const l=fn(r); if(!l) return; const k=claveTxt(l); const b=m[k]||(m[k]={label:l,n:0,c:0}); b.n++; if(r.tipoMant==="correctivo") b.c++; }); return Object.values(m).sort((a,b)=>b.n-a.n).slice(0,top); };
  const porSerie = agrupar(r=>r.serie ? `${r.serie}${r.modelo?` · ${r.modelo}`:""}` : "");
  const porModelo = agrupar(r=>r.modelo);
  const porInspector = agrupar(r=>r.inspector);
  const porTrabajo = agrupar(r=>r.tipoTrabajo, 6);
  const porCausa = agrupar(r=>r.causa && !/^mantenimiento$/i.test(r.causa) ? r.causa : "");
  const porComp = agrupar(r=>r.componente, 6);

  const kpi = (l,v,c,s,a)=><Card style={{padding:"12px 14px"}}><div style={{fontFamily:"DM Sans,sans-serif",fontSize:10,color:"#64748b",fontWeight:700,textTransform:"uppercase"}}>{l}</div><div style={{fontFamily:"Syne,sans-serif",fontSize:24,fontWeight:800,color:c}}>{v}</div>{s&&<div style={{fontFamily:"DM Sans,sans-serif",fontSize:10,color:"#64748b"}}>{s}</div>}{a!=null&&<div style={{fontFamily:"DM Sans,sans-serif",fontSize:10,color:"#94a3b8",marginTop:2}}>Antes: {a} ({v-a>=0?"+":""}{v-a})</div>}</Card>;
  const lista = (titulo, items) => <div>
    <SecLabel>{titulo}</SecLabel>
    <Card style={{padding:"12px 16px"}}>
      {items.length===0?<EmptyState msg="Sin datos."/>:items.map(x=>(
        <div key={x.label} style={{marginBottom:9}}>
          <div style={{display:"flex",justifyContent:"space-between",gap:8,fontFamily:"DM Sans,sans-serif",fontSize:12,color:"#e2e8f0"}}><span style={{overflow:"hidden",textOverflow:"ellipsis"}}>{x.label}</span><span style={{flexShrink:0}}>{x.n} <span style={{color:"#64748b"}}>({x.c} corr.)</span></span></div>
          <div style={{height:6,background:"#0d1525",borderRadius:3,marginTop:3}}><div style={{width:`${Math.round(x.n/items[0].n*100)}%`,height:"100%",background:"#f97316",borderRadius:3}}/></div>
        </div>))}
    </Card>
  </div>;

  return <div style={{marginTop:8,marginBottom:24,paddingTop:16,borderTop:"1px solid #1e293b"}}>
    <SecLabel>Reportes de DocuWare{clienteSel?` · ${clienteSel.nombre}`:""}</SecLabel>
    {reportes.length===0 ? <Card><div style={{fontFamily:"DM Sans,sans-serif",color:"#94a3b8",fontSize:13}}>Todavía no hay reportes cargados. {onImportar?<Btn sm onClick={onImportar}>📥 Importar reportes</Btn>:"Pedile a un administrador que los importe."}</div></Card> : <>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(130px,1fr))",gap:10,marginBottom:16}}>
        {kpi("Reportes",serv.length,"#3b82f6",insp>0?`+${insp} inspecciones entrega/recibo`:null,ant&&ant.n)}
        {kpi("Preventivos",prev,"#22c55e",`${pct}%`,ant&&ant.p)}
        {kpi("Correctivos",corr,"#ef4444",null,ant&&ant.c)}
        {kpi("Fuera de servicio",fuera,"#dc2626","al momento del reporte",ant&&ant.fuera)}
        {kpi("Requirieron repuesto",conRep,"#f59e0b",null,ant&&ant.rep)}
        {kpi("Daño operativo",dano,"#f97316",null,ant&&ant.dano)}
        {kpi("En garantía",garantia,"#8b5cf6")}
      </div>
      <Card style={{padding:"14px 16px",marginBottom:16}}>
        {claves.length===0?<EmptyState msg="Sin reportes en este período."/>:
        <div style={{display:"flex",alignItems:"flex-end",gap:mensual?10:3,height:140,overflowX:"auto"}}>
          {claves.map(k=>{const b=buckets[k]||{p:0,c:0};const t=b.p+b.c;const h=v=>Math.round(v/maxB*100);
            return <div key={k} title={`${k}: ${b.p} preventivos, ${b.c} correctivos`} style={{flex:"1 0 "+(mensual?"36px":"12px"),display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"flex-end",height:"100%"}}>
              {t>0&&<div style={{fontSize:10,color:"#94a3b8",marginBottom:2}}>{t}</div>}
              <div style={{width:"100%",display:"flex",flexDirection:"column-reverse"}}><div style={{height:h(b.p),background:"#22c55e"}}/><div style={{height:h(b.c),background:"#ef4444"}}/></div>
              <div style={{fontSize:9,color:"#475569",marginTop:3,whiteSpace:"nowrap"}}>{mensual?k:k.slice(8)}</div>
            </div>;})}
        </div>}
      </Card>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(320px,1fr))",gap:16}}>
        {lista("Equipos con más reportes", porSerie)}
        {lista("Fallas por modelo", porModelo)}
        {lista("Causas más frecuentes", porCausa)}
        {lista("Tipo de trabajo", porTrabajo)}
        {lista("Reportes por inspector", porInspector)}
        {porComp.length>0&&lista("Componente (llantas)", porComp)}
      </div>
    </>}
  </div>;
}


// ── LLANTAS ───────────────────────────────────────────────────────────────────
const TIPOS_LL = { traccion:"Tracción", carga:"Carga", caster:"Caster", delantera:"Delantera", trasera:"Trasera" };
const LADOS_LL = { izq:"Izquierda", der:"Derecha", central:"Central", ambos:"Ambos", "?":"Sin especificar" };
const compacto = s => claveTxt(s).replace(/ /g,"");
const modeloClave = s => compacto(String(s||"").replace(/hand pallet electrico/ig,"").replace(/montacargas?/ig,""));

// Lee el texto de un reporte y devuelve los cambios de llanta que describe.
function detectarCambiosLlantas(r) {
  const evs = []; let idx = 0;
  String(r.trabajo||"").split(/[.;\n]+/).forEach(sentRaw => {
    const sent = sentRaw.trim(); if (!sent) return;
    const sl = sinAcentos(sent).toLowerCase();
    if (!/(llanta|llnata|rueda|caster|rodaja|goma)/.test(sl)) return;
    if (!/(instal|cambi|reemplaz|mont|coloc)/.test(sl)) return;
    if (/(requiere|necesita|requerir|solicit|pendiente|cotiz|recomend|se debe|falta)/.test(sl)) return;
    let prevEv = null;
    sl.split(/,| y | e /).forEach(cl => {
      const tieneLlanta = /(llanta|llnata|rueda)/.test(cl);
      if (!tieneLlanta && /(balinera|rodamiento|tornillo|eje |buje|horquilla|cojinete|\brin\b|rines)/.test(cl)) return;
      const tipo = /caster/.test(cl) ? "caster" : /tracci/.test(cl) ? "traccion" : /delanter/.test(cl) ? "delantera" : /traser/.test(cl) ? "trasera" : /carga/.test(cl) ? "carga" : null;
      const izq = /izquierd/.test(cl), der = /derech/.test(cl);
      if (!tipo) { if (prevEv && prevEv.lado==="?" && (izq||der)) prevEv.lado = izq&&der?"ambos":izq?"izq":"der"; return; }
      const m = cl.match(/(?:^|\s)([1-4])\s*(?:llanta|llnata|rueda|de caster|de carga|de traccion)/);
      const cant = m ? Number(m[1]) : /(ambos|ambas|las dos|los dos|\bdos\b)/.test(cl) ? 2 : 1;
      let lado = tipo==="traccion" ? "central" : (izq&&der) || cant>=2 ? "ambos" : izq ? "izq" : der ? "der" : "?";
      prevEv = { id:`${r.numero}#${idx++}`, numero:r.numero, fecha:r.fecha, serie:r.serie, modelo:r.modelo, cliente:r.cliente, horometro:r.horometro, tipo, lado, cant, texto:sent.slice(0,220) };
      evs.push(prevEv);
    });
  });
  return evs;
}

function buscarVida(catalogo, modelo, tipo) {
  const k = modeloClave(modelo); if (!k) return null;
  const delTipo = catalogo.filter(c=>c.tipo===tipo && Number(c.vida)>0);
  let c = delTipo.find(x=>x.clave===k);
  if (!c) c = delTipo.filter(x=>x.clave && (k.startsWith(x.clave)||x.clave.startsWith(k))).sort((a,b)=>b.clave.length-a.clave.length)[0];
  return c || null;
}

// Calcula, para cada cambio de llanta, cuántas horas duró la llanta que se retiró.
function calcularLlantas(reportes, cfg) {
  const catalogo = cfg?.catalogo || [], corr = cfg?.correcciones || {};
  const inst = [];
  reportes.forEach(r => detectarCambiosLlantas(r).forEach(ev => {
    const c = corr[ev.id] || {};
    if (c.excluir) return;
    const lado = c.lado || ev.lado;
    const pos = ev.tipo==="traccion" ? ["central"] : lado==="ambos" ? ["izq","der"] : (lado==="izq"||lado==="der") ? [lado] : [];
    if (!pos.length) { inst.push({ ...ev, lado, pos:null, estado:"pendiente" }); return; }
    pos.forEach(p => inst.push({ ...ev, lado, pos:p, hInst:c.hInst!=null&&c.hInst!==""?Number(c.hInst):null }));
  }));
  const grupos = {};
  inst.filter(i=>i.pos).forEach(i => { const k=`${i.serie}|${i.tipo}|${i.pos}`; (grupos[k]||(grupos[k]=[])).push(i); });
  Object.values(grupos).forEach(g => {
    g.sort((a,b)=>a.fecha.localeCompare(b.fecha) || (a.horometro??0)-(b.horometro??0));
    g.forEach((i,n) => {
      const base = n>0 ? g[n-1].horometro : i.hInst;
      const horas = (base!=null && i.horometro!=null) ? i.horometro-base : null;
      i.horas = horas!=null && horas>0 ? Math.round(horas*10)/10 : null;
      i.base = i.horas==null ? "sinBase" : null;
      const v = buscarVida(catalogo, i.modelo, i.tipo);
      i.vida = v ? Number(v.vida) : null; i.costo = v && Number(v.costo)>0 ? Number(v.costo) : null;
      if (i.horas==null) { i.estado="sinBase"; return; }
      if (!i.vida) { i.estado="sinVida"; return; }
      i.consumido = i.horas/i.vida;
      i.estado = i.consumido>=1 ? "completa" : "antes";
      if (i.estado==="antes") { i.descPct = Math.round(i.consumido*100); i.clientePct = 100-i.descPct; i.monto = i.costo ? Math.round(i.costo*(1-i.consumido)*100)/100 : null; }
    });
  });
  return inst.sort((a,b)=>b.fecha.localeCompare(a.fecha));
}

function periodoDe(rango, offset, corte) {
  const hoy = new Date();
  if (rango==="fact") { let m = (hoy.getDate()>=corte?hoy.getMonth():hoy.getMonth()-1)-offset; return { desde:new Date(hoy.getFullYear(),m,corte), hasta:new Date(hoy.getFullYear(),m+1,corte) }; }
  if (rango==="anio") { const y=hoy.getFullYear()-offset; return { desde:new Date(y,0,1), hasta:new Date(y+1,0,1) }; }
  if (rango==="todo") return { desde:new Date(2000,0,1), hasta:new Date(hoy.getFullYear()+5,0,1) };
  const hasta = new Date(hoy.getFullYear(),hoy.getMonth(),hoy.getDate()+1-offset*30);
  return { desde:new Date(hasta.getFullYear(),hasta.getMonth(),hasta.getDate()-30), hasta };
}

function Llantas({ setModulo }) {
  const { reportes, clientes, llantasCfg, setLlantasCfg, user, addLog } = useApp();
  const esAdmin = user.rol==="admin";
  const [clienteF, setClienteF] = useState("todos");
  const [rango, setRango] = useState("anio");
  const [offset, setOffset] = useState(0);
  const [verTodos, setVerTodos] = useState(false);
  const [msg, setMsg] = useState("");
  const clienteSel = clienteF==="todos" ? null : clientes.find(c=>String(c.id)===clienteF);
  const corte = clienteSel ? Math.min(31, Math.max(1, Number(clienteSel.diaCorteMes)||1)) : 1;
  const rEf = rango==="fact" && !clienteSel ? "30" : rango;
  const { desde, hasta } = periodoDe(rEf, offset, corte);
  const todas = calcularLlantas(reportes, llantasCfg);
  const cK = clienteSel ? claveTxt(clienteSel.nombre) : null;
  const filas = todas.filter(f => { const d=fechaLocal(f.fecha); if (d<desde||d>=hasta) return false; if (!cK) return true; const rk=claveTxt(f.cliente); return rk.includes(cK)||cK.includes(rk); });
  const pendientes = filas.filter(f=>f.estado==="pendiente");
  const calc = filas.filter(f=>f.estado!=="pendiente");
  const antes = filas.filter(f=>f.estado==="antes");
  const completas = filas.filter(f=>f.estado==="completa").length;
  const sinBase = filas.filter(f=>f.estado==="sinBase").length;
  const sinVida = filas.filter(f=>f.estado==="sinVida");
  const montoTotal = antes.reduce((s,f)=>s+(f.monto||0),0);
  const hayCosto = antes.some(f=>f.monto!=null);
  const setCorr = (id, patch) => setLlantasCfg(p=>({ ...p, correcciones:{ ...p.correcciones, [id]:{ ...(p.correcciones[id]||{}), ...patch } } }));
  const setVida = (modelo, tipo, vida, costo) => setLlantasCfg(p=>{ const clave=modeloClave(modelo); const cat=[...p.catalogo]; const i=cat.findIndex(c=>c.clave===clave&&c.tipo===tipo); const nuevo={ modelo, clave, tipo, vida:Number(vida)||0, costo:Number(costo)||0 }; if(i>=0) cat[i]={...cat[i],...nuevo}; else cat.push(nuevo); return { ...p, catalogo:cat }; });
  const faltanVida = []; { const vistos=new Set(); sinVida.forEach(f=>{ const k=modeloClave(f.modelo)+"|"+f.tipo; if(!vistos.has(k)){ vistos.add(k); faltanVida.push({modelo:f.modelo,tipo:f.tipo}); } }); }

  function importarCatalogo(e) {
    const file = e.target.files[0]; if (!file) return;
    const rd = new FileReader();
    rd.onload = async ev => {
      try {
        const XLSX = await import("xlsx");
        const wb = XLSX.read(new Uint8Array(ev.target.result), { type:"array" });
        const nombre = wb.SheetNames.find(n=>/cat[aá]logo/i.test(n)) || wb.SheetNames[0];
        const filasX = XLSX.utils.sheet_to_json(wb.Sheets[nombre], { header:1, defval:"" });
        const hi = filasX.findIndex(r=>r.some(c=>claveTxt(c)==="modelo") && r.some(c=>/vida/.test(claveTxt(c))));
        if (hi<0) { setMsg('No encontré las columnas "Modelo", "Tipo" y "Vida Útil".'); return; }
        const cab = filasX[hi].map(c=>claveTxt(c));
        const cm=cab.indexOf("modelo"), ct=cab.indexOf("tipo"), cv=cab.findIndex(c=>/vida/.test(c));
        const map = {}; 
        filasX.slice(hi+1).forEach(r=>{ const modelo=String(r[cm]||"").trim(); const tipo=claveTxt(r[ct]); const vida=Number(r[cv]); if(!modelo||!TIPOS_LL[tipo]||!(vida>0)) return; map[modeloClave(modelo)+"|"+tipo]={ modelo, clave:modeloClave(modelo), tipo, vida, costo:0 }; });
        const nuevos = Object.values(map);
        setLlantasCfg(p=>{ const cat=[...p.catalogo]; nuevos.forEach(n=>{ const i=cat.findIndex(c=>c.clave===n.clave&&c.tipo===n.tipo); if(i>=0) cat[i]={...cat[i],vida:n.vida}; else cat.push(n); }); return {...p,catalogo:cat}; });
        addLog(`Importó catálogo de llantas (${nuevos.length} modelos/tipos)`);
        setMsg(`✅ Catálogo importado: ${nuevos.length} combinaciones de modelo y tipo de llanta.`);
      } catch (err) { setMsg("No se pudo leer el archivo: "+err.message); }
    };
    rd.readAsArrayBuffer(file); e.target.value="";
  }
  async function descargar() {
    const XLSX = await import("xlsx");
    const datos = calc.map(f=>({ Fecha:f.fecha, Cliente:f.cliente, Serie:f.serie, Modelo:f.modelo, Llanta:TIPOS_LL[f.tipo], Lado:LADOS_LL[f.pos]||"", "Horas de uso":f.horas??"", "Vida útil (h)":f.vida??"", "% consumido":f.consumido!=null?Math.round(f.consumido*100):"", "Descuento %":f.descPct??"", "Cliente paga %":f.clientePct??"", "Costo llanta":f.costo??"", "Monto a cobrar":f.monto??"", Estado:({completa:"Vida completa",antes:"Antes de tiempo",sinBase:"Sin cambio previo",sinVida:"Sin vida útil"})[f.estado], "N° reporte":f.numero, Texto:f.texto }));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(datos.length?datos:[{}]), "Llantas");
    XLSX.writeFile(wb, `Control_llantas_${new Date().toISOString().slice(0,10)}.xlsx`);
  }

  const colorEst = { completa:"#22c55e", antes:"#ef4444", sinBase:"#64748b", sinVida:"#f59e0b" };
  const lbl = { completa:"Vida completa", antes:"Antes de tiempo", sinBase:"Sin cambio previo", sinVida:"Sin vida útil" };
  const pill = (v,l)=><button key={v} onClick={()=>{setRango(v);setOffset(0);}} style={{padding:"4px 14px",borderRadius:20,border:`1px solid ${rango===v?"#f97316":"#1e293b"}`,background:rango===v?"#f9731622":"transparent",color:rango===v?"#f97316":"#64748b",cursor:"pointer",fontSize:12,fontFamily:"DM Sans,sans-serif",fontWeight:600}}>{l}</button>;
  const kpi=(l,v,c,s)=><Card style={{padding:"12px 14px"}}><div style={{fontFamily:"DM Sans,sans-serif",fontSize:10,color:"#64748b",fontWeight:700,textTransform:"uppercase"}}>{l}</div><div style={{fontFamily:"Syne,sans-serif",fontSize:24,fontWeight:800,color:c}}>{v}</div>{s&&<div style={{fontFamily:"DM Sans,sans-serif",fontSize:10,color:"#64748b"}}>{s}</div>}</Card>;
  const th = {padding:"8px 10px",fontWeight:700,whiteSpace:"nowrap"}, td = {padding:"8px 10px",whiteSpace:"nowrap"};
  const mostradas = verTodos ? calc : calc.slice(0,100);

  return <div>
    <PageHeader title="Control de llantas" sub={rango!=="todo"?`${fmt(desde.toISOString())} al ${fmt(new Date(hasta.getTime()-86400000).toISOString())}`:"Todo el historial"} onBack={()=>setModulo("dashboard")} action={<Btn variant="secondary" sm onClick={descargar}>⬇️ Descargar Excel</Btn>}/>
    <div style={{fontFamily:"DM Sans,sans-serif",fontSize:12,color:"#94a3b8",lineHeight:1.6,marginBottom:14}}>
      Se calcula con los <b>reportes importados de DocuWare</b>: la app lee el texto de cada reporte, detecta los cambios de llanta y mide cuántas horas duró la llanta que se retiró (diferencia de horómetro con el cambio anterior en la misma posición). <b>Regla:</b> si la llanta duró menos que su vida útil, el descuento es el % de vida que sí cubrió (500 de 2000 h = 25%) y el cliente paga el resto.
    </div>
    <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center",marginBottom:12}}>
      {pill("30","30 días")}{pill("anio","Este año")}{pill("todo","Todo")}{clienteSel&&pill("fact",`Facturación (corte ${corte})`)}
      <select style={{...iS,width:"auto",padding:"4px 10px",fontSize:12}} value={clienteF} onChange={e=>setClienteF(e.target.value)}>
        <option value="todos">Todos los clientes</option>
        {[...clientes].sort((a,b)=>String(a.nombre).localeCompare(String(b.nombre),"es",{sensitivity:"base"})).map(c=><option key={c.id} value={String(c.id)}>{c.nombre}</option>)}
      </select>
    </div>
    {rango!=="todo"&&<div style={{display:"flex",gap:8,alignItems:"center",marginBottom:14,flexWrap:"wrap",fontFamily:"DM Sans,sans-serif",fontSize:12,color:"#94a3b8"}}>
      <Btn variant="secondary" sm onClick={()=>setOffset(o=>o+1)}>← Anterior</Btn><span>{offset===0?"Período actual":`Hace ${offset} período${offset>1?"s":""}`}</span>{offset>0&&<Btn variant="secondary" sm onClick={()=>setOffset(o=>o-1)}>Siguiente →</Btn>}
    </div>}
    {reportes.length===0&&<EmptyState msg="Primero importá reportes de DocuWare en Mantenimiento → Importar reportes."/>}

    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))",gap:10,marginBottom:18}}>
      {kpi("Cambios de llanta",filas.length,"#3b82f6")}
      {kpi("Antes de tiempo",antes.length,"#ef4444","con descuento")}
      {kpi("Vida completa",completas,"#22c55e")}
      {kpi("Sin cambio previo",sinBase,"#64748b","no se puede medir")}
      {kpi("Sin especificar lado",pendientes.length,"#f59e0b","por aclarar")}
      {hayCosto&&kpi("Cliente paga",`$${montoTotal.toFixed(2)}`,"#8b5cf6","según costos cargados")}
    </div>

    {pendientes.length>0&&<><SecLabel>Pendientes de aclarar el lado ({pendientes.length})</SecLabel>
      <Card style={{padding:"10px 14px",marginBottom:18}}>
        <div style={{fontFamily:"DM Sans,sans-serif",fontSize:11,color:"#64748b",marginBottom:8}}>El reporte no dice si la llanta es izquierda o derecha. {esAdmin?"Elegí el lado (queda guardado) o excluí el cambio si no era una llanta.":"Un administrador puede aclararlo."}</div>
        {pendientes.slice(0,40).map(f=><div key={f.id} style={{display:"flex",gap:10,alignItems:"center",flexWrap:"wrap",padding:"8px 0",borderTop:"1px solid #1e293b",fontFamily:"DM Sans,sans-serif",fontSize:12,color:"#e2e8f0"}}>
          <div style={{flex:"1 1 320px"}}><b style={{color:"#f97316"}}><SerieLink serie={f.serie}/></b> · {TIPOS_LL[f.tipo]} · {fmt(fechaLocal(f.fecha).toISOString())} · Rep. {f.numero}<div style={{color:"#64748b",fontSize:11}}>{f.texto}</div></div>
          {esAdmin&&<div style={{display:"flex",gap:6}}>{[["izq","Izq."],["der","Der."],["ambos","Ambos"]].map(([v,l])=><Btn key={v} variant="secondary" sm onClick={()=>setCorr(f.id,{lado:v})}>{l}</Btn>)}<Btn variant="danger" sm onClick={()=>setCorr(f.id,{excluir:true})}>Excluir</Btn></div>}
        </div>)}
        {pendientes.length>40&&<div style={{fontSize:11,color:"#64748b",marginTop:6}}>Mostrando 40 de {pendientes.length}.</div>}
      </Card></>}

    <SecLabel>Cambios de llantas ({calc.length})</SecLabel>
    <Card style={{padding:0,overflowX:"auto",marginBottom:8}}>
      {calc.length===0?<EmptyState msg="No hay cambios de llanta en este período."/>:
      <table style={{width:"100%",borderCollapse:"collapse",fontFamily:"DM Sans,sans-serif",fontSize:12,minWidth:820}}>
        <thead><tr style={{background:"#070d1a",color:"#64748b",textAlign:"left"}}>{["Fecha","Serie","Modelo","Llanta","Horas de uso","Vida (h)","% consumido","Descuento","Cliente paga","Monto","Rep."].map(h=><th key={h} style={th}>{h}</th>)}</tr></thead>
        <tbody>{mostradas.map((f,i)=><tr key={f.id+f.pos+i} title={f.texto} style={{borderTop:"1px solid #1e293b",color:"#e2e8f0"}}>
          <td style={td}>{fmt(fechaLocal(f.fecha).toISOString())}</td><td style={{...td,color:"#f97316",fontWeight:700}}><SerieLink serie={f.serie}/></td><td style={td}>{f.modelo}</td>
          <td style={td}>{TIPOS_LL[f.tipo]}{f.pos!=="central"?` · ${LADOS_LL[f.pos]}`:""}</td>
          <td style={td}>{f.horas??"—"}</td><td style={td}>{f.vida??"—"}</td>
          <td style={td}>{f.estado==="sinBase"?<Badge color="#64748b" sm>Sin cambio previo</Badge>:f.estado==="sinVida"?<Badge color="#f59e0b" sm>Sin vida útil</Badge>:<Badge color={colorEst[f.estado]} sm>{Math.round(f.consumido*100)}%</Badge>}</td>
          <td style={td}>{f.descPct!=null?`${f.descPct}%`:"—"}</td><td style={td}>{f.clientePct!=null?`${f.clientePct}%`:"—"}</td>
          <td style={td}>{f.monto!=null?`$${f.monto.toFixed(2)}`:"—"}</td><td style={td}>{f.numero}</td></tr>)}</tbody>
      </table>}
    </Card>
    {calc.length>100&&<div style={{marginBottom:18}}><Btn variant="secondary" sm onClick={()=>setVerTodos(v=>!v)}>{verTodos?"Ver menos":`Ver los ${calc.length}`}</Btn></div>}

    <SecLabel>Vida útil y costo por modelo</SecLabel>
    <Card style={{padding:"12px 16px",marginBottom:24}}>
      {esAdmin&&<div style={{display:"flex",gap:10,alignItems:"center",flexWrap:"wrap",marginBottom:10}}>
        <label style={{fontFamily:"DM Sans,sans-serif",fontSize:12,color:"#94a3b8"}}>Importar el "Catálogo de Llantas" del Excel de tu jefe: <input type="file" accept=".xlsx,.xls" onChange={importarCatalogo} style={{...iS,width:"auto",marginLeft:6}}/></label>
      </div>}
      {msg&&<div style={{fontFamily:"DM Sans,sans-serif",fontSize:12,color:"#86efac",marginBottom:8}}>{msg}</div>}
      {faltanVida.length>0&&<div style={{marginBottom:12}}>
        <div style={{fontFamily:"DM Sans,sans-serif",fontSize:12,color:"#fdba74",marginBottom:6}}>⚠️ Faltan vidas útiles para estos modelos (sin ellas no se calcula el porcentaje):</div>
        {faltanVida.map(x=><FilaVida key={x.modelo+x.tipo} modelo={x.modelo} tipo={x.tipo} vida="" costo="" editable={esAdmin} onGuardar={setVida}/>)}
      </div>}
      {(llantasCfg.catalogo||[]).length===0?<div style={{fontFamily:"DM Sans,sans-serif",fontSize:12,color:"#64748b"}}>Todavía no hay vidas útiles cargadas.</div>:
        [...llantasCfg.catalogo].sort((a,b)=>String(a.modelo).localeCompare(String(b.modelo),"es")||a.tipo.localeCompare(b.tipo)).map(c=><FilaVida key={c.clave+c.tipo} modelo={c.modelo} tipo={c.tipo} vida={c.vida} costo={c.costo||""} editable={esAdmin} onGuardar={setVida}/>)}
    </Card>
  </div>;
}

function FilaVida({ modelo, tipo, vida, costo, editable, onGuardar }) {
  const [v, setV] = useState(vida); const [c, setC] = useState(costo);
  const sucio = String(v)!==String(vida) || String(c)!==String(costo);
  return <div style={{display:"flex",gap:10,alignItems:"center",flexWrap:"wrap",padding:"5px 0",borderTop:"1px solid #1e293b",fontFamily:"DM Sans,sans-serif",fontSize:12,color:"#e2e8f0"}}>
    <div style={{flex:"1 1 220px"}}>{modelo} · <b>{TIPOS_LL[tipo]}</b></div>
    <input disabled={!editable} style={{...iS,width:90,padding:"4px 8px"}} type="number" placeholder="Vida (h)" value={v} onChange={e=>setV(e.target.value)}/>
    <input disabled={!editable} style={{...iS,width:110,padding:"4px 8px"}} type="number" placeholder="Costo ($)" value={c} onChange={e=>setC(e.target.value)}/>
    {editable&&sucio&&<Btn sm onClick={()=>onGuardar(modelo,tipo,v,c)}>Guardar</Btn>}
  </div>;
}


// ── REPUESTOS PRESTADOS ───────────────────────────────────────────────────────
const ESTADOS_PREST = [
  { id:"pendiente", label:"Pendiente de pedir", color:"#ef4444" },
  { id:"pedida",    label:"Pedida",             color:"#f59e0b" },
  { id:"repuesta",  label:"Repuesta",           color:"#22c55e" },
];
const localKey = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const diasPrestamo = p => Math.max(0, Math.floor(((p.estado==="repuesta"&&p.fechaRepuesta?fechaLocal(p.fechaRepuesta):new Date()) - fechaLocal(p.fecha))/86400000));
const llegadaVencida = p => p.estado==="pedida" && p.fechaEstimada && fechaLocal(p.fechaEstimada) < new Date(new Date().getFullYear(),new Date().getMonth(),new Date().getDate());

function PrestamosRepuestos({ setModulo }) {
  const { prestamos, setPrestamos, equipos, clientes, user, addLog } = useApp();
  const esAdmin = user.rol==="admin";
  const [filtro, setFiltro] = useState("abiertos");
  const [form, setForm] = useState(null);
  const eqDe = id => equipos.find(e=>e.id===id);
  const nuevo = () => ({ fecha:localKey(new Date()), donanteId:null, receptoraId:null, parte:"", descripcion:"", cantidad:1, estado:"pendiente", pedidoOracle:"", fechaEstimada:"", notas:"" });

  function guardar(f) {
    if (!f.donanteId || !f.receptoraId) { alert("Elegí la máquina donante y la receptora."); return; }
    if (f.donanteId===f.receptoraId) { alert("La donante y la receptora no pueden ser la misma máquina."); return; }
    if (!f.parte.trim() && !f.descripcion.trim()) { alert("Escribí el número de parte o la descripción del repuesto."); return; }
    const d = eqDe(f.donanteId), r = eqDe(f.receptoraId);
    if (f.id) { setPrestamos(prestamos.map(p=>p.id===f.id?{...p,...f}:p)); addLog(`Editó préstamo de repuesto ${f.parte||f.descripcion}`); }
    else { setPrestamos([...prestamos,{...f,id:uid(),creadoPor:user.id}]); addLog(`Registró repuesto prestado ${f.parte||f.descripcion}: ${d?.serie} → ${r?.serie}`); }
    setForm(null);
  }
  function cambiarEstado(p, estado) {
    setPrestamos(prestamos.map(x=>x.id===p.id?{...x,estado,fechaRepuesta:estado==="repuesta"?localKey(new Date()):""}:x));
    addLog(`Repuesto prestado ${p.parte||p.descripcion}: ${estado}`);
  }
  function eliminar(p) {
    if (!window.confirm("¿Eliminar este registro de repuesto prestado?")) return;
    setPrestamos(prestamos.filter(x=>x.id!==p.id)); addLog(`Eliminó préstamo de repuesto ${p.parte||p.descripcion}`);
  }

  const abiertos = prestamos.filter(p=>p.estado!=="repuesta");
  const vencidas = abiertos.filter(llegadaVencida).length;
  const masAntiguo = abiertos.length ? Math.max(...abiertos.map(diasPrestamo)) : 0;
  const lista = prestamos.filter(p=>filtro==="todos"||(filtro==="abiertos"?p.estado!=="repuesta":p.estado===filtro))
    .sort((a,b)=>(a.estado==="repuesta")-(b.estado==="repuesta") || a.fecha.localeCompare(b.fecha));
  const pill = (v,l)=><button key={v} onClick={()=>setFiltro(v)} style={{padding:"4px 14px",borderRadius:20,border:`1px solid ${filtro===v?"#f97316":"#1e293b"}`,background:filtro===v?"#f9731622":"transparent",color:filtro===v?"#f97316":"#64748b",cursor:"pointer",fontSize:12,fontFamily:"DM Sans,sans-serif",fontWeight:600}}>{l}</button>;
  const kpi=(l,v,c,s)=><Card style={{padding:"12px 14px"}}><div style={{fontFamily:"DM Sans,sans-serif",fontSize:10,color:"#64748b",fontWeight:700,textTransform:"uppercase"}}>{l}</div><div style={{fontFamily:"Syne,sans-serif",fontSize:24,fontWeight:800,color:c}}>{v}</div>{s&&<div style={{fontFamily:"DM Sans,sans-serif",fontSize:10,color:"#64748b"}}>{s}</div>}</Card>;

  return <div>
    <PageHeader title="Repuestos prestados" sub="Piezas que una máquina le prestó a otra y falta reponer" onBack={()=>setModulo("dashboard")} action={<Btn onClick={()=>setForm(nuevo())}>+ Registrar préstamo</Btn>}/>
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:10,marginBottom:16}}>
      {kpi("Por reponer",abiertos.length,"#ef4444")}
      {kpi("Pendientes de pedir",prestamos.filter(p=>p.estado==="pendiente").length,"#f97316")}
      {kpi("Pedidas",prestamos.filter(p=>p.estado==="pedida").length,"#f59e0b",vencidas>0?`${vencidas} con llegada vencida`:null)}
      {kpi("Más antiguo",`${masAntiguo} d`,masAntiguo>30?"#ef4444":masAntiguo>14?"#f59e0b":"#22c55e","sin reponer")}
    </div>
    <div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:14}}>
      {pill("abiertos","Por reponer")}{pill("pendiente","Pendientes de pedir")}{pill("pedida","Pedidas")}{pill("repuesta","Repuestas")}{pill("todos","Todos")}
    </div>
    {lista.length===0&&<EmptyState msg={prestamos.length===0?"Todavía no hay repuestos prestados registrados.":"No hay registros con este filtro."}/>}
    <div style={{display:"flex",flexDirection:"column",gap:10}}>
      {lista.map(p=>{
        const d=eqDe(p.donanteId), r=eqDe(p.receptoraId), est=ESTADOS_PREST.find(e=>e.id===p.estado), dias=diasPrestamo(p);
        const cd=clientes.find(c=>c.id===d?.clienteId);
        return <Card key={p.id} style={{borderLeft:`4px solid ${est.color}`}}>
          <div style={{display:"flex",justifyContent:"space-between",gap:10,flexWrap:"wrap",alignItems:"flex-start"}}>
            <div style={{flex:"1 1 320px"}}>
              <div style={{fontFamily:"Syne,sans-serif",fontWeight:700,color:"#f1f5f9",fontSize:14}}>{p.descripcion||"Repuesto"}{p.parte&&<span style={{fontFamily:"DM Sans,sans-serif",color:"#94a3b8",fontWeight:500,fontSize:12}}> · Parte {p.parte}</span>}{p.cantidad>1&&<span style={{color:"#94a3b8",fontSize:12}}> × {p.cantidad}</span>}</div>
              <div style={{fontFamily:"DM Sans,sans-serif",fontSize:12,color:"#e2e8f0",marginTop:4}}>
                <span style={{color:"#ef4444"}}>Donó:</span> <b style={{color:"#f97316"}}>{d?<SerieLink id={d.id}>{d.serie}</SerieLink>:"—"}</b> {d&&`(${d.marca||""} ${d.modelo||""})`.trim()}{cd&&<span style={{color:"#64748b"}}> · {cd.nombre}</span>}
                <span style={{color:"#64748b"}}> → </span>
                <span style={{color:"#22c55e"}}>Recibió:</span> <b style={{color:"#f97316"}}>{r?<SerieLink id={r.id}>{r.serie}</SerieLink>:"—"}</b> {r&&`(${r.marca||""} ${r.modelo||""})`.trim()}
              </div>
              <div style={{fontFamily:"DM Sans,sans-serif",fontSize:11,color:"#64748b",marginTop:4,display:"flex",gap:"2px 12px",flexWrap:"wrap"}}>
                <span>📅 {fmt(fechaLocal(p.fecha).toISOString())}</span>
                {p.pedidoOracle&&<span>🧾 Pedido Oracle: {p.pedidoOracle}</span>}
                {p.fechaEstimada&&<span style={{color:llegadaVencida(p)?"#ef4444":"#64748b"}}>🚚 Llegada estimada: {fmt(fechaLocal(p.fechaEstimada).toISOString())}{llegadaVencida(p)?" (vencida)":""}</span>}
                {p.estado==="repuesta"&&p.fechaRepuesta&&<span>✅ Repuesta: {fmt(fechaLocal(p.fechaRepuesta).toISOString())}</span>}
              </div>
              {p.notas&&<div style={{fontFamily:"DM Sans,sans-serif",fontSize:12,color:"#94a3b8",marginTop:6}}>{p.notas}</div>}
            </div>
            <div style={{display:"flex",flexDirection:"column",gap:6,alignItems:"flex-end"}}>
              <Badge color={est.color}>{est.label}</Badge>
              <span style={{fontFamily:"DM Sans,sans-serif",fontSize:11,color:p.estado==="repuesta"?"#64748b":dias>30?"#ef4444":dias>14?"#f59e0b":"#94a3b8"}}>{p.estado==="repuesta"?`Tardó ${dias} días`:`${dias} días sin reponer`}</span>
              <div style={{display:"flex",gap:6,flexWrap:"wrap",justifyContent:"flex-end"}}>
                {p.estado==="pendiente"&&<Btn variant="secondary" sm onClick={()=>setForm({...p,estado:"pedida"})}>Marcar pedida</Btn>}
                {p.estado!=="repuesta"&&<Btn variant="success" sm onClick={()=>cambiarEstado(p,"repuesta")}>✅ Repuesta</Btn>}
                {p.estado==="repuesta"&&<Btn variant="secondary" sm onClick={()=>cambiarEstado(p,"pendiente")}>Reabrir</Btn>}
                <Btn variant="secondary" sm onClick={()=>setForm({...p})}>✏️</Btn>
                {esAdmin&&<Btn variant="danger" sm onClick={()=>eliminar(p)}>🗑</Btn>}
              </div>
            </div>
          </div>
        </Card>;
      })}
    </div>
    {form&&<Modal title={form.id?"Editar repuesto prestado":"Registrar repuesto prestado"} onClose={()=>setForm(null)} wide><FormPrestamo data={form} equipos={equipos} clientes={clientes} onSave={guardar} onCancel={()=>setForm(null)}/></Modal>}
  </div>;
}

function FormPrestamo({ data, equipos, clientes, onSave, onCancel }) {
  const [f, setF] = useState(data); const set=(k,v)=>setF(p=>({...p,[k]:v}));
  return <div style={{display:"flex",flexWrap:"wrap",gap:14}}>
    <Field label="Máquina donante (la que prestó la pieza)"><BuscadorEquipo equipos={equipos} clientes={clientes} selected={f.donanteId} onSelect={id=>set("donanteId",id)}/></Field>
    <Field label="Máquina receptora (la que la recibió)"><BuscadorEquipo equipos={equipos} clientes={clientes} selected={f.receptoraId} onSelect={id=>set("receptoraId",id)}/></Field>
    <Field label="Número de parte" half><Input value={f.parte} onChange={e=>set("parte",e.target.value)} placeholder="Ej: 12345-AB"/></Field>
    <Field label="Cantidad" half><Input value={f.cantidad} onChange={e=>set("cantidad",Number(e.target.value)||1)} type="number"/></Field>
    <Field label="Descripción del repuesto"><Input value={f.descripcion} onChange={e=>set("descripcion",e.target.value)} placeholder="Ej: Timón, manguera hidráulica..."/></Field>
    <Field label="Fecha del préstamo" half><Input value={f.fecha} onChange={e=>set("fecha",e.target.value)} type="date"/></Field>
    <Field label="Estado de la reposición" half><Sel value={f.estado} onChange={e=>set("estado",e.target.value)} options={ESTADOS_PREST.map(e=>({v:e.id,l:e.label}))}/></Field>
    <Field label="N° de pedido en Oracle" half><Input value={f.pedidoOracle} onChange={e=>set("pedidoOracle",e.target.value)} placeholder="Opcional"/></Field>
    <Field label="Llegada estimada" half><Input value={f.fechaEstimada} onChange={e=>set("fechaEstimada",e.target.value)} type="date"/></Field>
    <Field label="Notas"><Input value={f.notas} onChange={e=>set("notas",e.target.value)} textarea placeholder="Por qué se prestó, cuándo llega el repuesto, etc."/></Field>
    <div style={{display:"flex",gap:10,width:"100%",marginTop:4}}><Btn onClick={()=>onSave({...f,fechaRepuesta:f.estado==="repuesta"?(f.fechaRepuesta||localKey(new Date())):""})}>Guardar</Btn><Btn variant="secondary" onClick={onCancel}>Cancelar</Btn></div>
  </div>;
}

function RepuestosDeEquipo({ equipoId }) {
  const { prestamos, equipos } = useApp();
  const donados = prestamos.filter(p=>p.donanteId===equipoId), recibidos = prestamos.filter(p=>p.receptoraId===equipoId);
  if (!donados.length && !recibidos.length) return null;
  const serie = id => equipos.find(e=>e.id===id)?.serie || "—";
  const fila = (p, texto) => { const est=ESTADOS_PREST.find(e=>e.id===p.estado); return <div key={p.id} style={{display:"flex",justifyContent:"space-between",gap:8,padding:"6px 0",borderTop:"1px solid #1e293b",fontFamily:"DM Sans,sans-serif",fontSize:12,color:"#e2e8f0"}}><span>{p.descripcion||"Repuesto"}{p.parte&&` · ${p.parte}`} <span style={{color:"#64748b"}}>{texto}</span></span><Badge color={est.color} sm>{est.label}</Badge></div>; };
  return <div style={{marginBottom:20}}>
    <SecLabel>Repuestos prestados</SecLabel>
    <Card style={{padding:"10px 14px"}}>
      {donados.map(p=>fila(p,`→ prestado a ${serie(p.receptoraId)}`))}
      {recibidos.map(p=>fila(p,`← recibido de ${serie(p.donanteId)}`))}
    </Card>
  </div>;
}

// ── OPERATIVIDAD ──────────────────────────────────────────────────────────────
function Operatividad({ setModulo }) {
  const { clientes, equipos, estadosEquipo } = useApp();
  const [clienteOp, setClienteOp] = useState("alquiler");
  const [mes, setMes] = useState(()=>{
    const hoy=new Date(); return `${hoy.getFullYear()}-${String(hoy.getMonth()+1).padStart(2,"0")}`;
  });
  function calcOpCliente(cliente) {
    const eqsCli = equipos.filter(e=>e.clienteId===cliente.id && e.tipo!=="Batería" && e.tipo!=="Cargador");
    if (!eqsCli.length) return { pct:100, equipos:[] };
    const diaCorte = Math.min(31, Math.max(1, cliente.diaCorteMes || 1));
    const [anio,mesN]=mes.split("-").map(Number);
    // El período del mes seleccionado va desde el día de corte de ese mes
    // hasta el día de corte (exclusive) del mes siguiente. Con corte=1 esto
    // coincide con el mes calendario normal.
    const inicioMes=new Date(anio,mesN-1,diaCorte,0,0,0,0);
    const finMes=new Date(anio,mesN,diaCorte,0,0,0,0);
    const hoy=new Date();
    const finEfectivo = hoy<finMes ? hoy : finMes;
    const diasTranscurridos = Math.max(0.0001,(finEfectivo-inicioMes)/86400000);

    const eqsCalc = eqsCli.map(eq=>{
      // No contar días previos a que el equipo existiera en el sistema.
      const ingreso = eq.fechaIngreso ? new Date(eq.fechaIngreso) : inicioMes;
      const inicioEq = ingreso > inicioMes ? ingreso : inicioMes;
      const diasTranscurridosEq = Math.max(0.0001,(finEfectivo-inicioEq)/86400000);
      const { diasInoperativo } = reconstruirDiasEstado(eq.historialEstado, eq.estado, inicioEq, finEfectivo);
      const diasInop = Math.min(diasInoperativo, diasTranscurridosEq);
      const pct=Math.max(0,Math.round(((diasTranscurridosEq-diasInop)/diasTranscurridosEq)*100));
      return { ...eq, diasInop: Math.round(diasInop*10)/10, pct };
    });

    const pctGlobal=Math.round(eqsCalc.reduce((s,e)=>s+e.pct,0)/eqsCalc.length);
    return { pct:pctGlobal, equipos:eqsCalc };
  }

  const clientesFiltrados = clientes
    .filter(c=>clienteOp==="alquiler" ? c.etiqueta==="Alquiler" : clienteOp==="todos" ? true : String(c.id)===clienteOp)
    .map(c=>({ ...c, ...calcOpCliente(c) }))
    .sort((a,b)=>b.pct-a.pct);

  function colorPct(p){ return p>=90?"#22c55e":p>=70?"#f59e0b":"#ef4444"; }

  return <div>
    <PageHeader title="Operatividad de clientes" sub="Porcentaje de operación en el mes (período de facturación de cada cliente)" onBack={()=>setModulo("dashboard")}/>

    <div style={{display:"flex",gap:12,marginBottom:20,flexWrap:"wrap",alignItems:"center"}}>
      <div style={{display:"flex",gap:6,alignItems:"center"}}>
        <span style={{fontFamily:"DM Sans,sans-serif",fontSize:11,color:"#64748b",fontWeight:600,textTransform:"uppercase"}}>Mes:</span>
        <input type="month" style={{...iS,width:"auto",padding:"6px 10px"}} value={mes} onChange={e=>setMes(e.target.value)}/>
      </div>
      <div style={{display:"flex",gap:6,alignItems:"center"}}>
        <span style={{fontFamily:"DM Sans,sans-serif",fontSize:11,color:"#64748b",fontWeight:600,textTransform:"uppercase"}}>Cliente:</span>
        <select style={{...iS,width:"auto",padding:"6px 10px"}} value={clienteOp} onChange={e=>setClienteOp(e.target.value)}>
          <option value="alquiler">Clientes de alquiler</option>
          <option value="todos">Todos los clientes</option>
          {[...clientes].sort((a,b)=>String(a.nombre).localeCompare(String(b.nombre),"es",{sensitivity:"base"})).map(c=><option key={c.id} value={String(c.id)}>{c.nombre}</option>)}
        </select>
      </div>
    </div>

    <div style={{display:"flex",flexDirection:"column",gap:16}}>
      {clientesFiltrados.map(c=>(
        <Card key={c.id}>
          {/* Cabecera cliente */}
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
            <div style={{display:"flex",alignItems:"center",gap:10}}>
              <div>
                <div style={{fontFamily:"Syne,sans-serif",fontWeight:700,color:"#f1f5f9",fontSize:16}}>{c.nombre}</div>
                {c.etiqueta&&<Badge color="#f97316" sm>{c.etiqueta}</Badge>}
              </div>
            </div>
            <div style={{textAlign:"right"}}>
              <div style={{fontFamily:"Syne,sans-serif",fontWeight:800,fontSize:32,color:colorPct(c.pct),lineHeight:1}}>{c.pct}%</div>
              <div style={{fontFamily:"DM Sans,sans-serif",fontSize:11,color:"#64748b"}}>Operatividad global</div>
            </div>
          </div>

          {/* Barra global */}
          <div style={{background:"#1e293b",borderRadius:8,height:8,marginBottom:14,overflow:"hidden"}}>
            <div style={{background:colorPct(c.pct),height:"100%",width:`${c.pct}%`,borderRadius:8,transition:"width 0.5s"}}/>
          </div>

          {/* Equipos */}
          {c.equipos.length===0&&<div style={{fontFamily:"DM Sans,sans-serif",color:"#475569",fontSize:13}}>Sin equipos asignados.</div>}
          {c.equipos.map(eq=>{
            const est=useApp().estadosEquipo.find(e=>e.id===eq.estado)||{color:"#64748b",label:eq.estado};
            return <div key={eq.id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"8px 0",borderBottom:"1px solid #1e293b"}}>
              <div>
                <div style={{fontFamily:"DM Sans,sans-serif",fontWeight:600,color:"#e2e8f0",fontSize:13}}>{eq.marca} {eq.modelo} <span style={{color:"#f97316"}}>— {eq.serie}</span></div>
                <div style={{fontFamily:"DM Sans,sans-serif",color:"#64748b",fontSize:11,marginTop:2}}>
                  <Badge color={est.color} sm>{est.label}</Badge>
                  {eq.diasInop>0&&<span style={{marginLeft:8,color:"#ef4444"}}>⚠️ {eq.diasInop} día{eq.diasInop!==1?"s":""} inoperativo este mes</span>}
                </div>
              </div>
              <div style={{display:"flex",alignItems:"center",gap:10}}>
                <div style={{background:"#1e293b",borderRadius:6,height:6,width:80,overflow:"hidden"}}>
                  <div style={{background:colorPct(eq.pct),height:"100%",width:`${eq.pct}%`,borderRadius:6}}/>
                </div>
                <span style={{fontFamily:"Syne,sans-serif",fontWeight:800,fontSize:16,color:colorPct(eq.pct),minWidth:42,textAlign:"right"}}>{eq.pct}%</span>
              </div>
            </div>;
          })}
        </Card>
      ))}
      {clientesFiltrados.length===0&&<EmptyState msg="No hay clientes de alquiler registrados."/>}
    </div>
  </div>;
}

// ── USUARIOS ──────────────────────────────────────────────────────────────────
function Usuarios({ setModulo }) {
  const { usuarios, setUsuarios, user, addLog } = useApp();
  const [form,setForm]=useState(null);
  const [nuevo,setNuevo]=useState(null);
  const [creando,setCreando]=useState(false);
  const [errorNuevo,setErrorNuevo]=useState("");
  const [reset,setReset]=useState(null);
  const [reseteando,setReseteando]=useState(false);
  const [errorReset,setErrorReset]=useState("");
  const esAdmin=user.rol==="admin";

  async function recargarUsuarios(){
    if(!supabase) return;
    const { data, error } = await supabase.from("profiles").select("*").order("nombre");
    if(!error) setUsuarios((data||[]).map(p=>({ id:p.id, nombre:p.nombre||p.email, usuario:p.email, rol:p.rol, activo:p.activo })));
  }

  async function guardar(data){
    const { error } = await supabase.from("profiles").update({ nombre:data.nombre, rol:data.rol }).eq("id", data.id);
    if(error){ addLog("Error al guardar usuario", error.message); setForm(null); return; }
    setUsuarios(usuarios.map(u=>u.id===data.id?{...u,...data}:u));
    addLog(`Usuario editado: ${data.nombre}`);
    setForm(null);
  }
  async function desactivar(u){
    const { error } = await supabase.from("profiles").update({ activo:false }).eq("id", u.id);
    if(error){ addLog("Error al desactivar usuario", error.message); return; }
    setUsuarios(usuarios.map(x=>x.id===u.id?{...x,activo:false}:x));
    addLog(`Desactivó usuario: ${u.nombre}`);
  }
  async function eliminar(u){
    if(!window.confirm(`¿Eliminar definitivamente a ${u.nombre}?\n\nPerderá el acceso y no se puede deshacer. Si solo querés quitarle el acceso por un tiempo, usá "Desactivar".`)) return;
    const { data: res, error } = await supabase.functions.invoke("create-user", { body: { accion:"eliminar", userId:u.id } });
    const errMsg = error?.message || res?.error;
    if(errMsg){ addLog("Error al eliminar usuario", errMsg); window.alert("No se pudo eliminar: "+errMsg+"\n\n(Si dice que la acción no existe, falta actualizar la función en Supabase.)"); return; }
    setUsuarios(usuarios.filter(x=>x.id!==u.id));
    addLog(`Eliminó usuario: ${u.nombre}`);
  }
  async function reactivar(u){
    const { error } = await supabase.from("profiles").update({ activo:true }).eq("id", u.id);
    if(error){ addLog("Error al reactivar usuario", error.message); return; }
    setUsuarios(usuarios.map(x=>x.id===u.id?{...x,activo:true}:x));
    addLog(`Reactivó usuario: ${u.nombre}`);
  }
  async function crearUsuario(data){
    setCreando(true); setErrorNuevo("");
    const { data: res, error } = await supabase.functions.invoke("create-user", { body: { accion:"crear", ...data } });
    setCreando(false);
    const errMsg = error?.message || res?.error;
    if(errMsg){ setErrorNuevo(errMsg); return; }
    addLog(`Usuario creado: ${data.nombre||data.email}`);
    setNuevo(null);
    recargarUsuarios();
  }
  async function restablecer(){
    setReseteando(true); setErrorReset("");
    const { data: res, error } = await supabase.functions.invoke("create-user", { body: { accion:"reset-password", userId: reset.id, password: reset.password } });
    setReseteando(false);
    const errMsg = error?.message || res?.error;
    if(errMsg){ setErrorReset(errMsg); return; }
    addLog(`Restableció contraseña de: ${reset.nombre}`);
    setReset(null);
  }

  if(!esAdmin)return <div><PageHeader title="Usuarios" onBack={()=>setModulo("dashboard")}/><Card><EmptyState msg="Solo administradores pueden gestionar usuarios."/></Card></div>;
  return <div>
    <PageHeader title="Usuarios" onBack={()=>setModulo("dashboard")} action={<Btn onClick={()=>{setNuevo({email:"",password:"",nombre:"",rol:"tecnico"});setErrorNuevo("");}}>+ Nuevo usuario</Btn>}/>
    <div style={{display:"flex",flexDirection:"column",gap:10}}>
      {usuarios.map(u=><Card key={u.id}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:8}}>
          <div><div style={{fontFamily:"Syne,sans-serif",fontWeight:700,color:"#f1f5f9",fontSize:15}}>{u.nombre}</div><div style={{fontFamily:"DM Sans,sans-serif",color:"#64748b",fontSize:12,marginTop:2}}>{u.usuario} · {ROLES[u.rol]}</div></div>
          <div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}>
            <Badge color={u.activo?"#22c55e":"#64748b"}>{u.activo?"Activo":"Inactivo"}</Badge>
            <Btn variant="secondary" sm onClick={()=>{setReset({id:u.id,nombre:u.nombre,password:""});setErrorReset("");}}>🔑 Restablecer contraseña</Btn>
            {u.id!==user.id&&<Btn variant="secondary" sm onClick={()=>setForm(u)}>Editar</Btn>}
            {u.id!==user.id&&u.activo&&<Btn variant="danger" sm onClick={()=>desactivar(u)}>Desactivar</Btn>}
            {u.id!==user.id&&!u.activo&&<Btn variant="success" sm onClick={()=>reactivar(u)}>Reactivar</Btn>}
            {u.id!==user.id&&<Btn variant="danger" sm onClick={()=>eliminar(u)}>🗑 Eliminar</Btn>}
          </div>
        </div>
      </Card>)}
    </div>
    {form&&<Modal title="Editar usuario" onClose={()=>setForm(null)}>
      <div style={{display:"flex",flexDirection:"column",gap:14}}>
        <Field label="Nombre"><Input value={form.nombre} onChange={e=>setForm(p=>({...p,nombre:e.target.value}))}/></Field>
        <Field label="Rol"><Sel value={form.rol} onChange={e=>setForm(p=>({...p,rol:e.target.value}))} options={Object.entries(ROLES).map(([v,l])=>({v,l}))}/></Field>
        <div style={{display:"flex",gap:10,marginTop:8}}><Btn onClick={()=>guardar(form)}>Guardar</Btn><Btn variant="secondary" onClick={()=>setForm(null)}>Cancelar</Btn></div>
      </div>
    </Modal>}
    {nuevo&&<Modal title="Nuevo usuario" onClose={()=>setNuevo(null)}>
      <div style={{display:"flex",flexDirection:"column",gap:14}}>
        <Field label="Email"><Input value={nuevo.email} onChange={e=>setNuevo(p=>({...p,email:e.target.value}))} placeholder="empleado@empresa.com"/></Field>
        <Field label="Contraseña inicial"><Input value={nuevo.password} onChange={e=>setNuevo(p=>({...p,password:e.target.value}))} type="password" placeholder="mínimo 6 caracteres"/></Field>
        <Field label="Nombre"><Input value={nuevo.nombre} onChange={e=>setNuevo(p=>({...p,nombre:e.target.value}))}/></Field>
        <Field label="Rol"><Sel value={nuevo.rol} onChange={e=>setNuevo(p=>({...p,rol:e.target.value}))} options={Object.entries(ROLES).map(([v,l])=>({v,l}))}/></Field>
        {errorNuevo&&<div style={{color:"#ef4444",fontSize:12,fontFamily:"DM Sans,sans-serif"}}>{errorNuevo}</div>}
        <div style={{display:"flex",gap:10,marginTop:8}}><Btn disabled={creando} onClick={()=>crearUsuario(nuevo)}>{creando?"Creando…":"Crear usuario"}</Btn><Btn variant="secondary" onClick={()=>setNuevo(null)}>Cancelar</Btn></div>
      </div>
    </Modal>}
    {reset&&<Modal title={`Restablecer contraseña — ${reset.nombre}`} onClose={()=>setReset(null)}>
      <div style={{display:"flex",flexDirection:"column",gap:14}}>
        <Field label="Contraseña nueva"><Input value={reset.password} onChange={e=>setReset(p=>({...p,password:e.target.value}))} type="password" placeholder="mínimo 6 caracteres"/></Field>
        {errorReset&&<div style={{color:"#ef4444",fontSize:12,fontFamily:"DM Sans,sans-serif"}}>{errorReset}</div>}
        <div style={{display:"flex",gap:10,marginTop:8}}><Btn disabled={reseteando} onClick={restablecer}>{reseteando?"Guardando…":"Guardar nueva contraseña"}</Btn><Btn variant="secondary" onClick={()=>setReset(null)}>Cancelar</Btn></div>
      </div>
    </Modal>}
  </div>;
}

// ── ACTIVIDAD ─────────────────────────────────────────────────────────────────
function LogActividad({ setModulo }) {
  const { log, usuarios } = useApp();
  return <div>
    <PageHeader title="Registro de actividad" onBack={()=>setModulo("dashboard")}/>
    <div style={{display:"flex",flexDirection:"column",gap:6}}>
      {log.slice().reverse().map(entry=>{
        const u=usuarios.find(u=>u.id===entry.usuarioId);
        return <Card key={entry.id} style={{padding:"12px 16px"}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <div><span style={{fontFamily:"DM Sans,sans-serif",fontWeight:600,color:"#e2e8f0",fontSize:13}}>{entry.accion}</span>{entry.detalle&&<span style={{fontFamily:"DM Sans,sans-serif",color:"#64748b",fontSize:12}}> — {entry.detalle}</span>}<div style={{fontFamily:"DM Sans,sans-serif",color:"#475569",fontSize:11,marginTop:2}}>👤 {u?.nombre||"Sistema"}</div></div>
            <div style={{fontFamily:"DM Sans,sans-serif",color:"#334155",fontSize:11,flexShrink:0,marginLeft:12}}>{fmtDT(entry.fecha)}</div>
          </div>
        </Card>;
      })}
      {log.length===0&&<EmptyState msg="Sin actividad."/>}
    </div>
  </div>;
}

// ── GESTORES ──────────────────────────────────────────────────────────────────
function ordenAlfa(arr){ return [...arr].sort((a,b)=>String(a).localeCompare(String(b),"es",{sensitivity:"base"})); }

function GestorLista({ items, setItems, placeholder, onClose, sorted }) {
  const [nuevo,setNuevo]=useState("");
  const agregar=()=>{ const t=nuevo.trim(); if(t&&!items.includes(t)){setItems([...items,t]);setNuevo("");} };
  const mostrados = sorted ? ordenAlfa(items) : items;
  return <div>
    <div style={{display:"flex",gap:8,marginBottom:16}}><input style={{...iS,flex:1}} value={nuevo} onChange={e=>setNuevo(e.target.value)} placeholder={placeholder} onKeyDown={e=>e.key==="Enter"&&agregar()}/><Btn onClick={agregar}>Agregar</Btn></div>
    <div style={{display:"flex",flexWrap:"wrap",gap:8}}>
      {mostrados.map(t=><div key={t} style={{display:"flex",alignItems:"center",gap:6,background:"#070d1a",border:"1px solid #1e293b",borderRadius:8,padding:"6px 12px"}}>
        <span style={{fontFamily:"DM Sans,sans-serif",fontSize:13,color:"#e2e8f0"}}>{t}</span>
        <button onClick={()=>setItems(items.filter(x=>x!==t))} style={{background:"none",border:"none",color:"#ef4444",cursor:"pointer",fontSize:14}}>✕</button>
      </div>)}
    </div>
    <div style={{marginTop:20}}><Btn variant="secondary" onClick={onClose}>Cerrar</Btn></div>
  </div>;
}

function GestorEstados({ estados, setEstados, onClose }) {
  const [label,setLabel]=useState(""); const [color,setColor]=useState("#3b82f6");
  function agregar(){const t=label.trim();if(!t)return;const id=t.toLowerCase().replace(/\s+/g,"_").replace(/[^a-z0-9_]/g,"");if(estados.find(e=>e.id===id))return;setEstados([...estados,{id,label:t,color}]);setLabel("");}
  return <div>
    <div style={{display:"flex",gap:8,marginBottom:16,flexWrap:"wrap"}}><input style={{...iS,flex:1,minWidth:140}} value={label} onChange={e=>setLabel(e.target.value)} placeholder="Nuevo estado..." onKeyDown={e=>e.key==="Enter"&&agregar()}/><input type="color" value={color} onChange={e=>setColor(e.target.value)} style={{width:40,height:40,borderRadius:6,border:"1px solid #1e293b",cursor:"pointer",background:"none"}}/><Btn onClick={agregar}>Agregar</Btn></div>
    <div style={{display:"flex",flexDirection:"column",gap:8}}>{estados.map(e=><div key={e.id} style={{display:"flex",alignItems:"center",justifyContent:"space-between",background:"#070d1a",border:"1px solid #1e293b",borderRadius:8,padding:"8px 12px"}}><div style={{display:"flex",alignItems:"center",gap:10}}><div style={{width:12,height:12,borderRadius:"50%",background:e.color}}/><span style={{fontFamily:"DM Sans,sans-serif",fontSize:13,color:"#e2e8f0"}}>{e.label}</span></div><button onClick={()=>setEstados(estados.filter(x=>x.id!==e.id))} style={{background:"none",border:"none",color:"#ef4444",cursor:"pointer",fontSize:16}}>✕</button></div>)}</div>
    <div style={{marginTop:20}}><Btn variant="secondary" onClick={onClose}>Cerrar</Btn></div>
  </div>;
}

// ── LOGIN ─────────────────────────────────────────────────────────────────────
function Login() {
  const [email,setEmail]=useState(""); const [password,setPassword]=useState(""); const [error,setError]=useState(""); const [loading,setLoading]=useState(false);
  async function ingresar(){
    if(!supabase){ setError("Falta configurar Supabase (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY)."); return; }
    setLoading(true); setError("");
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setLoading(false);
    if(error) setError("Email o contraseña incorrectos.");
  }
  return <div style={{minHeight:"100vh",background:"#070d1a",display:"flex",alignItems:"center",justifyContent:"center",padding:20}}>
    <style>{fonts}</style>
    <div style={{width:"100%",maxWidth:380}}>
      <div style={{textAlign:"center",marginBottom:40}}>
        <div style={{fontSize:48,marginBottom:12}}>⚙️</div>
        <h1 style={{fontFamily:"Syne,sans-serif",fontSize:28,fontWeight:800,color:"#f97316",margin:0}}>TallerPro</h1>
        <p style={{fontFamily:"DM Sans,sans-serif",color:"#64748b",margin:"6px 0 0",fontSize:14}}>Baterías & Cargadores — COAMCO</p>
        <p style={{fontFamily:"DM Sans,sans-serif",color:"#475569",margin:"4px 0 0",fontSize:11}}>v{APP_VERSION}</p>
      </div>
      <Card>
        <div style={{display:"flex",flexDirection:"column",gap:16}}>
          <Field label="Email"><Input value={email} onChange={e=>setEmail(e.target.value)} placeholder="tu_email@empresa.com" autoCapitalize="none" autoCorrect="off" autoComplete="username" spellCheck={false}/></Field>
          <Field label="Contraseña"><Input value={password} onChange={e=>setPassword(e.target.value)} type="password" placeholder="••••••••"/></Field>
          {error&&<div style={{color:"#ef4444",fontSize:12,fontFamily:"DM Sans,sans-serif",textAlign:"center"}}>{error}</div>}
          <Btn full disabled={loading} onClick={ingresar}>{loading?"Ingresando…":"Ingresar"}</Btn>
        </div>
      </Card>
    </div>
  </div>;
}

// ── APP ROOT ──────────────────────────────────────────────────────────────────
const MODULOS = [
  { id:"dashboard",    icon:"◉",  label:"Dashboard"          },
  { id:"ordenes",      icon:"📌", label:"Órdenes de Trabajo" },
  { id:"mantenimiento",icon:"🛠", label:"Análisis"           },
  { id:"llantas",      icon:"🛞", label:"Llantas"            },
  { id:"prestamos",    icon:"🔁", label:"Repuestos prestados" },
  { id:"equipos",      icon:"🏗", label:"Equipos"            },
  { id:"clientes",     icon:"👥", label:"Clientes", soloAdmin:true },
  { id:"operatividad", icon:"📊", label:"Operatividad", soloAdmin:true },
  { id:"usuarios",     icon:"🔑", label:"Usuarios", soloAdmin:true },
  { id:"log",          icon:"📜", label:"Actividad", soloAdmin:true },
];

export default function App() {
  const [user,             setUser]             = useState(null);
  const [modulo,           setModulo]           = useState("dashboard");
  const [navTarget,        setNavTarget]        = useState(null);
  const [usuarios,         setUsuarios]         = useState(S_USUARIOS);
  const [clientes,         setClientes]         = useState(S_CLIENTES);
  const [equipos,          setEquipos]          = useState(S_EQUIPOS);
  const [ordenesTrabajos,  setOrdenesTrabajo]   = useState(S_OT);
  const [log,              setLog]              = useState(S_LOG);
  const [tiposEquipo,      setTiposEquipo]      = useState(TIPOS_EQUIPO_SEED);
  const [modelosPorTipo,   setModelosPorTipo]   = useState({});
  const [marcasPorTipo,    setMarcasPorTipo]    = useState({});
  const [ubicaciones,      setUbicaciones]      = useState([]);
  const [estadosEquipo,    setEstadosEquipo]    = useState(ESTADOS_SEED);
  const [notificaciones,   setNotificaciones]   = useState(S_NOTIF);
  const [etiquetasCliente, setEtiquetasCliente] = useState(S_ETIQUETAS_CLIENTE);
  const [vistos,           setVistos]           = useState({});
  const [reportes,         setReportes]         = useState([]);
  const [llantasCfg,       setLlantasCfg]       = useState({ catalogo:[], correcciones:{} });
  const [prestamos,        setPrestamos]        = useState([]);
  const [menuOpen,         setMenuOpen]         = useState(false);
  const [verVersiones,     setVerVersiones]     = useState(false);

  const [loaded, setLoaded] = useState(!supabase);
  const [authChecked, setAuthChecked] = useState(!supabase);
  const [errorCarga, setErrorCarga] = useState(false);
  const [guardadoBloqueado, setGuardadoBloqueado] = useState(false);
  const hydrating = useRef(false);
  const hydratedConUsuario = useRef(false);
  const tuvoDatosReales = useRef(false);

  async function cargarPerfil(session) {
    if (!session) { setUser(null); return; }
    const { data: profile, error } = await supabase.from("profiles").select("*").eq("id", session.user.id).maybeSingle();
    if (error) { console.error("Error cargando perfil:", error); setUser(null); return; }
    if (!profile || profile.activo === false) { setUser(null); return; }
    setUser({ id: profile.id, nombre: profile.nombre || profile.email || session.user.email, usuario: profile.email || session.user.email, rol: profile.rol || "tecnico" });
  }

  async function cargarUsuarios() {
    if (!supabase) return;
    const { data, error } = await supabase.from("profiles").select("*").order("nombre");
    if (error) { console.error("Error cargando usuarios:", error); return; }
    setUsuarios((data||[]).map(p=>({ id:p.id, nombre:p.nombre||p.email, usuario:p.email, rol:p.rol, activo:p.activo })));
  }

  useEffect(() => {
    if (!supabase) { setAuthChecked(true); return; }
    // Importante: hay que esperar a que cargarPerfil termine (con await) antes de marcar
    // authChecked=true. Si no, hay una fracción de segundo donde "ya sabemos que no hay
    // que mostrar el login" pero "user" todavía es null, y en ese instante el resto de la
    // app puede pensar que no hay datos y sobreescribir lo guardado con datos vacíos.
    (async () => {
      const { data } = await supabase.auth.getSession();
      await cargarPerfil(data.session);
      setAuthChecked(true);
    })();
    const { data: sub } = supabase.auth.onAuthStateChange((_evt, session) => { cargarPerfil(session); });
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => { if (user) cargarUsuarios(); }, [user?.id]);

  useEffect(() => {
    // Importante: esta carga tiene que esperar a que haya una sesión confirmada.
    // Si se dispara antes de eso, la base de datos bloquea la lectura (por seguridad,
    // solo usuarios autenticados pueden leerla) y la app se queda con datos vacíos
    // para siempre, porque este efecto no se vuelve a ejecutar solo.
    if (!supabase) { setLoaded(true); return; }
    if (!authChecked) return;
    if (!user) { setLoaded(true); return; }
    setLoaded(false);
    setErrorCarga(false);
    let cancelado = false;
    (async () => {
      hydrating.current = true;
      // CRÍTICO: si esta lectura falla (red, Supabase recién despertando de pausa, etc.)
      // NUNCA hay que seguir adelante como si "no hubiera datos", porque el guardado
      // automático de más abajo terminaría sobreescribiendo la información real en la
      // base de datos con un estado vacío. Por eso reintentamos varias veces, y si
      // definitivamente no se puede leer, se bloquea la app con un error en vez de
      // continuar con datos vacíos.
      let exito = false;
      let ultimoError = null;
      for (let intento = 1; intento <= 5 && !cancelado; intento++) {
        const { data, error } = await supabase.from(STATE_TABLE).select("data").eq("id", STATE_ROW_ID).maybeSingle();
        if (!error) {
          exito = true;
          if (data && data.data) {
            const s = data.data;
            if ((s.clientes && s.clientes.length>0) || (s.equipos && s.equipos.length>0) || (s.ordenesTrabajos && s.ordenesTrabajos.length>0)) {
              tuvoDatosReales.current = true;
            }
            if (s.clientes) setClientes(s.clientes);
            if (s.equipos) {
              // Migracion: "esperando_repuestos" dejo de ser un estado exclusivo y paso a
              // ser una etiqueta independiente (esperandoRepuestos). Convertimos datos viejos.
              const equiposMigrados = s.equipos.map(eq => {
                if (eq.estado === "esperando_repuestos") {
                  return { ...eq, estado: "operativo", esperandoRepuestos: true };
                }
                return eq;
              });
              setEquipos(equiposMigrados);
            }
            if (s.ordenesTrabajos) setOrdenesTrabajo(s.ordenesTrabajos);
            if (s.log) setLog(s.log);
            if (s.tiposEquipo) setTiposEquipo(s.tiposEquipo);
            if (s.modelosPorTipo) setModelosPorTipo(s.modelosPorTipo);
            if (s.marcasPorTipo) setMarcasPorTipo(s.marcasPorTipo);
            if (s.ubicaciones) setUbicaciones(s.ubicaciones);
            if (s.estadosEquipo) setEstadosEquipo(s.estadosEquipo.filter(e => e.id !== "esperando_repuestos"));
            if (s.notificaciones) setNotificaciones(s.notificaciones);
            if (s.etiquetasCliente) setEtiquetasCliente(s.etiquetasCliente);
            if (s.vistos) setVistos(s.vistos);
            if (s.reportes) setReportes(s.reportes);
            if (s.prestamos) setPrestamos(s.prestamos);
            if (s.llantasCfg) setLlantasCfg({ catalogo:[], correcciones:{}, ...s.llantasCfg });
          }
          break;
        }
        ultimoError = error;
        console.error(`Error cargando de Supabase (intento ${intento}/5):`, error);
        if (intento < 5) await new Promise(r => setTimeout(r, 1000 * intento));
      }
      if (cancelado) return;
      hydrating.current = false;
      if (!exito) {
        console.error("No se pudo cargar el estado tras varios intentos:", ultimoError);
        setErrorCarga(true);
        return; // no marcamos hydratedConUsuario: el guardado automático queda bloqueado
      }
      hydratedConUsuario.current = true;
      setLoaded(true);
    })();
    return () => { cancelado = true; };
  }, [authChecked, user?.id]);

  useEffect(() => {
    if (!supabase || !loaded || hydrating.current || !hydratedConUsuario.current) return;
    // Red de seguridad adicional: si en algún momento de esta sesión confirmamos que
    // había información real cargada (clientes, equipos u OTs), y de repente el estado
    // local quedaría completamente vacío, NUNCA lo guardamos automáticamente. Es muy
    // poco probable que un uso normal borre absolutamente todo de una sola vez; es mucho
    // más probable que sea un error (sesión reiniciada, pestaña recargada a medias, etc.).
    const quedariaTodoVacio = clientes.length===0 && equipos.length===0 && ordenesTrabajos.length===0 && log.length===0;
    if (tuvoDatosReales.current && quedariaTodoVacio) {
      console.error("Se bloqueó un guardado automático que hubiera dejado todos los datos vacíos.");
      setGuardadoBloqueado(true);
      return;
    }
    const t = setTimeout(() => {
      supabase.from(STATE_TABLE).upsert({
        id: STATE_ROW_ID,
        data: { clientes, equipos, ordenesTrabajos, log, tiposEquipo, modelosPorTipo, marcasPorTipo, ubicaciones, estadosEquipo, notificaciones, etiquetasCliente, vistos, reportes, llantasCfg, prestamos },
        updated_at: new Date().toISOString(),
      }).then(({ error }) => { if (error) console.error("Error guardando en Supabase:", error); });
    }, 600);
    return () => clearTimeout(t);
  }, [clientes, equipos, ordenesTrabajos, log, tiposEquipo, modelosPorTipo, marcasPorTipo, ubicaciones, estadosEquipo, notificaciones, etiquetasCliente, vistos, reportes, llantasCfg, prestamos, loaded]);

  function addLog(accion,detalle=""){setLog(prev=>[...prev,{id:uid(),usuarioId:user?.id,accion,detalle,fecha:new Date().toISOString()}]);}
  function marcarVistoEquipo(equipoId){
    if(!user) return;
    setVistos(prev=>{
      const actual = prev[user.id]||{equipos:{},ordenes:{}};
      if(actual.equipos?.[equipoId]) return prev;
      return {...prev,[user.id]:{...actual, equipos:{...(actual.equipos||{}),[equipoId]:true}}};
    });
  }
  function marcarVistoOT(otId){
    if(!user) return;
    setVistos(prev=>{
      const actual = prev[user.id]||{equipos:{},ordenes:{}};
      if(actual.ordenes?.[otId]) return prev;
      return {...prev,[user.id]:{...actual, ordenes:{...(actual.ordenes||{}),[otId]:true}}};
    });
  }
  async function guardarEstadoAhora(){
    if(!supabase) return;
    const { error } = await supabase.from(STATE_TABLE).upsert({
      id: STATE_ROW_ID,
      data: { clientes, equipos, ordenesTrabajos, log, tiposEquipo, modelosPorTipo, marcasPorTipo, ubicaciones, estadosEquipo, notificaciones, etiquetasCliente, vistos, reportes, llantasCfg, prestamos },
      updated_at: new Date().toISOString(),
    });
    if(error) console.error("Error guardando en Supabase:", error);
  }
  async function exportarCopia(){
    const XLSX = await import("xlsx");
    const cli = id => clientes.find(c=>c.id===id)?.nombre || "";
    const eqSerie = id => equipos.find(e=>e.id===id)?.serie || "";
    const usr = id => usuarios.find(u=>u.id===id)?.nombre || "";
    const estLabel = id => estadosEquipo.find(e=>e.id===id)?.label || id || "";
    const hojaClientes = clientes.map(c=>({ID:c.id,Nombre:c.nombre,Etiqueta:c.etiqueta||"","Día de corte":c.diaCorteMes||"",Contacto:c.contacto||"",Correo:c.correo||"",Teléfono:c.telefono||"",Dirección:c.direccion||"",Observaciones:c.observaciones||""}));
    const hojaEquipos = equipos.map(e=>({ID:e.id,Tipo:e.tipo,Marca:e.marca||"",Modelo:e.modelo||"",Serie:e.serie||"",Cliente:cli(e.clienteId),Ubicación:e.ubicacion||"",Horómetro:e.horometro||"",Estado:estLabel(e.estado),"Esperando repuestos":e.esperandoRepuestos?"Sí":"","Es eléctrico":e.esElectrico?"Sí":"","Serie batería asignada":eqSerie(e.bateriaAsignadaId),"Serie cargador asignado":eqSerie(e.cargadorAsignadoId),"Fecha ingreso":e.fechaIngreso||"",Observaciones:e.observaciones||""}));
    const hojaOT = ordenesTrabajos.map(o=>({ID:o.id,Título:o.titulo,Estado:o.estado,Prioridad:o.prioridad,Fecha:o.fecha||"","Fecha cierre":o.fechaCierre||"",Cliente:cli(o.clienteId),"Serie equipo":eqSerie(o.equipoId),Horómetro:o.horometro||"",Técnico:usr(o.tecnicoId),"Creada por":usr(o.creadoPor),Descripción:o.descripcion||"",Comentarios:(o.comentarios||[]).map(c=>`[${c.fecha?.slice(0,16).replace("T"," ")}] ${c.autor}: ${c.texto}`).join("\n")}));
    const hojaHist = [];
    equipos.forEach(e=>(e.historialEstado||[]).forEach(h=>hojaHist.push({"Serie equipo":e.serie,Cliente:cli(e.clienteId),Estado:estLabel(h.estado),Fecha:h.fecha})));
    const maxL = Math.max(1,...Object.values(modelosPorTipo).map(a=>a.length),...Object.values(marcasPorTipo).map(a=>a.length),ubicaciones.length);
    const hojaListas = [];
    Object.keys({...modelosPorTipo,...marcasPorTipo}).forEach(t=>{
      (marcasPorTipo[t]||[]).forEach(m=>hojaListas.push({Lista:`Marcas de ${t}`,Valor:m}));
      (modelosPorTipo[t]||[]).forEach(m=>hojaListas.push({Lista:`Modelos de ${t}`,Valor:m}));
    });
    ubicaciones.forEach(u=>hojaListas.push({Lista:"Ubicaciones",Valor:u}));
    const wb = XLSX.utils.book_new();
    const add = (nombre, filas) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(filas.length?filas:[{}]), nombre);
    add("Clientes", hojaClientes); add("Equipos", hojaEquipos); add("Ordenes de trabajo", hojaOT); add("Historial estados", hojaHist); add("Repuestos prestados", prestamos.map(p=>({Fecha:p.fecha,"Serie donante":eqSerie(p.donanteId),"Serie receptora":eqSerie(p.receptoraId),Parte:p.parte,Descripción:p.descripcion,Cantidad:p.cantidad,Estado:p.estado,"Pedido Oracle":p.pedidoOracle,"Llegada estimada":p.fechaEstimada,Repuesta:p.fechaRepuesta,Notas:p.notas}))); add("Reportes importados", reportes.map(r=>({"N° reporte":r.numero,Fecha:r.fecha,Cliente:r.cliente,Serie:r.serie,Modelo:r.modelo,Inspector:r.inspector,Tipo:r.tipoMant,Estatus:r.estatus,"Tipo trabajo":r.tipoTrabajo,Repuesto:r.repuesto?"Sí":"No","Daño operativo":r.danoOperativo?"Sí":"No",Horómetro:r.horometro,Causa:r.causa,Trabajo:r.trabajo}))); add("Listas", hojaListas);
    const fecha = new Date().toISOString().slice(0,10);
    XLSX.writeFile(wb, `TallerPro_copia_${fecha}.xlsx`);
    // copia completa (para restaurar exactamente en el futuro)
    const json = JSON.stringify({ exportadoEn:new Date().toISOString(), clientes, equipos, ordenesTrabajos, log, tiposEquipo, modelosPorTipo, marcasPorTipo, ubicaciones, estadosEquipo, etiquetasCliente, reportes, llantasCfg, prestamos }, null, 2);
    const blob = new Blob([json], {type:"application/json"});
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `TallerPro_copia_${fecha}.json`;
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(a.href);
    addLog("Descargó copia de seguridad");
  }
  async function handleLogout(){
    // Guardar de una vez antes de cerrar sesión, para no perder cambios recientes
    // que todavía no llegaron a guardarse por el pequeño retraso normal del autoguardado.
    await guardarEstadoAhora();
    addLog("Logout");
    if(supabase) await supabase.auth.signOut();
    setUser(null);
  }

  const otCount = ordenesTrabajos.filter(o=>o.estado==="abierta"&&(user?.rol==="admin"||o.tecnicoId===user?.id)).length;
  const notifCount = user?(notificaciones[user.id]||[]).filter(n=>!n.visto).length:0;

  if (!authChecked) return <div style={{display:"flex",alignItems:"center",justifyContent:"center",height:"100vh",color:"#64748b",fontFamily:"DM Sans,sans-serif",background:"#070d1a"}}>Cargando…</div>;
  if (!user) return <Login/>;
  if (errorCarga) return (
    <div style={{display:"flex",alignItems:"center",justifyContent:"center",height:"100vh",background:"#070d1a",padding:20}}>
      <div style={{maxWidth:420,textAlign:"center"}}>
        <div style={{fontSize:40,marginBottom:12}}>⚠️</div>
        <div style={{fontFamily:"Syne,sans-serif",fontWeight:800,color:"#f1f5f9",fontSize:18,marginBottom:8}}>No se pudo cargar la información</div>
        <div style={{fontFamily:"DM Sans,sans-serif",color:"#94a3b8",fontSize:13,marginBottom:20,lineHeight:1.6}}>
          Hubo un problema de conexión con la base de datos (a veces pasa si el proyecto de Supabase recién se reactivó tras estar en pausa).
          Por seguridad, la app no va a continuar ni a guardar nada hasta poder confirmar tus datos reales, para no arriesgarse a sobreescribirlos.
        </div>
        <Btn onClick={()=>window.location.reload()}>Reintentar</Btn>
      </div>
    </div>
  );
  if (!loaded) return <div style={{display:"flex",alignItems:"center",justifyContent:"center",height:"100vh",color:"#64748b",fontFamily:"DM Sans,sans-serif",background:"#070d1a"}}>Cargando…</div>;

  if (guardadoBloqueado) return (
    <div style={{display:"flex",alignItems:"center",justifyContent:"center",height:"100vh",background:"#070d1a",padding:20}}>
      <div style={{maxWidth:420,textAlign:"center"}}>
        <div style={{fontSize:40,marginBottom:12}}>🛑</div>
        <div style={{fontFamily:"Syne,sans-serif",fontWeight:800,color:"#f1f5f9",fontSize:18,marginBottom:8}}>Guardado automático bloqueado por seguridad</div>
        <div style={{fontFamily:"DM Sans,sans-serif",color:"#94a3b8",fontSize:13,marginBottom:20,lineHeight:1.6}}>
          Esta pantalla se quedó sin información (clientes, equipos, órdenes de trabajo) a pesar de que antes sí la tenía cargada.
          Para no arriesgarnos a borrar tus datos reales en la base de datos, se bloqueó el guardado automático. No se perdió nada todavía: recargá la página para volver a traer la información correcta.
        </div>
        <Btn onClick={()=>window.location.reload()}>Recargar</Btn>
      </div>
    </div>
  );

  const irAEquipo = id => { setNavTarget({tipo:"equipo",id,n:Date.now()}); setModulo("equipos"); };
  const irACliente = id => { setNavTarget({tipo:"cliente",id,n:Date.now()}); setModulo("clientes"); };
  const limpiarNav = () => setNavTarget(null);
  const ctx = { navTarget, irAEquipo, irACliente, limpiarNav, user, usuarios, setUsuarios, clientes, setClientes, equipos, setEquipos, ordenesTrabajos, setOrdenesTrabajo, log, addLog, tiposEquipo, setTiposEquipo, modelosPorTipo, setModelosPorTipo, marcasPorTipo, setMarcasPorTipo, ubicaciones, setUbicaciones, estadosEquipo, setEstadosEquipo, notificaciones, setNotificaciones, etiquetasCliente, setEtiquetasCliente, vistos, setVistos, reportes, setReportes, llantasCfg, setLlantasCfg, prestamos, setPrestamos, marcarVistoEquipo, marcarVistoOT };

  const vista = {
    dashboard:    <Dashboard    setModulo={setModulo}/>,
    ordenes:      <OrdenesTrabajo setModulo={setModulo}/>,
    mantenimiento:<Mantenimiento setModulo={setModulo}/>,
    llantas:      <Llantas setModulo={setModulo}/>,
    prestamos:    <PrestamosRepuestos setModulo={setModulo}/>,
    equipos:      <Equipos      setModulo={setModulo}/>,
    clientes:     <Clientes     setModulo={setModulo}/>,
    operatividad: <Operatividad setModulo={setModulo}/>,
    usuarios:     <Usuarios     setModulo={setModulo}/>,
    log:          <LogActividad setModulo={setModulo}/>,
  }[(MODULOS.find(m=>m.id===modulo)?.soloAdmin && user.rol!=="admin") ? "dashboard" : modulo];

  const prestPend = prestamos.filter(p=>p.estado!=="repuesta").length;
  const NavBtn = ({m}) => {
    const hasAlert = (m.id==="ordenes"&&(notifCount>0||otCount>0)) || (m.id==="prestamos"&&prestPend>0);
    return <button onClick={()=>{setModulo(m.id);setMenuOpen(false);}}
      style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"9px 12px",borderRadius:8,border:"none",background:modulo===m.id?"#f9731618":"transparent",color:modulo===m.id?"#f97316":"#64748b",cursor:"pointer",fontSize:13,fontFamily:"DM Sans,sans-serif",fontWeight:modulo===m.id?700:500,textAlign:"left",width:"100%",marginBottom:3}}>
      <span style={{display:"flex",alignItems:"center",gap:10}}><span style={{fontSize:14}}>{m.icon}</span>{m.label}</span>
      {hasAlert&&<span style={{display:"flex",alignItems:"center",gap:4}}>
        {notifCount>0&&<span style={{background:"#ef4444",borderRadius:"50%",width:8,height:8,display:"inline-block"}}/>}
        {m.id==="ordenes"&&otCount>0&&<span style={{background:"#ef4444",color:"#fff",borderRadius:20,fontSize:10,fontWeight:700,padding:"1px 6px"}}>{otCount}</span>}
        {m.id==="prestamos"&&prestPend>0&&<span style={{background:"#ef4444",color:"#fff",borderRadius:20,fontSize:10,fontWeight:700,padding:"1px 6px"}}>{prestPend}</span>}
      </span>}
    </button>;
  };

  return <AppCtx.Provider value={ctx}>
    <style>{`${fonts}*{box-sizing:border-box;margin:0;padding:0;}body{background:#070d1a;color:#e2e8f0;height:100vh;overflow:hidden;}#root{height:100vh;display:flex;flex-direction:column;}::-webkit-scrollbar{width:5px;}::-webkit-scrollbar-track{background:#070d1a;}::-webkit-scrollbar-thumb{background:#1e293b;border-radius:3px;}input:focus,select:focus,textarea:focus{border-color:#f97316!important;box-shadow:0 0 0 2px #f9731622;}@media(max-width:900px){.sd{display:none!important;}.mb{display:flex!important;}main{padding-top:60px!important;padding-left:14px!important;padding-right:14px!important;overflow-y:auto!important;height:calc(100vh - 60px)!important;}}@media(min-width:901px){.mb{display:none!important;}}`}</style>
    <div style={{display:"flex",height:"100vh",overflow:"hidden"}}>
      {/* SIDEBAR */}
      <aside className="sd" style={{width:220,background:"#0a1120",borderRight:"1px solid #1e293b",display:"flex",flexDirection:"column",padding:"20px 0",flexShrink:0,height:"100vh"}}>
        <div style={{padding:"0 18px 20px",borderBottom:"1px solid #1e293b",marginBottom:12}}>
          <div style={{fontFamily:"Syne,sans-serif",fontSize:17,fontWeight:800,color:"#f97316"}}>⚙️ TallerPro</div>
        </div>
        <nav style={{flex:1,padding:"0 10px",overflowY:"auto"}}>{MODULOS.filter(m=>!m.soloAdmin||user.rol==="admin").map(m=><NavBtn key={m.id} m={m}/>)}</nav>
        <div style={{padding:"16px 18px",borderTop:"1px solid #1e293b"}}>
          <div style={{fontFamily:"DM Sans,sans-serif",fontSize:12,color:"#64748b",marginBottom:8}}><span style={{color:"#f97316",fontWeight:700}}>@{user.usuario}</span> · {ROLES[user.rol]}</div>
          {user.rol==="admin"&&<div style={{marginBottom:8}}><Btn variant="secondary" sm full onClick={exportarCopia}>💾 Descargar copia</Btn></div>}
          <Btn variant="secondary" sm full onClick={handleLogout}>Cerrar sesión</Btn>
          <button onClick={()=>setVerVersiones(true)} title="Ver historial de versiones" style={{background:"none",border:"none",color:"#475569",cursor:"pointer",fontFamily:"DM Sans,sans-serif",fontSize:11,marginTop:10,padding:0,width:"100%",textAlign:"center"}}>TallerPro v{APP_VERSION} · Novedades</button>
        </div>
      </aside>

      {/* MOBILE BAR */}
      <div className="mb" style={{display:"none",position:"fixed",top:0,left:0,right:0,zIndex:100,background:"#0a1120",borderBottom:"1px solid #1e293b",padding:"10px 16px",alignItems:"center",justifyContent:"space-between",height:60}}>
        <span style={{fontFamily:"Syne,sans-serif",fontSize:15,fontWeight:800,color:"#f97316"}}>⚙️ TallerPro</span>
        <div style={{display:"flex",alignItems:"center",gap:10}}>
          {notifCount>0&&<span style={{background:"#ef4444",borderRadius:"50%",width:10,height:10,display:"inline-block"}}/>}
          {otCount>0&&<span style={{background:"#ef4444",color:"#fff",borderRadius:20,fontSize:11,fontWeight:700,padding:"2px 8px"}}>{otCount} OT</span>}
          <button onClick={()=>setMenuOpen(!menuOpen)} style={{background:"none",border:"none",color:"#94a3b8",fontSize:22,cursor:"pointer"}}>☰</button>
        </div>
      </div>

      {menuOpen&&<div style={{position:"fixed",inset:0,zIndex:150,background:"#070d1aee"}} onClick={()=>setMenuOpen(false)}>
        <div style={{background:"#0a1120",width:240,height:"100%",padding:"60px 10px 20px",display:"flex",flexDirection:"column",overflowY:"auto"}} onClick={e=>e.stopPropagation()}>
          {MODULOS.filter(m=>!m.soloAdmin||user.rol==="admin").map(m=><NavBtn key={m.id} m={m}/>)}
          <div style={{marginTop:"auto",padding:"12px 0",borderTop:"1px solid #1e293b"}}>
            <div style={{fontFamily:"DM Sans,sans-serif",fontSize:12,color:"#64748b",marginBottom:8}}>@{user.usuario} · {ROLES[user.rol]}</div>
            <Btn variant="secondary" sm onClick={handleLogout}>Cerrar sesión</Btn>
            <div><button onClick={()=>{setVerVersiones(true);setMenuOpen(false);}} style={{background:"none",border:"none",color:"#475569",cursor:"pointer",fontFamily:"DM Sans,sans-serif",fontSize:11,marginTop:8,padding:0}}>TallerPro v{APP_VERSION} · Novedades</button></div>
          </div>
        </div>
      </div>}

      {/* MAIN */}
      <main style={{flex:1,padding:"24px 28px",overflowY:"auto",height:"100vh",display:"flex",flexDirection:"column"}}>
        {vista}
      </main>
    </div>
  {verVersiones&&<ModalVersiones onClose={()=>setVerVersiones(false)}/>}
    </AppCtx.Provider>;
}
