# Instructions projet — Cockpit RGAA

## Règle n° 1 : tenir MEMOIRE.md à jour

`MEMOIRE.md` est la mémoire de référence du projet (business + fonctionnement + architecture +
décisions). **À chaque modification du code, des offres ou des décisions, mettre à jour
MEMOIRE.md dans le même commit.** Aucun écart ne doit exister entre le code et ce document.
Avant toute session de travail, le lire pour se remettre dans le contexte.

## Règle n° 2 : l'honnêteté des verdicts est non négociable

Aucun critère ne doit être « Conforme » sans preuve positive (règle réellement évaluée, source
brut réellement validé). En cas de doute : « Non déterminé » → cockpit humain. Ne jamais gonfler
le taux. Toute nouvelle vérification automatique doit respecter ce principe.

## Conventions du projet

- Tout en **français** : interface, livrables, messages CLI, commentaires de code.
- Référentiel : uniquement les JSON officiels DINUM (`data/rgaa-officiel/`), jamais de libellés
  RGAA reformulés de mémoire.
- 100 % local : pas de base de données, pas de service distant (hors API Claude, optionnelle).
  Le serveur UI n'écoute que sur 127.0.0.1.
- `config.json`, `facturation.json`, `audits/` ne sont JAMAIS committés (données privées).
- ESM partout (`type: module`), Node ≥ 20.

## Tester

```bash
# site de démo (défauts d'accessibilité volontaires)
cd examples/demo-boutique && python3 -m http.server 8099 &
cd ../.. && COCKPIT_AI_MOCK=1 node bin/cockpit.js run http://127.0.0.1:8099/ --max 20 --yes
node bin/cockpit.js ui --no-open   # interface sur http://127.0.0.1:4321
```

- `COCKPIT_AI_MOCK=1` : jugements IA simulés (0 token, déterministes).
- Dans les sandbox où Playwright ne trouve pas son navigateur : le binaire pré-installé est
  résolu automatiquement (`CHROMIUM_PATH`, défaut `/opt/pw-browsers/chromium`).
- Après toute modification de l'interface (`src/ui/page.js`), vérifier l'absence d'erreur
  JavaScript au chargement (piège : les `\n` dans les chaînes du template doivent être `\\n`).
- Après toute modification des verdicts, relancer le pipeline sur la démo et vérifier que le
  round-trip complet (cockpit → import → consolidation → 0 non-déterminé) fonctionne.

## Branche de travail

Développer sur `claude/audit-complet-x444sr` (pousser avec `git push -u origin <branche>`).
