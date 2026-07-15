#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Bot alternance data — interroge l'API La bonne alternance, filtre les offres
data, et prépare un dossier de candidature par offre (offre.md + CV/lettre
adaptés ou prompt à coller dans claude.ai).

IMPORTANT : ce bot ne postule JAMAIS automatiquement. C'est vous qui envoyez
chaque candidature via le lien indiqué dans offre.md.

Usage :
    python bot_alternance.py            # vrai run (nécessite un jeton LBA)
    python bot_alternance.py --demo     # test 100 % hors-ligne, 2 fausses offres
"""

import argparse
import csv
import json
import re
import shutil
import sys
import time
import unicodedata
from datetime import date, datetime
from pathlib import Path

try:
    import requests
    import yaml
except ImportError as exc:
    print(f"[ERREUR] Dépendance manquante : {exc.name}.")
    print("Installez les dépendances avec : pip install requests pyyaml")
    sys.exit(1)

RACINE = Path(__file__).resolve().parent
FICHIER_CONFIG = RACINE / "config.yaml"
FICHIER_CONFIG_EXEMPLE = RACINE / "config.exemple.yaml"
FICHIER_DEJA_VUES = RACINE / "deja_vues.json"
FICHIER_CV_BASE = RACINE / "cv_base.md"
FICHIER_SUIVI = RACINE / "suivi_candidatures.csv"
DOSSIER_CANDIDATURES = RACINE / "candidatures"

LBA_URL = "https://api.apprentissage.beta.gouv.fr/api/job/v1/search"
ANTHROPIC_URL = "https://api.anthropic.com/v1/messages"

COLONNES_SUIVI = [
    "Date ajout", "Entreprise", "Poste", "Lieu", "Contrat",
    "Source", "Lien", "Dossier", "Statut",
]

STATUT_INITIAL = "À postuler"


# ---------------------------------------------------------------------------
# Utilitaires
# ---------------------------------------------------------------------------

def slugifier(texte, longueur_max=40):
    """Transforme un texte en nom de dossier sûr (sans accents ni caractères spéciaux)."""
    if not texte:
        return "inconnu"
    texte = unicodedata.normalize("NFKD", str(texte))
    texte = texte.encode("ascii", "ignore").decode("ascii")
    texte = re.sub(r"[^A-Za-z0-9]+", "_", texte).strip("_")
    texte = re.sub(r"_+", "_", texte)
    return (texte[:longueur_max].strip("_")) or "inconnu"


def extraire(dico, chemin, defaut=None):
    """Accès défensif à un champ imbriqué : extraire(offre, 'workplace.location.address')."""
    courant = dico
    for cle in chemin.split("."):
        if not isinstance(courant, dict):
            return defaut
        courant = courant.get(cle)
        if courant is None:
            return defaut
    return courant


def charger_config():
    if not FICHIER_CONFIG.exists():
        if FICHIER_CONFIG_EXEMPLE.exists():
            shutil.copy(FICHIER_CONFIG_EXEMPLE, FICHIER_CONFIG)
            print(f"[INFO] config.yaml créé à partir de {FICHIER_CONFIG_EXEMPLE.name}.")
            print("       Pensez à y renseigner votre jeton La bonne alternance (lba_jeton).")
        else:
            print("[ERREUR] Aucun fichier config.yaml ni config.exemple.yaml trouvé.")
            sys.exit(1)
    with open(FICHIER_CONFIG, encoding="utf-8") as f:
        config = yaml.safe_load(f) or {}
    return config


def charger_deja_vues():
    if FICHIER_DEJA_VUES.exists():
        try:
            with open(FICHIER_DEJA_VUES, encoding="utf-8") as f:
                return set(json.load(f))
        except (json.JSONDecodeError, TypeError):
            print("[AVERTISSEMENT] deja_vues.json illisible, il sera réinitialisé.")
    return set()


def sauver_deja_vues(ids):
    with open(FICHIER_DEJA_VUES, "w", encoding="utf-8") as f:
        json.dump(sorted(ids), f, ensure_ascii=False, indent=1)


# ---------------------------------------------------------------------------
# API La bonne alternance
# ---------------------------------------------------------------------------

def appeler_lba(ville, config):
    """Interroge l'API LBA pour une ville. Retourne (jobs, recruiters)."""
    jeton = config.get("lba_jeton") or ""
    params = {
        "latitude": ville["latitude"],
        "longitude": ville["longitude"],
        "radius": ville.get("rayon_km", 30),
        "romes": ",".join(config.get("codes_rome", [])),
    }
    niveau = config.get("niveau_diplome")
    if niveau:
        params["target_diploma_level"] = str(niveau)

    entetes = {"Authorization": f"Bearer {jeton}"}

    for tentative in range(1, 4):
        try:
            reponse = requests.get(LBA_URL, params=params, headers=entetes, timeout=30)
        except requests.exceptions.Timeout:
            print(f"  [AVERTISSEMENT] Délai dépassé pour {ville['nom']} (tentative {tentative}/3).")
            time.sleep(5)
            continue
        except requests.exceptions.ProxyError:
            print(f"  [AVERTISSEMENT] Accès refusé par le proxy réseau pour {ville['nom']}.")
            print("     Si vous êtes derrière un proxy/pare-feu d'entreprise ou un environnement")
            print("     restreint, autorisez le domaine api.apprentissage.beta.gouv.fr.")
            return [], []
        except requests.exceptions.ConnectionError:
            print(f"  [AVERTISSEMENT] Problème réseau pour {ville['nom']} (tentative {tentative}/3).")
            time.sleep(5)
            continue

        if reponse.status_code in (401, 403):
            print("\n[ERREUR] Jeton La bonne alternance invalide ou manquant (HTTP "
                  f"{reponse.status_code}).")
            print("  1. Créez un compte sur https://api.apprentissage.beta.gouv.fr/fr/compte/profil")
            print("  2. Générez un jeton (gratuit) et copiez-le dans config.yaml → lba_jeton")
            sys.exit(1)

        if reponse.status_code == 429:
            attente = int(reponse.headers.get("Retry-After", "15") or 15)
            print(f"  [INFO] Limite de débit atteinte, pause de {attente}s...")
            time.sleep(attente)
            continue

        if reponse.status_code != 200:
            print(f"  [AVERTISSEMENT] Réponse inattendue HTTP {reponse.status_code} "
                  f"pour {ville['nom']} : {reponse.text[:200]}")
            return [], []

        donnees = reponse.json()
        for avertissement in donnees.get("warnings", []) or []:
            print(f"  [API] Avertissement : {avertissement}")
        return donnees.get("jobs", []) or [], donnees.get("recruiters", []) or []

    print(f"  [AVERTISSEMENT] Abandon pour {ville['nom']} après 3 tentatives.")
    return [], []


# ---------------------------------------------------------------------------
# Normalisation et filtrage des offres
# ---------------------------------------------------------------------------

def normaliser_offre(brute, ville_nom):
    """Extrait les champs utiles d'une offre, en codant défensivement."""
    contrat = extraire(brute, "contract.type")
    if isinstance(contrat, list):
        contrat = ", ".join(str(c) for c in contrat)
    competences = extraire(brute, "offer.desired_skills") or []
    if isinstance(competences, str):
        competences = [competences]
    return {
        "id": extraire(brute, "identifier.id") or "",
        "source": extraire(brute, "identifier.partner_label") or "La bonne alternance",
        "titre": extraire(brute, "offer.title") or "Sans titre",
        "description": extraire(brute, "offer.description") or "",
        "competences": [str(c) for c in competences],
        "diplome_vise": extraire(brute, "offer.target_diploma.label") or "",
        "contrat": contrat or "Alternance",
        "contrat_debut": extraire(brute, "contract.start") or "",
        "contrat_duree": extraire(brute, "contract.duration") or "",
        "teletravail": extraire(brute, "contract.remote") or "",
        "entreprise": (extraire(brute, "workplace.brand")
                       or extraire(brute, "workplace.name")
                       or extraire(brute, "workplace.legal_name")
                       or "Entreprise inconnue"),
        "siret": extraire(brute, "workplace.siret") or "",
        "site_web": extraire(brute, "workplace.website") or "",
        "taille": extraire(brute, "workplace.size") or "",
        "adresse": extraire(brute, "workplace.location.address") or "",
        "lien": extraire(brute, "apply.url") or "",
        "telephone": extraire(brute, "apply.phone") or "",
        "publication": extraire(brute, "publication.creation") or "",
        "ville_recherche": ville_nom,
    }


def correspond_filtre(offre, config):
    """Mode 'strict' : le titre ou la description doit contenir un mot-clé."""
    filtre = config.get("filtre", "strict")
    if filtre != "strict":
        return True
    mots = [m.lower() for m in config.get("mots_cles", []) if m]
    if not mots:
        return True
    texte = f"{offre['titre']} {offre['description']}".lower()
    return any(m in texte for m in mots)


def normaliser_recruteur(brut):
    return {
        "nom": (extraire(brut, "workplace.brand")
                or extraire(brut, "workplace.name")
                or extraire(brut, "workplace.legal_name")
                or "Entreprise inconnue"),
        "siret": extraire(brut, "workplace.siret") or "",
        "adresse": extraire(brut, "workplace.location.address") or "",
        "site_web": extraire(brut, "workplace.website") or "",
        "taille": extraire(brut, "workplace.size") or "",
        "lien": extraire(brut, "apply.url") or "",
        "telephone": extraire(brut, "apply.phone") or "",
    }


# ---------------------------------------------------------------------------
# Génération CV + lettre
# ---------------------------------------------------------------------------

def charger_cv_base():
    if not FICHIER_CV_BASE.exists():
        print("[AVERTISSEMENT] cv_base.md introuvable — les prompts seront générés sans CV.")
        return "(cv_base.md manquant : remplissez-le avec votre CV en Markdown)"
    return FICHIER_CV_BASE.read_text(encoding="utf-8")


def construire_prompt(offre, cv_base):
    """Prompt identique en mode manuel et en mode api."""
    competences = "\n".join(f"- {c}" for c in offre["competences"]) or "(non précisées)"
    description = offre["description"][:6000]
    return f"""Tu es un expert en recrutement et en candidatures d'alternance dans la data.

À partir du CV DE BASE et de l'OFFRE ci-dessous, produis :
1. un CV adapté à l'offre, en Markdown ;
2. une lettre de motivation, en Markdown.

RÈGLES STRICTES :
- N'INVENTE RIEN : aucune expérience, compétence, formation ou chiffre absent du CV de base.
- Tu peux réorganiser, reformuler et hiérarchiser le contenu pour coller à l'offre
  (mettre en avant les expériences et compétences les plus pertinentes).
- Reprends le vocabulaire EXACT de l'offre quand le CV de base contient la compétence
  correspondante (important pour les filtres ATS).
- La section « CONTEXTE POUR LA LETTRE » du CV de base sert UNIQUEMENT à rédiger la
  lettre : ne la recopie jamais dans le CV adapté.
- Lettre : 250 mots MAXIMUM, ton direct et concret, sans flatterie creuse ni formules
  pompeuses. Mentionner l'école, le rythme d'alternance et la disponibilité.
- FORMAT DE SORTIE STRICT, sans aucun texte avant, entre ou après :

===CV===
(le CV adapté en Markdown)
===LETTRE===
(la lettre en Markdown)

=== CV DE BASE ===
{cv_base}

=== OFFRE ===
Titre : {offre['titre']}
Entreprise : {offre['entreprise']}
Lieu : {offre['adresse'] or offre['ville_recherche']}
Contrat : {offre['contrat']}
Diplôme visé : {offre['diplome_vise'] or '(non précisé)'}
Compétences demandées :
{competences}

Description :
{description}
"""


def generer_via_api(prompt, config):
    """Appelle l'API Anthropic. Retourne (cv, lettre) ou lève une exception."""
    gen = config.get("generation") or {}
    cle = gen.get("cle_anthropic") or ""
    if not cle:
        raise RuntimeError("cle_anthropic non renseignée dans config.yaml (generation.cle_anthropic)")
    modele = gen.get("modele") or "claude-haiku-4-5-20251001"

    entetes = {
        "x-api-key": cle,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
    }
    corps = {
        "model": modele,
        "max_tokens": 3500,
        "messages": [{"role": "user", "content": prompt}],
    }

    for tentative in range(1, 3):
        reponse = requests.post(ANTHROPIC_URL, headers=entetes, json=corps, timeout=180)
        if reponse.status_code == 429 and tentative < 2:
            attente = int(reponse.headers.get("retry-after", "20") or 20)
            print(f"    [INFO] API Anthropic : limite de débit, pause de {attente}s...")
            time.sleep(attente)
            continue
        break

    if reponse.status_code == 401:
        raise RuntimeError("clé API Anthropic invalide (HTTP 401)")
    if reponse.status_code != 200:
        raise RuntimeError(f"API Anthropic HTTP {reponse.status_code} : {reponse.text[:200]}")

    blocs = reponse.json().get("content", [])
    texte = "".join(b.get("text", "") for b in blocs if b.get("type") == "text")
    if "===LETTRE===" not in texte:
        raise RuntimeError("réponse sans séparateur ===LETTRE=== (format inattendu)")
    partie_cv, partie_lettre = texte.split("===LETTRE===", 1)
    partie_cv = partie_cv.split("===CV===", 1)[-1].strip()
    return partie_cv, partie_lettre.strip()


# ---------------------------------------------------------------------------
# Écriture des fichiers de candidature
# ---------------------------------------------------------------------------

def ecrire_offre_md(dossier, offre):
    lignes = [f"# {offre['titre']} — {offre['entreprise']}", ""]
    if offre["lien"]:
        lignes += ["## 👉 POSTULER ICI", "", f"**{offre['lien']}**", ""]
    else:
        lignes += ["## 👉 POSTULER", "",
                   "*(pas de lien direct fourni — candidature via le site de l'entreprise "
                   "ou La bonne alternance)*", ""]
    if offre["telephone"]:
        lignes += [f"📞 **Téléphone recruteur : {offre['telephone']}**", ""]

    lignes += ["## Informations", ""]
    infos = [
        ("Entreprise", offre["entreprise"]),
        ("Lieu", offre["adresse"] or offre["ville_recherche"]),
        ("Contrat", offre["contrat"]),
        ("Début", offre["contrat_debut"]),
        ("Durée", offre["contrat_duree"]),
        ("Télétravail", offre["teletravail"]),
        ("Diplôme visé", offre["diplome_vise"]),
        ("Source", offre["source"]),
        ("Publiée le", str(offre["publication"])[:10]),
        ("Site web", offre["site_web"]),
        ("Taille", offre["taille"]),
        ("SIRET", offre["siret"]),
    ]
    for cle, valeur in infos:
        if valeur:
            lignes.append(f"- **{cle}** : {valeur}")
    lignes.append("")

    if offre["competences"]:
        lignes += ["## Compétences demandées", ""]
        lignes += [f"- {c}" for c in offre["competences"]]
        lignes.append("")

    lignes += ["## Description complète", "", offre["description"] or "(aucune description)", ""]
    (dossier / "offre.md").write_text("\n".join(lignes), encoding="utf-8")


def traiter_generation(dossier, offre, cv_base, config):
    """Écrit CV_adapte.md + Lettre_motivation.md (mode api) ou PROMPT_pour_Claude.txt (mode manuel)."""
    prompt = construire_prompt(offre, cv_base)
    gen = config.get("generation") or {}
    mode = (gen.get("mode") or "manuel").lower()

    if mode == "api":
        try:
            cv_adapte, lettre = generer_via_api(prompt, config)
            (dossier / "CV_adapte.md").write_text(cv_adapte + "\n", encoding="utf-8")
            (dossier / "Lettre_motivation.md").write_text(lettre + "\n", encoding="utf-8")
            return "api"
        except (RuntimeError, requests.exceptions.RequestException, ValueError) as exc:
            print(f"    [AVERTISSEMENT] Génération API impossible ({exc}) — "
                  "bascule en mode manuel pour cette offre.")

    (dossier / "PROMPT_pour_Claude.txt").write_text(prompt, encoding="utf-8")
    return "manuel"


def ajouter_au_suivi(lignes):
    """Ajoute des lignes au CSV de suivi (délimiteur ; encodage utf-8-sig pour Excel)."""
    nouveau = not FICHIER_SUIVI.exists()
    # BOM uniquement à la création du fichier (utf-8-sig en écriture, utf-8 en ajout).
    encodage = "utf-8-sig" if nouveau else "utf-8"
    mode = "w" if nouveau else "a"
    with open(FICHIER_SUIVI, mode, encoding=encodage, newline="") as f:
        ecrivain = csv.writer(f, delimiter=";")
        if nouveau:
            ecrivain.writerow(COLONNES_SUIVI)
        ecrivain.writerows(lignes)


def ecrire_recap(dossier_jour, offres_traitees, recruteurs, reportees, config, mode_demo):
    aujourd_hui = date.today().isoformat()
    lignes = [f"# Récap du {aujourd_hui}" + (" (DÉMO)" if mode_demo else ""), ""]
    lignes.append(f"**{len(offres_traitees)} nouvelle(s) offre(s)** préparée(s) dans "
                  f"`candidatures/{dossier_jour.name}/`.")
    if reportees:
        lignes.append(f"\n⏭️ {reportees} offre(s) non traitée(s) ce run (limite "
                      "`generation.max_par_run`) : elles reviendront au prochain run.")
    lignes.append("")

    if offres_traitees:
        lignes += ["## Offres du jour", ""]
        for numero, (offre, dossier, mode_gen) in enumerate(offres_traitees, 1):
            lignes.append(f"### {numero}. {offre['titre']} — {offre['entreprise']}")
            lignes.append(f"- 📍 {offre['adresse'] or offre['ville_recherche']}")
            if offre["lien"]:
                lignes.append(f"- 👉 Postuler : {offre['lien']}")
            if offre["telephone"]:
                lignes.append(f"- 📞 {offre['telephone']}")
            lignes.append(f"- 📁 Dossier : `{dossier.relative_to(RACINE)}`")
            lignes.append(f"- ✍️ Génération : {'CV + lettre générés (API)' if mode_gen == 'api' else 'prompt à coller dans claude.ai'}")
            lignes.append("")

    limite = int(config.get("candidatures_spontanees", 10) or 0)
    if recruteurs and limite > 0:
        lignes += ["## Candidatures spontanées",
                   "",
                   "Entreprises qui recrutent des alternants dans la data près de chez vous "
                   "(retournées par l'API, sans offre publiée) — à contacter en direct :",
                   ""]
        for recruteur in recruteurs[:limite]:
            details = [recruteur["adresse"] or None,
                       f"tél. {recruteur['telephone']}" if recruteur["telephone"] else None,
                       recruteur["site_web"] or None,
                       recruteur["lien"] or None]
            details = " — ".join(d for d in details if d)
            lignes.append(f"- **{recruteur['nom']}**" + (f" — {details}" if details else ""))
        lignes.append("")

    lignes += ["---",
               "",
               "Rappel : le bot ne postule jamais à votre place. Relisez toujours le CV et la "
               "lettre avant envoi, puis mettez à jour le statut dans `suivi_candidatures.csv`.",
               ""]
    (dossier_jour / "RECAP.md").write_text("\n".join(lignes), encoding="utf-8")


# ---------------------------------------------------------------------------
# Données de démonstration (mode --demo, 100 % hors-ligne)
# ---------------------------------------------------------------------------

def donnees_demo():
    jobs = [
        {
            "identifier": {"id": "demo-001", "partner_label": "France Travail"},
            "offer": {
                "title": "Alternant Data Analyst H/F",
                "description": ("Au sein de l'équipe BI, vous participerez à la création de "
                                "tableaux de bord Power BI, à l'automatisation de rapports en "
                                "Python et à l'analyse des données commerciales (SQL). Vous "
                                "contribuerez aussi au nettoyage des données et à la mise en "
                                "place d'indicateurs de performance."),
                "desired_skills": ["Power BI", "SQL", "Python", "Esprit d'analyse"],
                "target_diploma": {"label": "Bac+5 (Master, ingénieur...)"},
            },
            "contract": {"type": ["Apprentissage"], "start": "2026-09-01",
                         "duration": 24, "remote": "hybrid"},
            "workplace": {
                "brand": "DemoRetail",
                "legal_name": "DEMO RETAIL SAS",
                "siret": "12345678900011",
                "website": "https://exemple.fr",
                "size": "250-499",
                "location": {"address": "12 rue de la République, 69002 Lyon"},
            },
            "apply": {"url": "https://exemple.fr/offres/data-analyst-alternance",
                      "phone": "0400000000"},
            "publication": {"creation": "2026-07-10T08:00:00.000Z"},
        },
        {
            "identifier": {"id": "demo-002", "partner_label": "Hellowork"},
            "offer": {
                "title": "Alternance Data Engineer — Master",
                "description": ("Vous rejoindrez la squad Data Platform : développement de "
                                "pipelines de données (Python, SQL), industrialisation de "
                                "flux, qualité de données et documentation. Environnement "
                                "PostgreSQL, Git, CI/CD. Machine learning en second temps."),
                "desired_skills": ["Python", "SQL", "Git"],
                "target_diploma": {"label": "Bac+5 (Master, ingénieur...)"},
            },
            "contract": {"type": "Professionnalisation", "start": "2026-09-15",
                         "duration": 24},
            "workplace": {
                "name": "DataForge",
                "siret": "98765432100022",
                "location": {"address": "5 avenue de la Toison d'Or, 21000 Dijon"},
            },
            "apply": {"url": "https://exemple.fr/offres/data-engineer-alternance"},
            "publication": {"creation": "2026-07-12T09:30:00.000Z"},
        },
    ]
    recruiters = [
        {
            "workplace": {"brand": "AquaData Services", "siret": "11122233300044",
                          "size": "50-99",
                          "location": {"address": "8 quai Saint-Antoine, 69002 Lyon"},
                          "website": "https://exemple.fr/aquadata"},
            "apply": {"url": "https://labonnealternance.apprentissage.beta.gouv.fr/exemple",
                      "phone": "0400000001"},
        },
        {
            "workplace": {"legal_name": "BOURGOGNE ANALYTICS",
                          "location": {"address": "3 rue des Godrans, 21000 Dijon"}},
            "apply": {},
        },
    ]
    return jobs, recruiters


# ---------------------------------------------------------------------------
# Programme principal
# ---------------------------------------------------------------------------

def collecter_offres(config, mode_demo):
    """Retourne (offres normalisées, recruteurs normalisés)."""
    offres, recruteurs = [], []
    if mode_demo:
        print("[DÉMO] Mode hors-ligne : utilisation de 2 fausses offres.")
        jobs, recs = donnees_demo()
        offres += [normaliser_offre(j, "Démo") for j in jobs]
        recruteurs += [normaliser_recruteur(r) for r in recs]
        return offres, recruteurs

    if not (config.get("lba_jeton") or "").strip():
        print("[ERREUR] Aucun jeton La bonne alternance dans config.yaml (lba_jeton).")
        print("  Créez un compte sur https://api.apprentissage.beta.gouv.fr/fr/compte/profil")
        print("  puis copiez le jeton dans config.yaml. Pour tester sans jeton : --demo")
        sys.exit(1)

    villes = config.get("villes") or []
    for indice, ville in enumerate(villes):
        print(f"[RECHERCHE] {ville['nom']} (rayon {ville.get('rayon_km', 30)} km)...")
        jobs, recs = appeler_lba(ville, config)
        print(f"  → {len(jobs)} offre(s), {len(recs)} entreprise(s) pour candidature spontanée.")
        offres += [normaliser_offre(j, ville["nom"]) for j in jobs]
        recruteurs += [normaliser_recruteur(r) for r in recs]
        if indice < len(villes) - 1:
            time.sleep(1.5)  # limite API : 60 appels/minute
    return offres, recruteurs


def main():
    analyseur = argparse.ArgumentParser(description="Bot alternance data (La bonne alternance)")
    analyseur.add_argument("--demo", action="store_true",
                           help="mode démonstration 100 %% hors-ligne (2 fausses offres)")
    args = analyseur.parse_args()

    print("=" * 60)
    print(f"Bot alternance data — {datetime.now().strftime('%d/%m/%Y %H:%M')}")
    print("=" * 60)

    config = charger_config()
    deja_vues = charger_deja_vues()
    cv_base = charger_cv_base()

    offres, recruteurs = collecter_offres(config, args.demo)

    # Dédoublonnage par identifiant, puis par (entreprise, titre)
    uniques, cles_vues = [], set()
    for offre in offres:
        cle = offre["id"] or f"{offre['entreprise']}|{offre['titre']}|{offre['adresse']}"
        cle_secondaire = f"{offre['entreprise']}|{offre['titre']}".lower()
        if cle in cles_vues or cle_secondaire in cles_vues:
            continue
        cles_vues.add(cle)
        cles_vues.add(cle_secondaire)
        uniques.append(offre)

    # Dédoublonnage des recruteurs
    recruteurs_uniques, sirets = [], set()
    for recruteur in recruteurs:
        cle = recruteur["siret"] or recruteur["nom"].lower()
        if cle in sirets:
            continue
        sirets.add(cle)
        recruteurs_uniques.append(recruteur)

    # Filtre mots-clés + offres déjà vues
    filtrees = [o for o in uniques if correspond_filtre(o, config)]
    nouvelles = [o for o in filtrees
                 if (o["id"] or f"{o['entreprise']}|{o['titre']}") not in deja_vues]

    print(f"\n[BILAN] {len(offres)} offre(s) reçue(s), {len(uniques)} unique(s), "
          f"{len(filtrees)} après filtre data, {len(nouvelles)} nouvelle(s).")

    if not nouvelles:
        print("[FIN] Rien de nouveau aujourd'hui. À demain !")
        return

    # Tri : plus récentes d'abord
    nouvelles.sort(key=lambda o: str(o["publication"]), reverse=True)

    # Limite par run (les offres reportées ne sont PAS marquées comme vues)
    gen = config.get("generation") or {}
    max_par_run = int(gen.get("max_par_run", 10) or 0)
    if max_par_run > 0 and len(nouvelles) > max_par_run:
        a_traiter, reportees = nouvelles[:max_par_run], len(nouvelles) - max_par_run
        print(f"[INFO] Limite de {max_par_run} offre(s) par run : "
              f"{reportees} offre(s) reviendront au prochain run.")
    else:
        a_traiter, reportees = nouvelles, 0

    # Dossier du jour
    dossier_jour = DOSSIER_CANDIDATURES / date.today().isoformat()
    dossier_jour.mkdir(parents=True, exist_ok=True)
    existants = [d for d in dossier_jour.iterdir() if d.is_dir() and re.match(r"^\d+_", d.name)]
    numero = len(existants)

    offres_traitees, lignes_csv = [], []
    for offre in a_traiter:
        numero += 1
        nom_dossier = f"{numero:02d}_{slugifier(offre['entreprise'], 30)}_{slugifier(offre['titre'], 40)}"
        dossier = dossier_jour / nom_dossier
        dossier.mkdir(exist_ok=True)

        print(f"\n[OFFRE {numero:02d}] {offre['titre']} — {offre['entreprise']} "
              f"({offre['adresse'] or offre['ville_recherche']})")
        ecrire_offre_md(dossier, offre)
        mode_gen = traiter_generation(dossier, offre, cv_base, config)
        print(f"    → dossier : {dossier.relative_to(RACINE)} "
              f"({'CV + lettre générés' if mode_gen == 'api' else 'prompt prêt pour claude.ai'})")

        lignes_csv.append([
            date.today().isoformat(),
            offre["entreprise"],
            offre["titre"],
            offre["adresse"] or offre["ville_recherche"],
            offre["contrat"],
            offre["source"],
            offre["lien"],
            str(dossier.relative_to(RACINE)),
            STATUT_INITIAL,
        ])
        deja_vues.add(offre["id"] or f"{offre['entreprise']}|{offre['titre']}")
        offres_traitees.append((offre, dossier, mode_gen))

    ajouter_au_suivi(lignes_csv)
    ecrire_recap(dossier_jour, offres_traitees, recruteurs_uniques, reportees, config, args.demo)
    sauver_deja_vues(deja_vues)

    print("\n" + "=" * 60)
    print(f"[TERMINÉ] {len(offres_traitees)} candidature(s) préparée(s) dans "
          f"{dossier_jour.relative_to(RACINE)}/")
    print(f"  • Récap du jour : {dossier_jour.relative_to(RACINE)}/RECAP.md")
    print(f"  • Suivi        : {FICHIER_SUIVI.name}")
    print("  • Rappel : c'est VOUS qui envoyez les candidatures (jamais le bot).")
    print("=" * 60)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\n[ARRÊT] Interrompu par l'utilisateur.")
        sys.exit(130)
