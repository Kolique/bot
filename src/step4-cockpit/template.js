// Gabarit HTML du cockpit humain. Retourne une page autonome (CSS + JS inline),
// les données de l'audit étant injectées en JSON. Interface 100 % en français.

export function renderCockpitHtml(data) {
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Cockpit RGAA — ${escapeAttr(data.meta.slug)}</title>
<style>
:root{
  --vert:#2b5c3f; --vert2:#3c7a55; --bg:#f5f6f5; --card:#fff; --bord:#dcdfdc;
  --nc:#e11d48; --c:#16a34a; --na:#6b7280; --nd:#d97706; --txt:#1f2421;
}
*{box-sizing:border-box}
body{margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;background:var(--bg);color:var(--txt);line-height:1.5}
a{color:var(--vert)}
header.top{background:var(--vert);color:#fff;padding:1rem 1.5rem}
header.top h1{margin:0 0 .3rem;font-size:1.25rem}
header.top .sub{opacity:.9;font-size:.9rem}
.wrap{max-width:1100px;margin:0 auto;padding:1.5rem}
.progress{background:#fff;border:1px solid var(--bord);border-radius:8px;padding:1rem 1.25rem;margin-bottom:1rem}
.bar{height:12px;background:#e6e9e6;border-radius:6px;overflow:hidden;margin:.5rem 0}
.bar > span{display:block;height:100%;background:var(--vert2);width:0}
.kpis{display:flex;gap:1.5rem;flex-wrap:wrap;font-size:.9rem;margin-top:.5rem}
.kpi b{font-size:1.1rem}
.tabs{display:flex;gap:.5rem;flex-wrap:wrap;margin-bottom:1rem}
.tab{background:#fff;border:1px solid var(--bord);border-radius:999px;padding:.5rem .9rem;cursor:pointer;font-size:.9rem}
.tab[aria-selected="true"]{background:var(--vert);color:#fff;border-color:var(--vert)}
.tab .badge{background:#eee;color:#333;border-radius:999px;padding:0 .5rem;margin-left:.4rem;font-size:.8rem}
.tab[aria-selected="true"] .badge{background:rgba(255,255,255,.25);color:#fff}
.passhelp{background:#eef4f0;border-left:4px solid var(--vert2);padding:.75rem 1rem;border-radius:4px;margin-bottom:1rem;font-size:.92rem}
.group{margin-bottom:1.5rem;border:1px solid var(--bord);border-radius:8px;overflow:hidden;background:var(--card)}
.group > h3{margin:0;padding:.8rem 1rem;background:#f0f2f0;font-size:1rem;display:flex;align-items:center;gap:.6rem;flex-wrap:wrap}
.group > h3 .crit{font-family:monospace;background:var(--vert);color:#fff;border-radius:4px;padding:.1rem .5rem;font-size:.85rem}
.btn{background:var(--vert);color:#fff;border:none;border-radius:5px;padding:.45rem .8rem;cursor:pointer;font-size:.85rem}
.btn.ghost{background:#fff;color:var(--vert);border:1px solid var(--vert)}
.explain{padding:1rem;border-top:1px dashed var(--bord);background:#fbfdfb;font-size:.9rem;display:none}
.explain.open{display:block}
.explain h4{margin:.2rem 0 .4rem}
.explain ul{margin:.3rem 0 .6rem;padding-left:1.2rem}
.glossaire{background:#fff;border:1px solid var(--bord);border-radius:6px;padding:.5rem .8rem;margin:.3rem 0}
.card{padding:1rem;border-top:1px solid var(--bord)}
.card.kfocus{outline:3px solid var(--vert2);outline-offset:-3px;background:#fbfdfb}
.kbd{background:#eef1ee;border:1px solid #cfd4cf;border-bottom-width:2px;border-radius:4px;padding:0 .35rem;font-family:monospace;font-size:.8rem}
.card .meta{font-size:.85rem;color:#555;margin-bottom:.4rem}
.card .instr{margin:.4rem 0}
.shots{display:flex;gap:.6rem;flex-wrap:wrap;margin:.5rem 0}
.shots figure{margin:0;border:1px solid var(--bord);border-radius:6px;overflow:hidden;max-width:320px}
.shots img{display:block;max-width:100%;height:auto;background:#fafafa}
.shots figcaption{font-size:.75rem;padding:.3rem .5rem;color:#555;word-break:break-all}
.aibox{background:#fff7ed;border:1px solid #fed7aa;border-radius:6px;padding:.6rem .8rem;margin:.5rem 0;font-size:.9rem}
.aibox .tag{font-weight:bold}
.verdicts{display:flex;gap:.5rem;flex-wrap:wrap;margin:.6rem 0}
.verdicts label{border:1px solid var(--bord);border-radius:6px;padding:.4rem .8rem;cursor:pointer;font-size:.9rem;user-select:none}
.verdicts input{margin-right:.35rem}
.verdicts label.v-C.sel{background:var(--c);color:#fff;border-color:var(--c)}
.verdicts label.v-NC.sel{background:var(--nc);color:#fff;border-color:var(--nc)}
.verdicts label.v-NA.sel{background:var(--na);color:#fff;border-color:var(--na)}
.card textarea{width:100%;max-width:100%;border:1px solid var(--bord);border-radius:6px;padding:.5rem;font-family:inherit;font-size:.9rem;margin-top:.3rem}
.done-flag{color:var(--c);font-weight:bold;font-size:.85rem}
.toolbar{position:sticky;bottom:0;background:#fff;border-top:1px solid var(--bord);padding:.75rem 1.5rem;display:flex;gap:.75rem;flex-wrap:wrap;align-items:center;justify-content:center}
.note-hint{font-size:.8rem;color:#666}
.bulk{margin-left:auto;font-size:.85rem}
.empty{padding:2rem;text-align:center;color:#666}
</style>
</head>
<body>
<header class="top">
  <h1>Cockpit RGAA — revue humaine</h1>
  <div class="sub">Site : <strong>${escapeHtml(data.meta.url)}</strong> · Référentiel ${escapeHtml(data.meta.referentiel)} · Audit ${escapeHtml(data.meta.date || '')}</div>
</header>
<div class="wrap">
  <div class="progress">
    <div><strong id="progLabel">0 / ${data.totalTasks} vérifications traitées</strong> · temps restant estimé : <strong id="timeLeft">—</strong></div>
    <div class="bar"><span id="progBar"></span></div>
    <div class="kpis">
      ${data.conso ? `<span class="kpi">Taux provisoire : <b>${data.conso.taux} %</b></span>
      <span class="kpi" style="color:var(--c)">Conformes : <b>${data.conso.counts.C}</b></span>
      <span class="kpi" style="color:var(--nc)">Non conformes : <b>${data.conso.counts.NC}</b></span>
      <span class="kpi" style="color:var(--na)">Non applicables : <b>${data.conso.counts.NA}</b></span>
      <span class="kpi" style="color:var(--nd)">À vérifier : <b>${data.conso.counts.ND}</b></span>` : ''}
    </div>
  </div>

  <div class="tabs" role="tablist" id="tabs"></div>
  <div id="passhelp" class="passhelp"></div>
  <div id="content" aria-live="polite"></div>
</div>

<div class="toolbar">
  <span class="note-hint">Vos réponses sont enregistrées automatiquement dans ce navigateur.
    Raccourcis : <span class="kbd">↓</span>/<span class="kbd">↑</span> naviguer ·
    <span class="kbd">C</span> conforme · <span class="kbd">N</span> non conforme ·
    <span class="kbd">A</span> non applicable · <span class="kbd">E</span> expliquer</span>
  <button class="btn" id="exportBtn">⬇️ Exporter mes réponses (JSON)</button>
  <button class="btn ghost" id="importBtn">⬆️ Importer</button>
  <input type="file" id="importFile" accept="application/json" hidden>
  <button class="btn ghost" id="resetBtn">Réinitialiser</button>
</div>

<script id="cockpit-data" type="application/json">${json}</script>
<script>
const DATA = JSON.parse(document.getElementById('cockpit-data').textContent);
const STORE_KEY = 'cockpit-rgaa-' + DATA.meta.slug;
let answers = {};
try { answers = JSON.parse(localStorage.getItem(STORE_KEY) || '{}'); } catch(e){ answers = {}; }
let activePass = DATA.passes[0].key;
const PASS_MIN = {clavier:2,'lecteur-ecran':2.5,zoom:2,'ia-review':1,manuel:1.5};

function esc(s){ const d=document.createElement('div'); d.textContent = s==null?'':String(s); return d.innerHTML; }
function save(){ localStorage.setItem(STORE_KEY, JSON.stringify(answers)); updateProgress(); }
function tasksOfPass(p){ return DATA.tasks.filter(t=>t.pass===p); }
function answered(t){ return answers[t.id] && answers[t.id].verdict; }

function updateProgress(){
  const total = DATA.tasks.length;
  const done = DATA.tasks.filter(answered).length;
  document.getElementById('progLabel').textContent = done + ' / ' + total + ' vérifications traitées';
  document.getElementById('progBar').style.width = total? (done/total*100)+'%' : '0';
  let min = 0;
  for(const t of DATA.tasks){ if(!answered(t)) min += (PASS_MIN[t.pass]||1.5); }
  document.getElementById('timeLeft').textContent = min>0 ? ('~ ' + Math.round(min) + ' min') : 'terminé 🎉';
  // maj badges d'onglets
  for(const p of DATA.passes){
    const el = document.getElementById('badge-'+p.key);
    if(el){ const ts=tasksOfPass(p.key); el.textContent = ts.filter(answered).length + '/' + ts.length; }
  }
}

function renderTabs(){
  const tabs = document.getElementById('tabs'); tabs.innerHTML='';
  for(const p of DATA.passes){
    const ts = tasksOfPass(p.key);
    const b = document.createElement('button');
    b.className='tab'; b.setAttribute('role','tab');
    b.setAttribute('aria-selected', p.key===activePass ? 'true':'false');
    b.innerHTML = esc(p.icon+' '+p.label) + ' <span class="badge" id="badge-'+p.key+'">'+ts.filter(answered).length+'/'+ts.length+'</span>';
    b.onclick = ()=>{ activePass=p.key; renderTabs(); renderContent(); };
    tabs.appendChild(b);
  }
}

function verdictRadios(t){
  const cur = (answers[t.id]||{}).verdict || '';
  const opt = (val,lbl)=>{
    const sel = cur===val ? ' sel':'';
    return '<label class="v-'+val+sel+'"><input type="radio" name="v-'+esc(t.id)+'" value="'+val+'"'+(cur===val?' checked':'')+'>'+lbl+'</label>';
  };
  return '<div class="verdicts" role="radiogroup" aria-label="Verdict">'+
    opt('C','Conforme')+opt('NC','Non conforme')+opt('NA','Non applicable')+'</div>';
}

function shotsHtml(list, captionPrefix){
  if(!list || !list.length) return '';
  return '<div class="shots">'+list.filter(s=>s.screenshot).map(s=>
    '<figure><img loading="lazy" src="'+esc(s.screenshot)+'" alt="Capture localisant l\\'élément concerné">'+
    '<figcaption>'+esc(captionPrefix||'')+esc(s.selector||s.text||'')+'</figcaption></figure>'
  ).join('')+'</div>';
}

function cardHtml(t){
  const a = answers[t.id]||{};
  let ai='';
  if(t.ai){
    ai = '<div class="aibox"><span class="tag">🤖 Proposition IA :</span> '+
      '<strong>'+esc(t.ai.verdict)+'</strong> (confiance '+Math.round((t.ai.confidence||0)*100)+' %) — '+esc(t.ai.justification||'')+
      shotsHtml(t.ai.elements,'')+'</div>';
  }
  return '<div class="card" id="card-'+esc(t.id)+'">'+
    '<div class="meta">Page : <a href="'+esc(t.url)+'" target="_blank" rel="noopener">'+esc(t.pageTitle)+'</a>'+
      (answered(t)?' · <span class="done-flag">✓ traité</span>':'')+'</div>'+
    '<div class="instr"><strong>À vérifier :</strong> '+esc(t.instruction)+'</div>'+
    shotsHtml(t.evidence,'Défaut détecté : ')+
    ai+
    verdictRadios(t)+
    '<label>Note / justification (optionnelle)'+
    '<textarea rows="2" data-note="'+esc(t.id)+'" placeholder="Observation, contexte, recommandation…">'+esc(a.note||'')+'</textarea></label>'+
  '</div>';
}

function renderContent(){
  const help = DATA.passes.find(p=>p.key===activePass);
  document.getElementById('passhelp').innerHTML = '<strong>'+esc(help.icon+' '+help.label)+'</strong> — '+esc(help.help);
  const content = document.getElementById('content'); content.innerHTML='';
  const ts = tasksOfPass(activePass);
  if(!ts.length){ content.innerHTML = '<div class="empty">Aucune vérification dans cette passe. 🎉</div>'; return; }
  // regroupe par critère
  const byCrit = {};
  for(const t of ts){ (byCrit[t.critId] = byCrit[t.critId]||[]).push(t); }
  for(const critId of Object.keys(byCrit).sort(cmpCrit)){
    const group = byCrit[critId];
    const first = group[0];
    const g = document.createElement('div'); g.className='group';
    g.innerHTML =
      '<h3><span class="crit">'+esc(critId)+'</span> '+esc(first.critTitle)+
        ' <button class="btn ghost" data-explain="'+esc(critId)+'">Explique-moi ce critère</button>'+
        '<span class="bulk"><button class="btn ghost" data-bulk="'+esc(critId)+'">Appliquer un verdict à toutes ces pages</button></span></h3>'+
      '<div class="explain" id="explain-'+esc(critId)+'"></div>'+
      group.map(cardHtml).join('');
    content.appendChild(g);
  }
  bindEvents();
  updateProgress();
}

function cmpCrit(a,b){ const [ta,na]=a.split('.').map(Number); const [tb,nb]=b.split('.').map(Number); return ta-tb || na-nb; }

function explainHtml(critId){
  const e = DATA.explanations[critId];
  if(!e) return '<em>Explication indisponible.</em>';
  let h = '<h4>Critère '+esc(e.id)+' — '+esc(e.topicName)+'</h4>';
  h += '<p><strong>'+esc(e.title)+'</strong></p>';
  if(e.tests && e.tests.length){
    h += '<p>Tests officiels RGAA :</p><ul>'+e.tests.map(t=>'<li>'+esc(t.id)+' — '+esc(t.text)+'</li>').join('')+'</ul>';
  }
  if(e.glossary && e.glossary.length){
    h += '<p>Définitions utiles :</p>'+e.glossary.map(g=>'<div class="glossaire"><strong>'+esc(g.title)+'</strong> — '+esc(g.body)+'</div>').join('');
  }
  h += '<p class="note-hint">Passe recommandée : '+esc(e.meta.pass)+'. '+(e.meta.aiQuestion?('Question de pertinence : '+esc(e.meta.aiQuestion)):'')+'</p>';
  return h;
}

function bindEvents(){
  document.querySelectorAll('[data-explain]').forEach(b=>b.onclick=()=>{
    const id=b.getAttribute('data-explain'); const box=document.getElementById('explain-'+id);
    if(!box.innerHTML) box.innerHTML = explainHtml(id);
    box.classList.toggle('open');
  });
  document.querySelectorAll('.verdicts input').forEach(r=>r.onchange=()=>{
    const id=r.name.substring(2); answers[id]=answers[id]||{}; answers[id].verdict=r.value; save();
    // refresh visuel du groupe de ce radio
    const card=document.getElementById('card-'+id); if(card){ card.querySelectorAll('.verdicts label').forEach(l=>l.classList.remove('sel')); r.closest('label').classList.add('sel');
      if(!card.querySelector('.done-flag')){ const m=card.querySelector('.meta'); m.innerHTML += ' · <span class="done-flag">✓ traité</span>'; } }
  });
  document.querySelectorAll('[data-note]').forEach(t=>t.oninput=()=>{
    const id=t.getAttribute('data-note'); answers[id]=answers[id]||{}; answers[id].note=t.value; save();
  });
  document.querySelectorAll('[data-bulk]').forEach(b=>b.onclick=()=>{
    const critId=b.getAttribute('data-bulk');
    const v = prompt('Verdict à appliquer à toutes les pages du critère '+critId+' dans cette passe ?\\nTapez C, NC ou NA :');
    if(!v) return; const V=v.trim().toUpperCase(); if(!['C','NC','NA'].includes(V)){ alert('Verdict invalide.'); return; }
    for(const t of tasksOfPass(activePass)) if(t.critId===critId){ answers[t.id]=answers[t.id]||{}; answers[t.id].verdict=V; }
    save(); renderContent();
  });
}

document.getElementById('exportBtn').onclick=()=>{
  const payload={ auditSlug:DATA.meta.slug, url:DATA.meta.url, exportedAt:new Date().toISOString(), reponses:{} };
  for(const [id,a] of Object.entries(answers)){ if(a && a.verdict) payload.reponses[id]={verdict:a.verdict, note:a.note||''}; }
  const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob); const link=document.createElement('a');
  link.href=url; link.download='reponses-humaines.json'; link.click(); URL.revokeObjectURL(url);
};
document.getElementById('importBtn').onclick=()=>document.getElementById('importFile').click();
document.getElementById('importFile').onchange=(e)=>{
  const f=e.target.files[0]; if(!f) return; const reader=new FileReader();
  reader.onload=()=>{ try{ const d=JSON.parse(reader.result); const r=d.reponses||d; for(const [id,a] of Object.entries(r)) answers[id]=a; save(); renderContent(); alert('Réponses importées.'); }catch(err){ alert('Fichier invalide.'); } };
  reader.readAsText(f);
};
document.getElementById('resetBtn').onclick=()=>{ if(confirm('Effacer toutes vos réponses ?')){ answers={}; save(); renderContent(); } };

// ---------- raccourcis clavier ----------
// ↓/↑ (ou J/K) : naviguer entre les cartes · C / N / A : verdict (puis carte
// suivante) · E : explication du critère de la carte courante.
let kIndex = -1;
function kCards(){ return [...document.querySelectorAll('#content .card')]; }
function kFocus(i){
  const cards = kCards(); if(!cards.length) return;
  kIndex = Math.max(0, Math.min(cards.length-1, i));
  cards.forEach(c=>c.classList.remove('kfocus'));
  const el = cards[kIndex];
  el.classList.add('kfocus');
  el.scrollIntoView({block:'center', behavior:'smooth'});
}
function kVerdict(val){
  const cards = kCards(); if(kIndex<0||!cards[kIndex]) return;
  const radio = cards[kIndex].querySelector('input[type=radio][value="'+val+'"]');
  if(radio){ radio.checked = true; radio.dispatchEvent(new Event('change')); }
  kFocus(kIndex+1);
}
document.addEventListener('keydown', (ev)=>{
  const tag = (document.activeElement && document.activeElement.tagName) || '';
  if(['TEXTAREA','INPUT','SELECT'].includes(tag)){
    if(ev.key==='Escape') document.activeElement.blur();
    return; // ne pas intercepter la saisie
  }
  if(ev.metaKey||ev.ctrlKey||ev.altKey) return;
  const k = ev.key.toLowerCase();
  if(k==='arrowdown'||k==='j'){ ev.preventDefault(); kFocus(kIndex+1); }
  else if(k==='arrowup'||k==='k'){ ev.preventDefault(); kFocus(kIndex-1); }
  else if(k==='c'){ ev.preventDefault(); kVerdict('C'); }
  else if(k==='n'){ ev.preventDefault(); kVerdict('NC'); }
  else if(k==='a'){ ev.preventDefault(); kVerdict('NA'); }
  else if(k==='e'){
    ev.preventDefault();
    const cards=kCards(); if(kIndex<0||!cards[kIndex]) return;
    const group = cards[kIndex].closest('.group');
    const btn = group && group.querySelector('[data-explain]');
    if(btn) btn.click();
  }
});

renderTabs(); renderContent(); updateProgress();
</script>
</body>
</html>`;
}

function escapeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function escapeAttr(s) {
  return escapeHtml(s);
}
