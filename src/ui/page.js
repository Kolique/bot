// Tableau de bord HTML de l'interface graphique locale (français, autonome).
// La page interroge l'API locale (/api/state) et pilote les étapes par boutons.

export function renderDashboard() {
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Cockpit RGAA — tableau de bord</title>
<style>
:root{--vert:#2b5c3f;--vert2:#3c7a55;--bg:#f5f6f5;--bord:#dcdfdc;--nc:#e11d48;--c:#16a34a;--nd:#d97706;--na:#6b7280}
*{box-sizing:border-box}
body{margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;background:var(--bg);color:#1f2421;line-height:1.5}
header{background:var(--vert);color:#fff;padding:1rem 1.5rem}
header h1{margin:0;font-size:1.3rem}
header .sub{opacity:.85;font-size:.88rem}
.wrap{max-width:980px;margin:0 auto;padding:1.25rem}
.card{background:#fff;border:1px solid var(--bord);border-radius:10px;padding:1.1rem 1.25rem;margin-bottom:1rem}
.card h2{margin:.1rem 0 .7rem;font-size:1.02rem;color:var(--vert)}
.row{display:flex;gap:.6rem;flex-wrap:wrap;align-items:center}
input[type=url],input[type=number],select{border:1px solid var(--bord);border-radius:6px;padding:.55rem .7rem;font-size:.95rem}
input[type=url]{flex:1;min-width:260px}
input[type=number]{width:90px}
.btn{background:var(--vert);color:#fff;border:none;border-radius:6px;padding:.55rem 1rem;cursor:pointer;font-size:.92rem}
.btn:disabled{opacity:.45;cursor:not-allowed}
.btn.ghost{background:#fff;color:var(--vert);border:1px solid var(--vert)}
.btn.big{font-size:1rem;padding:.7rem 1.3rem}
.steps{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:.55rem}
.step{border:1px solid var(--bord);border-radius:8px;padding:.6rem;text-align:center;font-size:.85rem;background:#fafbfa}
.step .num{display:inline-block;width:1.5rem;height:1.5rem;line-height:1.5rem;border-radius:50%;background:#e6e9e6;color:#555;font-weight:bold;margin-bottom:.25rem}
.step.done .num{background:var(--c);color:#fff}
.step.running .num{background:var(--nd);color:#fff}
.step .btn{margin-top:.45rem;width:100%;font-size:.8rem;padding:.4rem .3rem}
table{border-collapse:collapse;width:100%;font-size:.87rem}
th,td{border-bottom:1px solid var(--bord);padding:.45rem .5rem;text-align:left;vertical-align:top}
th{color:#555;font-weight:600}
.pill{display:inline-block;border-radius:999px;padding:.05rem .6rem;font-size:.78rem;color:#fff}
.p-c{background:var(--c)}.p-nc{background:var(--nc)}.p-na{background:var(--na)}.p-nd{background:var(--nd)}
.console{background:#10241a;color:#c9e8d5;border-radius:8px;padding:.8rem 1rem;font-family:ui-monospace,Consolas,monospace;font-size:.8rem;max-height:230px;overflow:auto;white-space:pre-wrap}
.muted{color:#666;font-size:.85rem}
.taux{font-size:2.1rem;font-weight:bold;color:var(--vert)}
.warn{background:#fff7ed;border-left:4px solid var(--nd);padding:.6rem .9rem;border-radius:4px;font-size:.88rem;margin:.5rem 0}
.oklink{display:inline-block;margin:.15rem .4rem .15rem 0;padding:.4rem .7rem;border:1px solid var(--vert);border-radius:6px;color:var(--vert);text-decoration:none;font-size:.86rem;background:#fff}
.spin{display:inline-block;width:.85em;height:.85em;border:2px solid #fff;border-top-color:transparent;border-radius:50%;animation:r 0.8s linear infinite;vertical-align:-2px}
@keyframes r{to{transform:rotate(360deg)}}
label.chk{font-size:.9rem;user-select:none}
.hidden{display:none}
</style>
</head>
<body>
<header>
  <h1>🛩️ Cockpit RGAA — tableau de bord</h1>
  <div class="sub">Audit d'accessibilité RGAA 4.1.2 assisté par IA · 100 % local</div>
</header>
<div class="wrap">

  <div class="card" id="cardSettings">
    <h2 style="cursor:pointer" id="settingsToggle">⚙️ Paramètres <span class="muted" id="settingsSummary" style="font-weight:normal;font-size:.85rem"></span></h2>
    <div id="settingsBody" class="hidden">
      <div class="row" style="margin-bottom:.6rem">
        <label class="chk" style="flex:1;min-width:260px">Clé API Anthropic
          <input type="password" id="cfgKey" placeholder="sk-ant-…" style="width:100%;border:1px solid var(--bord);border-radius:6px;padding:.5rem" autocomplete="off">
        </label>
        <span class="muted" id="cfgKeyStatus"></span>
        <button class="btn ghost" id="cfgKeyClear" title="Oublier la clé enregistrée">Effacer la clé</button>
      </div>
      <div class="row" style="margin-bottom:.6rem">
        <label class="chk">Modèle IA
          <select id="cfgModel" style="display:block;margin-top:.2rem"></select>
        </label>
        <label class="chk">Seuil de revue humaine
          <input type="number" id="cfgThreshold" min="0.5" max="1" step="0.05" style="display:block;width:90px;border:1px solid var(--bord);border-radius:6px;padding:.5rem;margin-top:.2rem">
        </label>
        <label class="chk">Pages explorées max (défaut)
          <input type="number" id="cfgMaxPages" min="3" max="500" style="display:block;width:90px;border:1px solid var(--bord);border-radius:6px;padding:.5rem;margin-top:.2rem">
        </label>
      </div>
      <p style="margin:.6rem 0 .3rem"><strong>Auditeur</strong> <span class="muted">(repris dans tous les livrables signés)</span></p>
      <div class="row" style="margin-bottom:.6rem">
        <input type="text" id="cfgNom" placeholder="Nom et prénom" style="border:1px solid var(--bord);border-radius:6px;padding:.5rem">
        <input type="text" id="cfgOrg" placeholder="Organisme / société" style="border:1px solid var(--bord);border-radius:6px;padding:.5rem">
        <input type="email" id="cfgEmail" placeholder="E-mail" style="border:1px solid var(--bord);border-radius:6px;padding:.5rem">
        <input type="text" id="cfgTel" placeholder="Téléphone (optionnel)" style="border:1px solid var(--bord);border-radius:6px;padding:.5rem">
      </div>
      <div class="row">
        <button class="btn" id="cfgSave">💾 Enregistrer les paramètres</button>
        <span class="muted" id="cfgSaved"></span>
      </div>
      <p class="muted" style="margin-bottom:0">La clé est stockée localement dans <code>config.json</code> (jamais versionné). Les variables d'environnement restent prioritaires si présentes.</p>
    </div>
  </div>

  <div class="card" id="cardNew">
    <h2>Nouvel audit</h2>
    <div class="row">
      <input type="url" id="siteUrl" placeholder="https://le-site-a-auditer.fr" autofocus>
      <label class="chk">Pages max <input type="number" id="maxPages" value="40" min="3" max="300"></label>
      <button class="btn big" id="btnInit">🔍 Explorer le site</button>
    </div>
    <p class="muted" style="margin-bottom:0">L'outil explore le site, regroupe les pages par gabarit et propose un échantillon selon la méthode DINUM.</p>
    <div class="row" id="switchRow" style="margin-top:.6rem"></div>
  </div>

  <div class="card hidden" id="cardAudit">
    <h2 id="auditTitle">Audit en cours</h2>
    <div class="steps" id="stepsGrid"></div>
    <p class="muted" id="iaCostLine" style="margin:.7rem 0 0"></p>
  </div>

  <div class="card hidden" id="cardSample">
    <h2>Échantillon proposé — à valider avant les tests</h2>
    <p class="muted">Décochez les pages à exclure, ajoutez-en depuis le fichier <code>echantillon.json</code> si besoin, puis lancez les tests.</p>
    <div style="max-height:300px;overflow:auto"><table id="sampleTable"></table></div>
    <div class="row" style="margin-top:.7rem">
      <button class="btn big" id="btnChain">🚀 Lancer l'audit machine (étapes 2 → 6)</button>
      <label class="chk" id="mockLabel"><input type="checkbox" id="mockChk"> IA simulée (sans clé API)</label>
      <span class="muted" id="keyInfo"></span>
    </div>
  </div>

  <div class="card hidden" id="cardJob">
    <h2 id="jobTitle">Progression</h2>
    <div class="console" id="jobLog"></div>
  </div>

  <div class="card hidden" id="cardClient">
    <h2>Entité auditée (le client)</h2>
    <p class="muted">Ces informations remplissent la déclaration d'accessibilité, le schéma pluriannuel et le plan d'actions. Les livrables sont regénérés automatiquement à l'enregistrement.</p>
    <div class="row">
      <input type="text" id="cliEntite" placeholder="Raison sociale (ex. La Belle Épicerie SARL)" style="flex:1;min-width:240px;border:1px solid var(--bord);border-radius:6px;padding:.5rem">
      <input type="email" id="cliEmail" placeholder="E-mail de contact accessibilité" style="min-width:220px;border:1px solid var(--bord);border-radius:6px;padding:.5rem">
      <button class="btn" id="cliSave">💾 Enregistrer</button>
      <span class="muted" id="cliSaved"></span>
    </div>
  </div>

  <div class="card hidden" id="cardResults">
    <h2>Résultats & revue humaine</h2>
    <div class="row">
      <div style="min-width:180px"><div class="taux" id="taux">—</div><div class="muted" id="tauxNote"></div></div>
      <div id="countPills" class="row"></div>
    </div>
    <div id="warnIncomplet"></div>
    <p style="margin:.8rem 0 .3rem"><strong>1. Revue humaine :</strong> <a class="oklink" id="cockpitLink" target="_blank" href="#">🧑‍💻 Ouvrir le cockpit de revue</a> <span class="muted" id="cockpitInfo"></span></p>
    <p style="margin:.3rem 0"><strong>2. Réimporter vos réponses :</strong>
      <input type="file" id="importFile" accept="application/json">
      <span class="muted">(le fichier « reponses-humaines.json » exporté depuis le cockpit — le taux et les livrables se recalculent automatiquement)</span>
    </p>
    <p style="margin:.8rem 0 .2rem"><strong>3. Livrables :</strong></p>
    <div id="livLinks"></div>
  </div>

</div>
<script>
let S=null, busyWas=false;
const $=id=>document.getElementById(id);
const esc=s=>{const d=document.createElement('div');d.textContent=s==null?'':String(s);return d.innerHTML;};

async function api(path,body){
  const r=await fetch(path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:undefined);
  const j=await r.json().catch(()=>({}));
  if(!r.ok) throw new Error(j.error||('Erreur '+r.status));
  return j;
}

function stepDef(){
  const a=S.audit||{}; const e=a.etapes||{};
  return [
    {n:1,label:'Cartographie',done:!!e['1-cartographie']},
    {n:2,label:'Tests auto',done:!!e['2-tests-auto'],action:'scan',need:!!e['1-cartographie']},
    {n:3,label:'Jugements IA',done:!!e['3-ia'],action:'ia',need:!!e['2-tests-auto']},
    {n:4,label:'Cockpit humain',done:!!e['4-cockpit'],action:'cockpit',need:!!e['2-tests-auto']},
    {n:5,label:'Consolidation',done:!!e['5-consolidation'],action:'consolidate',need:!!e['2-tests-auto']},
    {n:6,label:'Livrables',done:!!e['6-livrables'],action:'livrables',need:!!e['5-consolidation']},
  ];
}

let cfgLoaded=false;
function renderConfig(){
  const c=S.config; if(!c) return;
  $('settingsSummary').textContent='— modèle : '+c.model+' · seuil : '+c.threshold+' · clé API : '+(c.hasKey?('✓ '+c.keyHint):'✗ absente');
  $('cfgKeyStatus').textContent=c.hasKey?('Clé enregistrée ('+c.keyHint+')'):'Aucune clé — l\\'étape IA sera sautée ou simulée.';
  if(cfgLoaded) return; // ne pas écraser la saisie en cours à chaque poll
  cfgLoaded=true;
  if(!c.hasKey) $('settingsBody').classList.remove('hidden'); // premier lancement : panneau ouvert
  $('cfgModel').innerHTML=(c.modeles||[]).map(m=>'<option value="'+esc(m.id)+'"'+(m.id===c.model?' selected':'')+'>'+esc(m.label)+'</option>').join('');
  $('cfgThreshold').value=c.threshold;
  $('cfgMaxPages').value=c.maxPages;
  $('cfgNom').value=c.auditeur.nom||''; $('cfgOrg').value=c.auditeur.organisme||'';
  $('cfgEmail').value=c.auditeur.email||''; $('cfgTel').value=c.auditeur.telephone||'';
  $('maxPages').value=c.maxPages;
}

function render(){
  renderConfig();
  const running=S.job&&S.job.state==='running';
  $('btnInit').disabled=running; $('btnInit').innerHTML=running?'<span class="spin"></span> En cours…':'🔍 Explorer le site';
  // sélecteur d'audits existants
  api('/api/audits').then(({audits})=>{
    const row=$('switchRow');
    if(!audits.length){row.innerHTML='';return;}
    row.innerHTML='<span class="muted">Ou reprendre :</span> <select id="auditSel">'+
      audits.map(a=>'<option value="'+esc(a.slug)+'"'+(S.audit&&S.audit.slug===a.slug?' selected':'')+'>'+esc(a.slug)+' — '+esc(a.url)+'</option>').join('')+
      '</select> <button class="btn ghost" id="btnSel">Ouvrir</button>';
    $('btnSel').onclick=async()=>{await api('/api/select',{slug:$('auditSel').value});refresh();};
  }).catch(()=>{});

  const a=S.audit;
  $('cardAudit').classList.toggle('hidden',!a);
  $('cardSample').classList.toggle('hidden',!(a&&a.sample));
  $('cardJob').classList.toggle('hidden',!S.job);
  $('cardClient').classList.toggle('hidden',!a);
  $('cardResults').classList.toggle('hidden',!(a&&(a.conso||a.cockpit)));
  if(!a){return;}

  // entité auditée (ne pas écraser une saisie en cours)
  if(document.activeElement!==$('cliEntite')&&document.activeElement!==$('cliEmail')){
    if(!$('cliEntite').value) $('cliEntite').value=(a.client&&a.client.entite)||'';
    if(!$('cliEmail').value) $('cliEmail').value=(a.client&&a.client.contactEmail)||'';
  }

  $('auditTitle').textContent='Audit : '+a.url+'  ('+a.slug+')';
  // grille d'étapes
  const g=$('stepsGrid'); g.innerHTML='';
  for(const st of stepDef()){
    const div=document.createElement('div');
    const isRun=running&&S.job.name.includes('Étape '+st.n);
    div.className='step'+(st.done?' done':'')+(isRun?' running':'');
    div.innerHTML='<span class="num">'+(st.done?'✓':st.n)+'</span><br>'+esc(st.label)+
      (st.action?'<button class="btn ghost" '+((running||!st.need)?'disabled':'')+' data-a="'+st.action+'">'+(st.done?'Relancer':'Lancer')+'</button>':'');
    g.appendChild(div);
  }
  g.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>runStep(b.getAttribute('data-a')));

  // compteur de coût IA (rempli après l'étape 3)
  const ia=(a.etapes||{})['3-ia'];
  $('iaCostLine').textContent = (ia&&ia.cout)
    ? '💰 Coût IA : '+ia.cout.appels+' appel(s) · '+(ia.cout.input+ia.cout.output).toLocaleString('fr-FR')+' tokens · ~'+ia.cout.usd.toFixed(2)+' $'
      +(ia.mode==='mock'?' (simulation — 0 $)':'')
    : '';

  // échantillon
  if(a.sample){
    const t=$('sampleTable');
    t.innerHTML='<tr><th></th><th>Page</th><th>Motif</th></tr>'+a.sample.map(s=>
      '<tr><td><input type="checkbox" data-pid="'+esc(s.pageId)+'" '+(s.inclus?'checked':'')+'></td>'+
      '<td>'+esc(s.title||'')+'<br><span class="muted">'+esc(s.url)+'</span></td><td class="muted">'+esc(s.raison||'')+'</td></tr>').join('');
    t.querySelectorAll('input[data-pid]').forEach(c=>c.onchange=async()=>{
      const includes={}; t.querySelectorAll('input[data-pid]').forEach(x=>includes[x.getAttribute('data-pid')]=x.checked);
      await api('/api/echantillon',{includes});
    });
    $('btnChain').disabled=running;
    $('keyInfo').textContent=S.aiKey
      ?'Clé API ✓ — modèle : '+(S.config?S.config.model:'')
      :'Pas de clé API : renseignez-la dans ⚙️ Paramètres, ou cochez « IA simulée ».';
    if(!S.aiKey && !$('mockChk').dataset.touched) $('mockChk').checked=true;
  }

  // job
  if(S.job){
    $('jobTitle').innerHTML=(running?'<span class="spin" style="border-color:var(--vert);border-top-color:transparent"></span> ':'')+esc(S.job.name)+
      (S.job.state==='done'?' — terminé ✓':S.job.state==='error'?' — ÉCHEC':'');
    const el=$('jobLog'); const atBottom=el.scrollTop+el.clientHeight>=el.scrollHeight-30;
    el.textContent=S.job.log.join('\\n'); if(atBottom) el.scrollTop=el.scrollHeight;
  }

  // résultats
  if(a.conso){
    $('taux').textContent=a.conso.taux+' %';
    $('tauxNote').textContent=a.conso.complet?'Taux définitif':'Taux provisoire';
    const c=a.conso.counts;
    $('countPills').innerHTML='<span class="pill p-c">Conformes '+c.C+'</span> <span class="pill p-nc">Non conformes '+c.NC+'</span> <span class="pill p-na">Non applicables '+c.NA+'</span> <span class="pill p-nd">À vérifier '+c.ND+'</span>';
    $('warnIncomplet').innerHTML=a.conso.complet?'':'<div class="warn">⚠️ Il reste <strong>'+c.ND+'</strong> critère(s) à vérifier par vous : ouvrez le cockpit ci-dessous, traitez les cartes, exportez puis réimportez vos réponses.</div>';
  }
  if(a.cockpit){
    $('cockpitLink').href='/audit/'+encodeURIComponent(a.slug)+'/cockpit.html';
    $('cockpitInfo').textContent=(a.cockpitTasks?a.cockpitTasks+' vérification(s) à traiter':'')+(a.reponses?' · '+a.reponses+' réponse(s) déjà réimportée(s)':'');
  }
  $('livLinks').innerHTML=(a.livrables||[]).map(f=>'<a class="oklink" target="_blank" href="/audit/'+encodeURIComponent(a.slug)+'/livrables/'+encodeURIComponent(f)+'">📄 '+esc(f)+'</a>').join('')||'<span class="muted">Pas encore générés (étape 6).</span>';

  // notification fin de job
  if(busyWas&&!running&&S.job){ document.title=(S.job.state==='done'?'✓ ':'✗ ')+'Cockpit RGAA'; }
  busyWas=running;
}

async function runStep(action){
  try{ await api('/api/step',{step:action,mock:$('mockChk').checked}); refresh(); }
  catch(e){ alert(e.message); }
}

$('settingsToggle').onclick=()=>$('settingsBody').classList.toggle('hidden');
$('cfgSave').onclick=async()=>{
  try{
    const body={
      model:$('cfgModel').value,
      threshold:$('cfgThreshold').value,
      maxPages:$('cfgMaxPages').value,
      auditeur:{nom:$('cfgNom').value,organisme:$('cfgOrg').value,email:$('cfgEmail').value,telephone:$('cfgTel').value},
    };
    if($('cfgKey').value.trim()) body.apiKey=$('cfgKey').value.trim();
    S.config=await api('/api/config',body);
    $('cfgKey').value=''; $('cfgSaved').textContent='Enregistré ✓';
    setTimeout(()=>{$('cfgSaved').textContent='';},2500);
    cfgLoaded=false; renderConfig();
  }catch(e){ alert(e.message); }
};
$('cfgKeyClear').onclick=async()=>{
  if(!confirm('Oublier la clé API enregistrée ?'))return;
  S.config=await api('/api/config',{apiKey:'__CLEAR__'});
  cfgLoaded=false; renderConfig();
};
$('cliSave').onclick=async()=>{
  try{
    const r=await api('/api/client',{entite:$('cliEntite').value,contactEmail:$('cliEmail').value});
    $('cliSaved').textContent=r.livrablesRegeneres?'Enregistré ✓ — livrables regénérés':'Enregistré ✓';
    setTimeout(()=>{$('cliSaved').textContent='';},3000);
    refresh();
  }catch(e){ alert(e.message); }
};

$('btnInit').onclick=async()=>{
  try{ await api('/api/init',{url:$('siteUrl').value.trim(),max:$('maxPages').value}); refresh(); }
  catch(e){ alert(e.message); }
};
$('btnChain').onclick=()=>runStep('chain');
$('mockChk').onchange=function(){this.dataset.touched='1';};
$('importFile').onchange=function(){
  const f=this.files[0]; if(!f)return;
  const r=new FileReader();
  r.onload=async()=>{ try{ await api('/api/import',JSON.parse(r.result)); this.value=''; refresh(); }catch(e){ alert('Import impossible : '+e.message); } };
  r.readAsText(f);
};

async function refresh(){ try{ S=await api('/api/state'); render(); }catch(e){ /* serveur arrêté */ } }
refresh(); setInterval(refresh,1500);
</script>
</body>
</html>`;
}
