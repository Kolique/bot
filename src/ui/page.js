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
  <div class="tabs" style="margin-bottom:1rem">
    <button class="tab" id="tabAudits" aria-selected="true">🔍 Audits</button>
    <button class="tab" id="tabFactu" aria-selected="false">💶 Facturation</button>
  </div>

  <div id="viewAudits">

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
    <p style="margin:1rem 0 .2rem"><strong>Options :</strong></p>
    <div class="row">
      <button class="btn ghost" id="btnPdf" title="Convertit tous les livrables HTML en PDF A4">📑 Exporter en PDF</button>
      <button class="btn ghost" id="btnCorrectifs" title="Offre « audit + correction » : correctifs de code générés par IA (livrable séparé)">🛠 Correctifs de code (IA) — option</button>
      <span id="compareZone" class="row" style="gap:.4rem"></span>
    </div>
  </div>

  </div><!-- /viewAudits -->

  <div id="viewFactu" class="hidden">

    <div class="card">
      <h2 style="cursor:pointer" id="emToggle">🏢 Mes informations de facturation <span class="muted" id="emSummary" style="font-weight:normal;font-size:.85rem"></span></h2>
      <div id="emBody" class="hidden">
        <div class="row" style="margin-bottom:.6rem">
          <input type="text" id="emRaison" placeholder="Raison sociale (ex. Rey Marumengan EI)" style="flex:1;min-width:220px;border:1px solid var(--bord);border-radius:6px;padding:.5rem">
          <input type="text" id="emSiret" placeholder="SIRET" style="min-width:180px;border:1px solid var(--bord);border-radius:6px;padding:.5rem">
        </div>
        <textarea id="emAdresse" rows="2" placeholder="Adresse complète (rue, CP, ville)" style="width:100%;border:1px solid var(--bord);border-radius:6px;padding:.5rem;margin-bottom:.6rem"></textarea>
        <div class="row" style="margin-bottom:.6rem">
          <label class="chk">Régime TVA
            <select id="emTvaMode" style="display:block;margin-top:.2rem">
              <option value="franchise">Franchise en base (micro) — TVA non applicable</option>
              <option value="assujetti">Assujetti — TVA 20 %</option>
            </select>
          </label>
          <input type="text" id="emTvaNum" placeholder="N° TVA intracom. (si assujetti)" style="min-width:200px;border:1px solid var(--bord);border-radius:6px;padding:.5rem">
          <input type="text" id="emIban" placeholder="IBAN (affiché sur les factures)" style="min-width:240px;border:1px solid var(--bord);border-radius:6px;padding:.5rem">
          <label class="chk">Paiement à (jours)
            <input type="number" id="emDelai" min="0" max="120" style="display:block;width:80px;border:1px solid var(--bord);border-radius:6px;padding:.5rem;margin-top:.2rem">
          </label>
        </div>
        <div class="row"><button class="btn" id="emSave">💾 Enregistrer</button><span class="muted" id="emSaved"></span></div>
      </div>
    </div>

    <div class="card">
      <h2>Nouveau document</h2>
      <div class="row" style="margin-bottom:.6rem">
        <label class="chk">Type
          <select id="docType" style="display:block;margin-top:.2rem">
            <option value="devis">Devis</option>
            <option value="facture">Facture</option>
          </select>
        </label>
        <input type="text" id="docObjet" placeholder="Objet (ex. Audit d'accessibilité RGAA du site exemple.fr)" style="flex:1;min-width:280px;border:1px solid var(--bord);border-radius:6px;padding:.5rem">
      </div>
      <div class="row" style="margin-bottom:.6rem">
        <input type="text" id="fCliNom" placeholder="Client — raison sociale" style="flex:1;min-width:200px;border:1px solid var(--bord);border-radius:6px;padding:.5rem">
        <input type="email" id="fCliEmail" placeholder="E-mail du client" style="min-width:200px;border:1px solid var(--bord);border-radius:6px;padding:.5rem">
        <button class="btn ghost" id="fCliFromAudit" title="Reprend l'entité de l'audit courant">↩︎ Reprendre l'entité de l'audit</button>
      </div>
      <textarea id="fCliAdresse" rows="2" placeholder="Adresse du client" style="width:100%;border:1px solid var(--bord);border-radius:6px;padding:.5rem;margin-bottom:.6rem"></textarea>
      <div class="row" style="margin-bottom:.4rem">
        <strong>Prestations</strong>
        <select id="presetSel" style="max-width:420px"></select>
        <button class="btn ghost" id="presetAdd">+ Ajouter</button>
        <button class="btn ghost" id="ligneAdd">+ Ligne vide</button>
      </div>
      <div style="overflow-x:auto"><table id="lignesTable" style="min-width:600px"></table></div>
      <div class="row" style="margin-top:.6rem;justify-content:flex-end">
        <strong id="docTotal" style="font-size:1.05rem"></strong>
      </div>
      <div class="row" style="margin-top:.4rem">
        <button class="btn big" id="docCreate">📄 Créer le document</button>
        <span class="muted" id="docCreated"></span>
      </div>
    </div>

    <div class="card">
      <h2>Documents émis</h2>
      <div style="overflow-x:auto"><table id="docsTable" style="min-width:720px"></table></div>
      <p class="muted" id="docsEmpty" style="margin-bottom:0"></p>
    </div>

  </div><!-- /viewFactu -->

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
  $('livLinks').innerHTML=(a.livrables||[]).map(f=>'<a class="oklink" target="_blank" href="/audit/'+encodeURIComponent(a.slug)+'/livrables/'+encodeURIComponent(f)+'">'+(f.endsWith('.pdf')?'📕':'📄')+' '+esc(f)+'</a>').join('')||'<span class="muted">Pas encore générés (étape 6).</span>';
  $('btnPdf').disabled=running; $('btnCorrectifs').disabled=running;
  // contre-audit : proposé si un autre audit consolidé du même site existe
  const cz=$('compareZone');
  if((a.comparables||[]).length){
    if(!cz.dataset.built||cz.dataset.slug!==a.slug){
      cz.dataset.built='1'; cz.dataset.slug=a.slug;
      cz.innerHTML='<select id="compareSel">'+a.comparables.map(c=>'<option value="'+esc(c.slug)+'">'+esc((c.createdAt||'').slice(0,10))+' — '+c.taux+' %</option>').join('')+'</select>'+
        '<button class="btn ghost" id="btnCompare">🔁 Contre-audit (comparer)</button>';
      $('btnCompare').onclick=()=>runStepExtra('compare',{refSlug:$('compareSel').value});
    }
    const bc=$('btnCompare'); if(bc) bc.disabled=running;
  } else { cz.innerHTML='<span class="muted">Contre-audit : disponible dès qu\\'un second audit du même site sera consolidé.</span>'; cz.dataset.built=''; }

  // notification fin de job
  if(busyWas&&!running&&S.job){ document.title=(S.job.state==='done'?'✓ ':'✗ ')+'Cockpit RGAA'; }
  busyWas=running;
}

async function runStep(action){
  try{ await api('/api/step',{step:action,mock:$('mockChk').checked}); refresh(); }
  catch(e){ alert(e.message); }
}
async function runStepExtra(action,extra){
  try{ await api('/api/step',{step:action,mock:$('mockChk').checked,...extra}); refresh(); }
  catch(e){ alert(e.message); }
}
$('btnPdf').onclick=()=>runStep('pdf');
$('btnCorrectifs').onclick=()=>{
  if(confirm("Générer les correctifs de code par IA ?\\n\\nC'est l'option « audit + correction » : un livrable séparé (correctifs-techniques.html) avec le code avant/après pour chaque non-conformité. Nécessite une clé API (ou le mode simulé)."))
    runStep('correctifs');
};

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

// ================= Facturation =================
let FACTU=null, LIGNES=[], emLoaded=false;
const eur=n=>n.toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2})+' €';

function switchTab(factu){
  $('viewAudits').classList.toggle('hidden',factu);
  $('viewFactu').classList.toggle('hidden',!factu);
  $('tabAudits').setAttribute('aria-selected',factu?'false':'true');
  $('tabFactu').setAttribute('aria-selected',factu?'true':'false');
  if(factu) loadFactu();
}
$('tabAudits').onclick=()=>switchTab(false);
$('tabFactu').onclick=()=>switchTab(true);
$('emToggle').onclick=()=>$('emBody').classList.toggle('hidden');

function renderEmetteur(){
  const f=(S.config&&S.config.facturation)||{};
  const ok=f.raisonSociale&&f.siret;
  $('emSummary').textContent=ok?('— '+f.raisonSociale+' · SIRET '+f.siret+' · '+(f.tvaMode==='franchise'?'TVA non applicable':'TVA 20 %')):'— à compléter (repris sur chaque devis/facture)';
  if(!ok) $('emBody').classList.remove('hidden');
  if(emLoaded) return; emLoaded=true;
  $('emRaison').value=f.raisonSociale||''; $('emSiret').value=f.siret||'';
  $('emAdresse').value=f.adresse||''; $('emTvaMode').value=f.tvaMode||'franchise';
  $('emTvaNum').value=f.tvaNumero||''; $('emIban').value=f.iban||'';
  $('emDelai').value=f.delaiPaiement!==undefined?f.delaiPaiement:30;
}
$('emSave').onclick=async()=>{
  try{
    S.config=await api('/api/config',{facturation:{
      raisonSociale:$('emRaison').value,siret:$('emSiret').value,adresse:$('emAdresse').value,
      tvaMode:$('emTvaMode').value,tvaNumero:$('emTvaNum').value,iban:$('emIban').value,
      delaiPaiement:$('emDelai').value,
    }});
    $('emSaved').textContent='Enregistré ✓'; setTimeout(()=>{$('emSaved').textContent='';},2500);
    emLoaded=false; renderEmetteur();
  }catch(e){ alert(e.message); }
};

function renderLignes(){
  const t=$('lignesTable');
  t.innerHTML='<tr><th>Désignation</th><th style="width:70px">Qté</th><th style="width:110px">PU HT (€)</th><th style="width:110px">Total HT</th><th style="width:40px"></th></tr>'+
    LIGNES.map((l,i)=>'<tr>'+
      '<td><input data-li="'+i+'" data-f="designation" value="'+esc(l.designation)+'" style="width:100%;border:1px solid var(--bord);border-radius:4px;padding:.3rem"></td>'+
      '<td><input data-li="'+i+'" data-f="qte" type="number" min="0" step="0.5" value="'+l.qte+'" style="width:100%;border:1px solid var(--bord);border-radius:4px;padding:.3rem"></td>'+
      '<td><input data-li="'+i+'" data-f="pu" type="number" min="0" step="10" value="'+l.pu+'" style="width:100%;border:1px solid var(--bord);border-radius:4px;padding:.3rem"></td>'+
      '<td style="text-align:right">'+eur(l.qte*l.pu)+'</td>'+
      '<td><button class="btn ghost" data-del="'+i+'" title="Supprimer la ligne">✕</button></td>'+
    '</tr>').join('');
  t.querySelectorAll('input[data-li]').forEach(inp=>inp.onchange=()=>{
    const l=LIGNES[parseInt(inp.dataset.li,10)]; const f=inp.dataset.f;
    l[f]=f==='designation'?inp.value:(parseFloat(inp.value)||0);
    renderLignes();
  });
  t.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{LIGNES.splice(parseInt(b.dataset.del,10),1);renderLignes();});
  const ht=LIGNES.reduce((s,l)=>s+l.qte*l.pu,0);
  const fr=(S.config&&S.config.facturation&&S.config.facturation.tvaMode)!=='assujetti';
  $('docTotal').textContent='Total HT : '+eur(ht)+(fr?' (TVA non applicable)':' · TTC : '+eur(ht*1.2));
}

function renderDocs(){
  const t=$('docsTable'); const docs=(FACTU&&FACTU.docs)||[];
  $('docsEmpty').textContent=docs.length?'':'Aucun document pour l\\'instant. Créez votre premier devis ci-dessus.';
  t.innerHTML=docs.length?'<tr><th>N°</th><th>Type</th><th>Date</th><th>Client</th><th style="text-align:right">Total</th><th>Statut</th><th>Actions</th></tr>'+
    docs.map(d=>{
      const opts=(FACTU.statuts[d.type]||[]).map(s=>'<option'+(s===d.statut?' selected':'')+'>'+esc(s)+'</option>').join('');
      return '<tr>'+
      '<td class="mono">'+esc(d.numero)+'</td>'+
      '<td>'+(d.type==='devis'?'Devis':'Facture')+'</td>'+
      '<td>'+esc(d.date)+'</td>'+
      '<td>'+esc((d.client&&d.client.nom)||'—')+'</td>'+
      '<td style="text-align:right">'+eur(d.totaux.ttc)+'</td>'+
      '<td><select data-st="'+esc(d.id)+'">'+opts+'</select></td>'+
      '<td><a class="oklink" target="_blank" href="/factu/'+esc(d.id)+'.html">Voir / PDF</a>'+
        (d.type==='devis'?' <button class="btn ghost" data-conv="'+esc(d.id)+'">→ Facture</button>':'')+
        ' <button class="btn ghost" data-rm="'+esc(d.id)+'" title="Supprimer">🗑</button></td>'+
      '</tr>';}).join(''):'';
  t.querySelectorAll('[data-st]').forEach(sel=>sel.onchange=async()=>{
    try{ await api('/api/factu/statut',{id:sel.dataset.st,statut:sel.value}); loadFactu(); }catch(e){ alert(e.message); }
  });
  t.querySelectorAll('[data-conv]').forEach(b=>b.onclick=async()=>{
    try{ const r=await api('/api/factu/convert',{id:b.dataset.conv}); alert('Facture '+r.facture.numero+' créée à partir du devis.'); loadFactu(); }catch(e){ alert(e.message); }
  });
  t.querySelectorAll('[data-rm]').forEach(b=>b.onclick=async()=>{
    if(!confirm('Supprimer ce document ? (attention : la numérotation des factures émises doit rester continue)'))return;
    try{ await api('/api/factu/delete',{id:b.dataset.rm}); loadFactu(); }catch(e){ alert(e.message); }
  });
}

async function loadFactu(){
  try{
    FACTU=await api('/api/factu');
    $('presetSel').innerHTML=FACTU.prestations.map((p,i)=>'<option value="'+i+'">'+esc(p.designation.slice(0,60))+(p.pu?' — '+eur(p.pu):'')+'</option>').join('');
    renderEmetteur(); renderLignes(); renderDocs();
  }catch(e){ /* serveur */ }
}
$('presetAdd').onclick=()=>{
  const p=FACTU.prestations[parseInt($('presetSel').value,10)];
  if(p) LIGNES.push({designation:p.designation,qte:1,pu:p.pu});
  renderLignes();
};
$('ligneAdd').onclick=()=>{LIGNES.push({designation:'',qte:1,pu:0});renderLignes();};
$('fCliFromAudit').onclick=()=>{
  if(S.audit&&S.audit.client){
    $('fCliNom').value=S.audit.client.entite||''; $('fCliEmail').value=S.audit.client.contactEmail||'';
    if(!$('docObjet').value) $('docObjet').value="Audit d'accessibilité RGAA 4.1.2 — "+S.audit.url;
  } else alert('Aucun audit en cours.');
};
$('docCreate').onclick=async()=>{
  if(!LIGNES.length){ alert('Ajoutez au moins une prestation.'); return; }
  if(!$('fCliNom').value.trim()){ alert('Renseignez le client.'); return; }
  try{
    const r=await api('/api/factu/save',{
      type:$('docType').value,
      objet:$('docObjet').value,
      client:{nom:$('fCliNom').value,adresse:$('fCliAdresse').value,email:$('fCliEmail').value},
      lignes:LIGNES,
      auditSlug:S.audit?S.audit.slug:null,
    });
    $('docCreated').innerHTML='Créé ✓ — <a target="_blank" href="/factu/'+esc(r.doc.id)+'.html">'+esc(r.doc.numero)+'</a>';
    LIGNES=[]; renderLignes(); loadFactu();
  }catch(e){ alert(e.message); }
};

async function refresh(){ try{ S=await api('/api/state'); render(); }catch(e){ /* serveur arrêté */ } }
refresh(); setInterval(refresh,1500);
</script>
</body>
</html>`;
}
