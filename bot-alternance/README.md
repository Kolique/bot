# Bot alternance data 🤖📊

Un bot local en Python qui, chaque jour :

1. interroge l'**API officielle La bonne alternance** pour vos villes ;
2. filtre les **offres d'alternance data** (mots-clés), dédoublonne et ignore les offres
   déjà vues ;
3. crée pour chaque nouvelle offre un **dossier de candidature prêt à l'emploi** :
   `offre.md` (lien pour postuler, description, compétences, téléphone recruteur…) +
   soit un CV et une lettre adaptés, soit un prompt à coller dans claude.ai ;
4. écrit un **RECAP.md** quotidien (offres + entreprises pour candidatures spontanées) ;
5. alimente un fichier de **suivi Excel** (`suivi_candidatures.csv`).

> ⚠️ **Le bot ne postule jamais automatiquement.** C'est vous qui envoyez chaque
> candidature (postuler automatiquement est interdit par les CGU des plateformes et
> contre-productif). Le bot ne scrape aucun site : il utilise uniquement l'API publique
> La bonne alternance, qui agrège déjà France Travail, Hellowork, Météojob et les ATS
> d'entreprises.

## Installation

Prérequis : Python 3.9 ou plus récent.

```bash
cd bot-alternance
pip install requests pyyaml
```

Testez immédiatement, sans aucune clé, avec le mode démonstration (hors-ligne) :

```bash
python bot_alternance.py --demo
```

## Créer le jeton La bonne alternance (gratuit)

1. Créez un compte sur <https://api.apprentissage.beta.gouv.fr/fr/compte/profil>
2. Générez un jeton API.
3. Ouvrez `config.yaml` (créé automatiquement au premier lancement à partir de
   `config.exemple.yaml`) et collez le jeton :

```yaml
lba_jeton: "votre-jeton-ici"
```

4. Lancez un vrai run :

```bash
python bot_alternance.py
```

## Configuration (`config.yaml`)

| Clé | Rôle | Défaut |
|---|---|---|
| `villes` | Liste `{nom, latitude, longitude, rayon_km}` | Paris (35 km), Dijon (60 km), Lyon (35 km) |
| `codes_rome` | Métiers data recherchés | M1403, M1405, M1805, M1806, M1802 |
| `niveau_diplome` | `null` = tous, `"7"` = bac+5 uniquement | `null` |
| `filtre` | `strict` (mots-clés obligatoires) ou `large` | `strict` |
| `mots_cles` | Mots-clés data pour le filtre strict | data, sql, power bi… |
| `candidatures_spontanees` | Nb d'entreprises listées dans le récap | 10 |
| `generation.mode` | `manuel` ou `api` (voir ci-dessous) | `manuel` |
| `generation.max_par_run` | Nb max d'offres traitées par run (0 = illimité) | 10 |

## Les deux modes de génération CV + lettre

### Mode `manuel` (défaut, gratuit)

Pour chaque offre, le bot écrit un fichier `PROMPT_pour_Claude.txt` contenant les règles,
votre CV de base et l'offre complète. Vous le collez vous-même dans
[claude.ai](https://claude.ai) et récupérez le CV adapté + la lettre.

### Mode `api` (automatique, payant)

Le bot appelle directement l'API Anthropic et écrit `CV_adapte.md` +
`Lettre_motivation.md` dans chaque dossier. Configurez :

```yaml
generation:
  mode: api
  cle_anthropic: "sk-ant-..."     # clé créée sur https://platform.claude.com
  modele: claude-haiku-4-5-20251001
  max_par_run: 10
```

Si un appel API échoue (clé invalide, réseau, quota…), le bot **retombe automatiquement
en mode manuel** pour l'offre concernée, avec un avertissement.

Dans les deux modes, le prompt impose : ne rien inventer (aucune expérience absente de
`cv_base.md`), reprendre le vocabulaire exact de l'offre (filtres ATS), lettre de
250 mots max, ton direct.

### `cv_base.md`

Votre CV en Markdown, avec en haut une section **« CONTEXTE POUR LA LETTRE »**
(école, rythme d'alternance, disponibilité) qui sert uniquement à rédiger la lettre et
n'est jamais recopiée dans le CV adapté.

## Fichiers produits

```
bot-alternance/
├── candidatures/
│   └── 2026-07-15/
│       ├── RECAP.md                          ← récap du jour + candidatures spontanées
│       └── 01_Entreprise_Titre_du_poste/
│           ├── offre.md                      ← lien pour postuler, description, tél…
│           ├── PROMPT_pour_Claude.txt        ← mode manuel
│           ├── CV_adapte.md                  ← mode api
│           └── Lettre_motivation.md          ← mode api
├── suivi_candidatures.csv                    ← ouvrable dans Excel (délimiteur ;)
└── deja_vues.json                            ← mémoire des offres déjà traitées
```

Le suivi contient : `Date ajout;Entreprise;Poste;Lieu;Contrat;Source;Lien;Dossier;Statut`.
Le statut initial est **« À postuler »** — mettez-le à jour à la main (Envoyée, Relance,
Entretien, Refus…).

## Planification quotidienne

### Windows — Planificateur de tâches

1. Ouvrez le **Planificateur de tâches** → *Créer une tâche de base…*
2. Nom : `Bot alternance data` — Déclencheur : *Tous les jours*, par ex. 9 h 00.
3. Action : *Démarrer un programme* :
   - Programme : `python` (ou le chemin complet, ex. `C:\Python312\python.exe`)
   - Arguments : `bot_alternance.py`
   - **Démarrer dans** : le chemin complet du dossier `bot-alternance`
4. Cochez « Exécuter même si l'utilisateur n'est pas connecté » si besoin.

### Linux / macOS — cron

```cron
0 9 * * * cd /chemin/vers/bot-alternance && /usr/bin/python3 bot_alternance.py >> bot.log 2>&1
```

(`crontab -e` pour éditer ; ici tous les jours à 9 h.)

## Problèmes fréquents

| Symptôme | Cause / solution |
|---|---|
| `Jeton La bonne alternance invalide (HTTP 401/403)` | Jeton absent, mal copié ou expiré → régénérez-le sur votre profil API Apprentissage et recollez-le dans `config.yaml`. |
| `Limite de débit atteinte, pause de Xs` | Normal : l'API accepte 60 appels/minute, le bot attend puis réessaie tout seul. |
| `Délai dépassé` / `Problème réseau` | Coupure internet ou API indisponible → le bot réessaie 3 fois puis passe à la ville suivante. Relancez plus tard. |
| Aucune nouvelle offre | Toutes les offres du jour sont déjà dans `deja_vues.json`. Pour tout retraiter : supprimez ce fichier (attention aux doublons dans le CSV). |
| Le CSV s'affiche mal dans Excel | Ouvrez-le par double-clic (l'encodage `utf-8-sig` + le délimiteur `;` sont prévus pour Excel FR). |
| `Génération API impossible (...)` | Clé Anthropic invalide, quota ou réseau → le bot a écrit un `PROMPT_pour_Claude.txt` à la place, rien n'est perdu. |
| Trop d'offres hors sujet | Passez `filtre: strict`, ajustez `mots_cles`, ou mettez `niveau_diplome: "7"` pour ne garder que le bac+5. |
| Je veux tout tester sans clé | `python bot_alternance.py --demo` (100 % hors-ligne). |

## Rappels importants

- Relisez **toujours** le CV et la lettre avant envoi (l'IA peut mal hiérarchiser).
- Ne partagez jamais `config.yaml` (il contient vos jetons) — il est ignoré par git.
- Les dossiers `candidatures/`, `deja_vues.json` et `suivi_candidatures.csv` sont
  également ignorés par git : ce sont vos données personnelles locales.
