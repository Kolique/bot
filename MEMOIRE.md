# MÉMOIRE — Cockpit RGAA : le business et l'outil

> Document de référence rédigé pour survivre à la perte de l'historique de conversation.
> Il décrit **le projet business**, **ce que fait l'outil**, **comment il est construit**,
> **les décisions prises** et **ce qui reste à faire**. Dernière mise à jour : 2026-07-28.
>
> **Règle de tenue à jour (voir CLAUDE.md) : toute modification du code, des offres ou des
> décisions doit mettre à jour ce document dans le même commit.**

---

## 1. Le business

**Qui :** auditeur solo en accessibilité numérique, en France.

**Contexte marché :** depuis le 28 juin 2025, l'European Accessibility Act (EAA) oblige les
entreprises (> 10 salariés ou > 2 M€ CA) vendant des services B2C en ligne (e-commerce, banque,
transport, médias…) à rendre leurs sites accessibles. En France, le référentiel opérationnel est
le **RGAA 4.1.2** (106 critères), aligné sur la norme EN 301 549. Les contrôles DGCCRF ont
commencé ; la majorité des PME ne sont ni conformes ni au courant.

**Les offres :**

| Offre | Prix | Contenu |
|---|---|---|
| Pré-audit flash | ~490 € | diagnostic rapide, produit d'appel |
| Audit complet « opposable » | 2 500–4 500 € | rapport signé + déclaration + plan d'action |
| Audit + correction | sur devis | l'auditeur corrige lui-même les non-conformités |
| Monitoring (à terme) | 99–199 €/mois | re-scans réguliers + alertes |

**Avantage compétitif :** un pipeline qui automatise tout ce qui peut l'être (tests par code +
jugements par IA) pour livrer plus vite et moins cher que les cabinets classiques, avec validation
humaine systématique — c'est la signature de l'auditeur qui rend l'audit opposable.

**Règle d'or du projet :** la machine fait tout ce qu'elle peut → elle remet une liste de travail
claire pour ce qui exige un humain → elle génère tous les livrables.

**Règle d'honnêteté (non négociable) :** l'outil distingue toujours testé-par-code / évalué-par-IA /
validé-par-humain. Aucun critère non vérifié n'apparaît comme conforme. Un « Conforme » automatique
exige une **preuve positive** (règle réellement évaluée). Pas de taux gonflé.

**Points de vigilance juridiques (à maîtriser en rendez-vous) :**
- La sanction « 50 000 € par service » relève de l'article 47 de la loi de 2005 (secteur public et
  très grandes entreprises) ; pour les PME sous EAA, le régime de sanction passe par la DGCCRF /
  code de la consommation. Ne pas mélanger les deux en argumentaire.
- Le **schéma pluriannuel** est une obligation stricte de l'article 47 (public, CA > 250 M€) ;
  pour les clients EAA c'est la **déclaration d'accessibilité** qui est centrale. Fournir le schéma
  reste un excellent plus commercial — le présenter comme tel.
- Assurance RC professionnelle indispensable (documents signés à portée juridique).
- Facturation électronique B2B obligatoire progressivement (2026-2027) : la facturation V1 locale
  suffit en micro-entreprise ; prévoir un export Factur-X plus tard.

---

## 2. Ce que fait l'outil (v1, 100 % locale)

Un outil Node.js (CLI + interface web locale) qui réalise un audit RGAA 4.1.2 de bout en bout.
Aucune base de données, aucun serveur distant : chaque audit est un dossier de fichiers.

### Les 6 étapes du pipeline

1. **Cartographie & échantillon** (`cockpit init <url>`) — crawl same-origin (Playwright/Chromium),
   regroupement des pages par gabarit (signature structurelle du DOM), proposition d'échantillon
   selon la méthode DINUM : pages obligatoires (accueil, contact, mentions légales, accessibilité,
   plan du site, aide, authentification), ≥ 1 page par gabarit, parcours clés (fiche produit,
   panier, tunnel de commande). Échantillon éditable avant la suite.
2. **Tests automatiques** (`cockpit scan`) — axe-core sur chaque page, mapping règle axe → critère
   RGAA (`src/referentiel/mapping-axe.js`), sondes DOM d'applicabilité, captures d'écran avec
   l'élément fautif **surligné en rouge** + sélecteur CSS (preuve). Verdicts C/NC/NA/ND par
   critère et par page. « C » automatique seulement avec preuve positive (règle axe évaluée) ;
   « NA » si aucun élément concerné ; sinon « ND » (à vérifier).
3. **Jugements IA** (`cockpit ia`) — pour ~20 critères de **pertinence** (alt d'image pertinent ?
   lien explicite ? titre de page décrivant la page ? étiquette de champ claire ?…) : appel de
   l'API Claude en vision (capture recadrée + extrait HTML + question), réponse JSON structurée
   (verdict + confiance + justification). **Confiance < seuil (défaut 0,9) → renvoi automatique
   en revue humaine.** Compteur de coût en direct (appels, tokens, $). Mode `COCKPIT_AI_MOCK=1`
   pour tester sans clé (0 €). Sans clé : étape sautée proprement, critères → revue humaine.
4. **Cockpit humain** (`cockpit cockpit`) — LE cœur du produit : un HTML interactif autonome qui
   liste TOUT ce qui reste à faire, organisé en passes : A·clavier, B·lecteur d'écran, C·zoom
   200 %, D·revue des verdicts IA douteux, E·manuel. Chaque tâche = une carte : page, critère,
   capture, instruction précise, boutons Conforme/Non conforme/Non applicable, note, bouton
   « Explique-moi ce critère » (tests officiels + glossaire DINUM — l'outil est aussi une école
   RGAA). Progression + temps restant estimé. Réponses sauvegardées en localStorage, export JSON.
   Les critères « portée site » (12.1, 12.2, 13.3…) n'ont qu'UNE carte pour tout le site.
   **Tout critère encore ND apparaît dans le cockpit — aucun trou de routage possible.**
5. **Consolidation** (`cockpit import <réponses.json>` puis `cockpit consolidate`) — fusion des
   verdicts (humain > IA-confiant > auto), agrégation par critère (NC si une page NC ; ND si une
   page ND — jamais compté conforme), **taux officiel = C / (C+NC+ND)**. Grille tableur
   `.xlsx` (3 feuilles : Synthèse, Grille avec commentaires, **Détail par page** = 106 critères ×
   pages) + `.csv`.
6. **Livrables** (`cockpit livrables`) — générés en français dans `audits/<slug>/livrables/` :
   - `grille-audit-rgaa.xlsx` / `.csv` — la grille des 106 critères ;
   - `rapport-audit.html` — méthodologie, échantillon, synthèse par thématique, non-conformités
     priorisées par sévérité (impact axe) avec captures/sélecteurs/recommandations ;
   - `declaration-accessibilite.html` — format réglementaire (état de conformité, contenus non
     accessibles, contact, voies de recours — Défenseur des droits) ;
   - `schema-pluriannuel.html` — politique 3 ans pré-remplie (engagement, organisation, état des
     lieux, plans annuels), zones [À COMPLÉTER], bloc signature direction ;
   - `plan-actions-annuel.html` — déclinaison opérationnelle : corrections priorisées + 6 actions
     transverses, colonnes Responsable/Échéance ;
   - `email-restitution.txt` — e-mail client prêt à envoyer.
   Tous mentionnent : « audit assisté par IA, validé et signé par un auditeur humain ».

Raccourci : `cockpit run <url> --yes` enchaîne 1→6. `cockpit status` montre l'état.

### Les options (séparées de l'audit complet)

- **Correctifs de code IA** (`cockpit correctifs`) — l'offre « audit + correction » : pour chaque
  non-conformité disposant d'un extrait de code, l'IA génère le code corrigé (avant/après +
  explication) dans un livrable séparé `correctifs-techniques.html`. Ne modifie aucun verdict.
  Nécessite la clé API (ou mock). Coût suivi comme l'étape 3.
- **Contre-audit** (`cockpit compare [refSlug]`) — compare l'audit courant à un audit antérieur du
  même site : évolution du taux, non-conformités corrigées / restantes / nouvelles, régressions
  signalées. Produit `rapport-evolution.html`. **C'est la brique du monitoring par abonnement**
  (relancer un audit + compare = un re-scan mensuel).
- **Export PDF** (`cockpit pdf`) — convertit tous les livrables HTML en PDF A4 via Chromium.

Dans l'interface, ces trois options sont des boutons dans « Résultats & revue humaine » (le
contre-audit propose la liste des audits antérieurs du même site).

### Raccourcis clavier du cockpit

`↓`/`↑` (ou J/K) naviguer entre les cartes · `C` conforme · `N` non conforme · `A` non applicable
(puis passage automatique à la carte suivante) · `E` explication du critère · `Échap` sortir d'un
champ. Inactifs pendant la saisie d'une note.

### Validation du code source (critère 8.2)

Vérifiée automatiquement à l'étape 2 avec html-validate (local) : imbrication des balises,
attributs dupliqués, identifiants uniques — les tests officiels du critère. **La validation porte
sur le code source BRUT** (re-téléchargé avec les cookies de la page), pas sur le DOM sérialisé
que le navigateur aurait déjà « réparé » ; si le source brut est inaccessible, repli sur le DOM
avec verdict au plus ND (jamais un « conforme » non prouvé). Verdict C/NC automatique avec les
erreurs (ligne + message) en preuve.

### L'interface graphique (`npm start` → http://127.0.0.1:4321)

Deux onglets :

**🔍 Audits** — panneau ⚙️ Paramètres (clé API masquée, modèle IA avec coût indicatif, seuil de
revue, pages max, identité auditeur), URL + « Explorer », validation de l'échantillon par cases à
cocher, bouton « Lancer l'audit machine (2→6) » avec journal en direct + case « IA simulée »,
formulaire « Entité auditée » (raison sociale + contact → injectés dans les documents légaux,
livrables regénérés à l'enregistrement), compteur 💰 Coût IA, liens cockpit + livrables, réimport
des réponses avec recalcul automatique.

**💶 Facturation** — infos émetteur (SIRET, régime TVA franchise/assujetti, IBAN, délai de
paiement), création devis/factures avec les 4 offres en pré-réglages, lignes éditables, reprise en
un clic de l'entité de l'audit courant, **numérotation continue** (DEV-AAAA-NNN / FA-AAAA-NNN),
conversion devis → facture, statuts, documents HTML imprimables avec mentions légales (« TVA non
applicable, art. 293 B du CGI » en franchise, pénalités de retard, indemnité 40 €, « Bon pour
accord » sur devis).

---

## 3. Architecture technique

**Stack :** Node.js ≥ 20 (ESM), Playwright + Chromium (crawl, captures, DOM), axe-core (tests
auto), SDK Anthropic (jugements vision), ExcelJS (grille), commander (CLI), node:http (interface —
zéro dépendance UI). Interface et livrables 100 % français.

```
bin/cockpit.js                 CLI (init, scan, ia, cockpit, import, consolidate, livrables, run, status, ui)
src/config.js                  config.json local : clé API, modèle, seuil, auditeur, facturation (env > config > défaut)
src/utils/browser.js           lancement Chromium (CHROMIUM_PATH, proxy, bypass localhost)
src/utils/io.js                fichiers, logger, ROOT/DATA_DIR/AUDITS_DIR
src/referentiel/index.js       fusion criteres.json officiel DINUM + meta.js ; verdicts C/NC/NA/ND ; explications
src/referentiel/meta.js        classement des 106 critères : auto/autoConform/ai/human, passe, instruction, question IA, portée site
src/referentiel/mapping-axe.js règle axe ↔ critère RGAA (2 sens)
src/audit/project.js           un audit = dossier audits/<domaine>-<date>/ (audit.json, sitemap, echantillon, findings, conso)
src/step1-cartographie/        crawler.js (BFS same-origin, détection pages obligatoires) + echantillon.js (gabarits, DINUM)
src/step2-auto/                axe-runner.js (axe + sondes DOM) + screenshot.js (surlignage rouge) + index.js (verdicts)
src/step3-ia/                  client.js (SDK + mock + barème prix + coût) + extractors.js (éléments à juger) + index.js
src/step4-cockpit/             index.js (construction des tâches) + template.js (HTML autonome du cockpit)
src/step5-consolidation/       index.js (fusion + taux) + grille.js (xlsx 3 feuilles + csv)
src/step6-livrables/           commun.js (sévérités, remédiations, coquille HTML) + index.js (5 documents + email)
src/facturation/index.js       store facturation.json, numérotation, totaux, rendu devis/facture
src/ui/server.js               serveur local 127.0.0.1:4321 (API + fichiers d'audit + docs facturation)
src/ui/page.js                 tableau de bord (2 onglets)
data/rgaa-officiel/            criteres.json + glossaire.json OFFICIELS (dépôt DISIC/accessibilite.numerique.gouv.fr)
examples/demo-boutique/        site de test local avec défauts volontaires (10 pages + iframe)
```

**Fichiers locaux jamais versionnés :** `config.json` (clé API), `facturation.json` (données
commerciales), `audits/` (données clients), `node_modules/`.

**Répartition des 106 critères** (meta.js) : 41 testables par code (dont 9 concluables seuls avec
preuve), 20 avec jugement IA, 77 nécessitant l'humain (passes : ~11 clavier, ~6 lecteur d'écran,
~5 zoom, ~23 revue IA, ~61 manuel). Un audit 10 pages ≈ 450-500 vérifications humaines
(bouton « appliquer à toutes les pages » pour accélérer).

**Coût IA** (barème dans `src/step3-ia/client.js`, à jour 07/2026) : audit démo 10 pages ≈ 126
appels ≈ 0,33-0,50 $ avec Sonnet 5 (défaut), ~0,16 $ Haiku 4.5, ~0,80 $ Opus 5. La clé API est
facturée à l'usage sur platform.claude.com — **indépendant** d'un abonnement Claude/Max.
Recommandation : Sonnet 5 pour l'audit opposable, Haiku possible pour le pré-audit flash.

### Décisions importantes (et pourquoi)

- **Référentiel officiel embarqué** : les libellés des 106 critères et le glossaire viennent des
  JSON DINUM, jamais reformulés de mémoire (fiabilité juridique).
- **Preuve positive pour « Conforme » auto** : une règle axe non exécutée ne vaut pas conformité ;
  aucun élément à tester → NA ; sinon ND → cockpit (corrigé le 2026-07-28).
- **Validation 8.2 sur le source brut** : le DOM sérialisé est réparé par le navigateur et
  masquerait les défauts de balisage ; sans source brut, jamais de « conforme » (revue du
  2026-07-28). Le contre-audit ne propose que des références ANTÉRIEURES à l'audit courant.
- **Seuil de confiance IA** : verdict < 90 % → revue humaine. La consolidation n'applique JAMAIS
  un verdict IA sous le seuil.
- **Aucun ND invisible** : tout critère non tranché apparaît dans le cockpit.
- **Une carte « site » pour les critères de portée site**, réponse propagée aux pages applicables
  (jamais aux pages NA).
- **Mode mock déterministe** (`COCKPIT_AI_MOCK=1`) pour tester tout le pipeline hors-ligne.
- **Env > config > défaut** pour tous les réglages (scripts/CI possibles, interface pour l'humain).
- **Serveur UI lié à 127.0.0.1 uniquement** (jamais exposé), garde anti-traversée sur les fichiers.

### Environnements

Sur la machine de l'auditeur : `npm install && npx playwright install chromium && npm start`.
Dans le sandbox de dev (Claude Code) : Chromium pré-installé → `CHROMIUM_PATH=/opt/pw-browsers/chromium`
(géré automatiquement par `src/utils/browser.js`) ; réseau externe bloqué → tests sur
`examples/demo-boutique` servi par `python3 -m http.server 8099`.

---

## 4. État du projet et roadmap

**Fait (v1 complète, testée de bout en bout sur la démo) :** les 6 étapes, l'interface 2 onglets,
la configuration intégrale par l'interface, le compteur de coût, les 7 livrables, la facturation.
Branche : `claude/audit-complet-x444sr` sur `Kolique/bot`.

**Décision produit :** le « pré-audit flash » en tant que mode outillé a été **abandonné**
(décision de l'auditeur, 2026-07-28) — l'offre commerciale à 490 € existe toujours mais sera
servie avec l'outil standard.

**Fait en plus (2026-07-28) :** contre-audit/comparaison (base du monitoring), correctifs de code
IA en option séparée, raccourcis clavier du cockpit, validation W3C du 8.2 (html-validate),
export PDF des livrables.

**Reste à faire côté outil (backlog) :**
- Automatisation du monitoring (planification des re-scans + alerte e-mail — la brique compare existe) ;
- A/B de modèles (Haiku vs Sonnet sur un même échantillon vs vérité humaine) ;
- Export Factur-X (facturation électronique B2B) ;
- Éventuellement app de bureau (Tauri/Electron) ;
- À terme : SaaS marque blanche pour agences (le moteur est modulaire pour ça — on n'y est pas).

**Prospection :** `prospection/liste-prospects.md` recense les secteurs et ~250 organisations
soumises aux obligations (EAA / art. 47), avec critères légaux, priorités commerciales (★),
sources pour étendre la base (Pappers/NAF, FEVAD, ACPR, BOAMP…) et méthode de qualification en
5 minutes (dont le signal n° 1 : absence de déclaration d'accessibilité en pied de page). Règle
déontologique : ne jamais affirmer une non-conformité sans audit — montrer des faits constatés.

**Reste à faire côté auditeur (hors outil) :** installer sur sa machine, créer la clé API
(5-10 € de crédit), premier audit d'essai réel, apprendre NVDA/navigation clavier (le cockpit est
l'école), assurance RC pro, devis/contrats types (l'onglet Facturation fournit devis/factures),
son propre site vitrine (à auditer avec l'outil = démo commerciale).

**Limites connues v1 :** crawl same-origin limité par `--max` ; la majorité des critères RGAA
exige de toute façon un humain (c'est le rôle du cockpit, pas un défaut) ; facturation V1 non
certifiée (suffisant en micro) ; les correctifs IA doivent être relus par un développeur avant
mise en production (libellés [À compléter] à remplacer).
