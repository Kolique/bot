# Cockpit RGAA

**Usine d'audit d'accessibilité numérique assistée par IA — v1 100 % locale (ligne de commande + fichiers).**

Le Cockpit RGAA automatise tout ce qui peut l'être dans un audit RGAA 4.1.2 (tests par code + jugements par IA),
puis remet à l'auditeur humain une liste de travail claire pour ce qui exige un humain, et génère enfin tous les
livrables client. La machine ne conclut jamais « conforme » sur un critère qu'elle n'a pas réellement vérifié.

> Règle d'or : **la machine fait tout ce qu'elle peut → liste de travail humaine claire → livrables.**
> Règle d'honnêteté : **aucun critère non vérifié n'apparaît comme conforme, aucun taux gonflé.**

## Stack

Node.js + **Playwright** (crawl, captures, DOM) + **axe-core** (tests automatiques) + **SDK Anthropic / Claude**
(jugements de pertinence en vision) + **ExcelJS** (grille tableur). Cockpit et livrables en HTML/JSON/CSV autonomes.
Le référentiel provient des **fichiers officiels DINUM** (`data/rgaa-officiel/`), pas d'une reformulation de mémoire.

## Démarrage rapide (interface graphique)

```bash
npm install
npx playwright install chromium   # une seule fois
npm start                         # ouvre le tableau de bord dans votre navigateur
```

Le tableau de bord (http://127.0.0.1:4321, 100 % local) permet de tout faire à la souris :

0. **⚙️ Paramètres** : clé API Anthropic, modèle IA, seuil de revue humaine, identité de
   l'auditeur, nombre de pages exploré par défaut — tout est configurable depuis l'interface
   (stocké dans `config.json`, jamais versionné) ;
1. Collez l'URL du site → **« Explorer le site »** ;
2. Validez l'échantillon proposé (cases à cocher) ;
3. **« Lancer l'audit machine (étapes 2 → 6) »** — suivi en direct + compteur de coût IA ;
4. Renseignez l'**entité auditée** (raison sociale, contact) — les documents légaux se remplissent ;
5. Ouvrez le **cockpit de revue humaine**, traitez les cartes, exportez vos réponses ;
6. Réimportez le fichier : taux et livrables se recalculent automatiquement ;
7. Téléchargez les livrables.

L'onglet **💶 Facturation** gère les devis et factures : informations d'émetteur
(SIRET, régime TVA, IBAN, délai de paiement), pré-réglages des offres (pré-audit flash,
audit complet, correction, monitoring), numérotation automatique continue (DEV-AAAA-NNN /
FA-AAAA-NNN), conversion devis → facture, suivi des statuts et documents HTML imprimables
avec les mentions légales françaises (TVA non applicable art. 293 B du CGI en franchise,
pénalités de retard, indemnité forfaitaire de 40 €…). Données stockées localement dans
`facturation.json` (jamais versionné).

Sans clé API Claude, cochez « IA simulée » ou laissez l'étape IA se faire sauter proprement
(les critères concernés basculent en revue humaine).

La ligne de commande ci-dessous reste disponible pour les scripts et l'automatisation.

## Installation (ligne de commande)

```bash
npm install
```

Playwright a besoin d'un navigateur Chromium. En local :

```bash
npx playwright install chromium
```

(Dans certains environnements pré-provisionnés, pointez `CHROMIUM_PATH` vers le binaire existant.)

## Le déroulé en 6 étapes

| Étape | Commande | Ce qu'elle fait |
|------|----------|-----------------|
| 1. Cartographie & échantillon | `cockpit init <url>` | Explore le site, regroupe les pages par gabarit, propose un échantillon DINUM (pages obligatoires + 1 page/gabarit + parcours clés). |
| 2. Tests automatiques | `cockpit scan` | Exécute axe-core sur l'échantillon, mappe chaque résultat vers un critère RGAA, capture l'élément fautif surligné. |
| 3. Jugements IA | `cockpit ia` | Interroge Claude (vision) sur les critères de pertinence ; tout verdict < 90 % de confiance part en revue humaine. |
| 4. Cockpit humain | `cockpit cockpit` | Génère un HTML interactif : 4 passes (clavier, lecteur d'écran, zoom, revue IA) + vérifications manuelles, cartes de tâches, « Explique-moi ce critère », progression, export JSON. |
| 5. Consolidation | `cockpit consolidate` | Fusionne verdicts code + IA + humains, calcule le taux officiel, génère la grille tableur (`.xlsx` + `.csv`). |
| 6. Livrables | `cockpit livrables` | Génère le jeu complet de livrables (voir ci-dessous). |

## Les livrables générés

1. **Grille d'audit RGAA** (`grille-audit-rgaa.xlsx` + `.csv`) — les 106 critères avec statut,
   commentaires de l'auditeur, et une feuille « Détail par page » (critères × pages de l'échantillon) ;
2. **Rapport d'audit** (`rapport-audit.html`) — méthodologie, échantillon, résultats par thématique,
   non-conformités priorisées avec captures, sélecteurs et recommandations ;
3. **Taux de conformité** — calculé selon la formule officielle, il détermine l'état du site :
   totalement conforme (100 %), partiellement conforme (≥ 50 %), non conforme (< 50 %) ;
4. **Déclaration d'accessibilité** (`declaration-accessibilite.html`) — format réglementaire, à publier
   avec un lien en pied de page du site ;
5. **Schéma pluriannuel de mise en accessibilité** (`schema-pluriannuel.html`) — politique sur 3 ans,
   pré-rempli avec les résultats de l'audit, à faire signer par la direction de l'entité et à publier ;
6. **Plan d'actions annuel** (`plan-actions-annuel.html`) — déclinaison opérationnelle du schéma :
   corrections priorisées par sévérité + actions transverses, à publier avec le schéma ;
7. **E-mail de restitution** (`email-restitution.txt`) — prêt à envoyer au client.

## Options (séparées de l'audit complet)

- `cockpit correctifs` — **offre « audit + correction »** : correctifs de code générés par IA
  (avant/après + explication) pour chaque non-conformité, dans un livrable séparé
  (`correctifs-techniques.html`). À faire relire par un développeur.
- `cockpit compare [refSlug]` — **contre-audit** : compare l'audit courant à un audit antérieur du
  même site (corrections constatées, non-conformités restantes, régressions) →
  `rapport-evolution.html`. C'est la brique du monitoring.
- `cockpit pdf` — exporte tous les livrables en **PDF A4**.

Ces trois options sont aussi des boutons dans l'interface (carte « Résultats »).

**Raccourcis clavier du cockpit de revue** : `↓`/`↑` naviguer · `C` conforme · `N` non conforme ·
`A` non applicable (et passage à la carte suivante) · `E` explication du critère.

Entre l'étape 4 et la 5, l'auditeur ouvre `cockpit.html`, traite les cartes, exporte ses réponses puis :

```bash
cockpit import reponses-humaines.json
cockpit consolidate
cockpit livrables
```

Raccourci bout-en-bout (utilise l'échantillon proposé sans pause) :

```bash
cockpit run <url> --yes
```

## Essai immédiat (site de démonstration fourni)

Une boutique de démonstration avec défauts d'accessibilité volontaires est incluse :

```bash
# 1. servez le site de démo
cd examples/demo-boutique && python3 -m http.server 8099 &

# 2. lancez l'audit
cd ../.. && node bin/cockpit.js init http://127.0.0.1:8099/ --max 20
node bin/cockpit.js scan
COCKPIT_AI_MOCK=1 node bin/cockpit.js ia      # jugements IA simulés (hors-ligne)
node bin/cockpit.js cockpit
node bin/cockpit.js consolidate
node bin/cockpit.js livrables
```

Ouvrez ensuite `audits/<domaine>-<date>/cockpit.html` et `audits/<domaine>-<date>/livrables/`.

## Étape IA : clé et modèle

L'étape 3 utilise l'API Claude. Fournissez votre clé :

```bash
export ANTHROPIC_API_KEY=sk-ant-...
node bin/cockpit.js ia
```

Variables utiles :

- `ANTHROPIC_API_KEY` — clé API (sinon l'étape est ignorée proprement et les critères concernés passent en revue humaine).
- `COCKPIT_AI_MODEL` — modèle vision (défaut `claude-sonnet-5` ; `claude-haiku-4-5` pour réduire le coût).
- `COCKPIT_AI_THRESHOLD` — seuil de confiance de bascule vers l'humain (défaut `0.9`).
- `COCKPIT_AI_MOCK=1` — jugements simulés déterministes (tests hors-ligne, sans clé).

**Compteur de coût.** L'étape 3 affiche en direct le nombre d'appels, les tokens consommés et le
coût estimé en dollars (barème dans `src/step3-ia/client.js`). Le total est conservé dans
`audit.json` et affiché dans le tableau de bord. Ordre de grandeur : ~1 à 1,50 $ par audit de
10 pages avec le modèle par défaut.

**Facturation.** L'API Anthropic est facturée à l'usage via la [console](https://platform.claude.com),
indépendamment d'un abonnement Claude / Claude Max (qui couvre le chat et Claude Code, pas les
appels API de cet outil). Quelques euros de crédit API suffisent pour de nombreux audits.

## Où vivent les données

Chaque audit est un dossier autonome `audits/<domaine>-<date>/` :

```
audit.json                 méta (URL, auditeur, étapes)
sitemap.json               résultat du crawl
echantillon.json           échantillon proposé — ÉDITABLE avant l'étape 2
findings.json              verdicts par page/critère + preuves
pages/<id>/*.png           captures (pleine page + éléments surlignés)
cockpit.html               le cockpit humain interactif
reponses-humaines.json     réponses réimportées
consolidation.json         verdicts consolidés + taux
livrables/                 rapport, déclaration, plan d'action, e-mail, grille
```

## Structure du code

```
bin/cockpit.js               CLI orchestrateur
src/referentiel/             chargement officiel + classement des 106 critères (auto/IA/humain)
src/step1-cartographie/      crawl, regroupement par gabarit, échantillon DINUM
src/step2-auto/              axe-core, sondes DOM, captures, mapping RGAA
src/step3-ia/                jugements Claude vision + extracteurs d'éléments
src/step4-cockpit/           génération du cockpit HTML
src/step5-consolidation/     fusion des verdicts, taux, grille tableur
src/step6-livrables/         rapport, déclaration, plan d'action, e-mail
data/rgaa-officiel/          criteres.json + glossaire.json (DINUM)
examples/demo-boutique/      site de test avec défauts volontaires
```

## Limites connues de la v1

- Les tests automatiques couvrent les critères automatisables ; la majorité des 106 critères exige un jugement
  humain — c'est le rôle du cockpit, pas un défaut.
- La validité W3C complète (critère 8.2) n'est pas exécutée intégralement (seuls quelques contrôles le sont) et
  reste à confirmer par l'auditeur.
- Le crawl est same-origin et volontairement limité (`--max`) ; ajustez l'échantillon à la main si besoin.

## Évolutivité

Le moteur est modulaire (étapes découplées, référentiel isolé) en vue d'un futur SaaS en marque blanche. La v1
ne construit pas le SaaS : elle reste locale, en fichiers.
