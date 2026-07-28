// Classement métier des 106 critères RGAA 4.1.
// Pour CHAQUE critère on déclare comment la machine peut aider et ce qui reste
// à un humain. C'est la « règle d'or » du projet encodée : la machine fait tout
// ce qu'elle peut, puis remet à l'humain une liste de travail claire.
//
// Champs par critère :
//   auto        : un test par code (axe/DOM) contribue au verdict
//   autoConform : si aucun défaut détecté par le code, on peut conclure « conforme »
//                 SANS jugement humain (vrai uniquement pour les critères purement
//                 techniques : présence/format, sans pertinence à apprécier)
//   ai          : nécessite un jugement de pertinence (IA vision + code)
//   human       : nécessite une vérification manuelle
//   pass        : passe humaine du cockpit : 'clavier' | 'lecteur-ecran' | 'zoom'
//                 | 'ia-review' | 'manuel'
//   task        : instruction concrète affichée à l'auditeur humain (cockpit)
//   aiQuestion  : question posée à l'IA vision (jugement de pertinence)
//
// Les libellés officiels des critères viennent de data/rgaa-officiel/criteres.json ;
// ici on ne gère QUE le routage machine/IA/humain.

// Sonde d'applicabilité par thématique : sélecteur CSS ; 0 occurrence => Non Applicable.
export const TOPIC_APPLICABILITY = {
  1: 'img, [role="img"], svg, area, object, input[type="image"], canvas, embed, picture',
  2: 'iframe, frame',
  3: null, // toujours applicable (texte/couleur présents)
  4: 'video, audio, object, embed, bgsound, [role="application"]',
  5: 'table',
  6: 'a[href], [role="link"]',
  7: null, // scripts/interactions quasi toujours présents
  8: null,
  9: null,
  10: null,
  11: 'form, input, select, textarea, button, [role="button"], [role="checkbox"], [role="radio"], [contenteditable="true"]',
  12: null,
  13: null,
};

// Critères de « portée site » : déterminés par le gabarit/thème global plutôt que
// par le contenu d'une page précise. Le cockpit ne génère qu'UNE carte pour eux
// (au lieu d'une par page), et la réponse s'applique à toutes les pages concernées.
export const SITE_LEVEL = new Set([
  '10.1', '12.1', '12.2', '12.3', '12.4', '12.5', '13.3', '13.4',
]);

// Passe humaine par défaut d'une thématique (si un critère « human » ne précise rien).
const DEFAULT_PASS = {
  1: 'ia-review', 2: 'ia-review', 3: 'manuel', 4: 'manuel', 5: 'manuel',
  6: 'ia-review', 7: 'clavier', 8: 'manuel', 9: 'manuel', 10: 'zoom',
  11: 'ia-review', 12: 'clavier', 13: 'manuel',
};

// Overrides explicites, critère par critère. Tout critère absent hérite d'un
// défaut « humain / passe de la thématique » (voir defaultMeta plus bas).
export const CRITERIA_META = {
  // ===== 1. Images =====
  '1.1': { auto: true, ai: true, pass: 'ia-review',
    aiQuestion: "L'alternative textuelle transmet-elle bien l'information portée par l'image ?" },
  '1.2': { auto: true, ai: true, pass: 'ia-review',
    aiQuestion: "Cette image est-elle réellement décorative (aucune information) et donc correctement ignorée par les technologies d'assistance ?" },
  '1.3': { ai: true, pass: 'ia-review',
    aiQuestion: "L'alternative textuelle de cette image porteuse d'information est-elle pertinente (juste, concise, non redondante) ?" },
  '1.4': { auto: true, ai: true, pass: 'ia-review',
    aiQuestion: "Pour cette image utilisée comme CAPTCHA ou image-test, l'alternative indique-t-elle sa nature et l'existence d'une solution d'accès alternative ?" },
  '1.5': { human: true, pass: 'manuel',
    task: "Vérifier qu'une solution alternative au CAPTCHA visuel existe (ex. CAPTCHA audio, autre modalité)." },
  '1.6': { human: true, ai: true, pass: 'ia-review',
    aiQuestion: "Cette image complexe (graphique, schéma) nécessite-t-elle une description détaillée, et si oui en dispose-t-elle ?" },
  '1.7': { ai: true, pass: 'ia-review',
    aiQuestion: "La description détaillée de cette image est-elle pertinente et complète par rapport à ce que montre l'image ?" },
  '1.8': { human: true, pass: 'manuel',
    task: "Vérifier que les images de texte porteuses d'information peuvent être remplacées par du texte stylé (sauf logos / cas particuliers)." },
  '1.9': { auto: true, ai: true, pass: 'ia-review',
    aiQuestion: "La légende de cette image est-elle correctement reliée à l'image (proximité/structure) ?" },

  // ===== 2. Cadres =====
  '2.1': { auto: true, ai: true, pass: 'ia-review',
    aiQuestion: "Le titre du cadre (iframe) décrit-il correctement son contenu ?" },
  '2.2': { auto: true, pass: 'ia-review',
    aiQuestion: "Les titres des cadres sont-ils pertinents et distincts entre eux ?" },

  // ===== 3. Couleurs =====
  '3.1': { human: true, pass: 'manuel',
    task: "Repérer les informations données uniquement par la couleur (ex. « champs en rouge obligatoires », liens distingués par la seule couleur) et vérifier qu'une autre indication existe." },
  '3.2': { auto: true, autoConform: true,
    task: "Contraste du texte vérifié automatiquement (axe-core). Contrôler les faux positifs sur texte sur image." },
  '3.3': { auto: true, human: true, pass: 'manuel',
    task: "Vérifier le contraste des composants d'interface et éléments graphiques porteurs d'information (bordures de champs, icônes, graphiques) — ratio ≥ 3:1." },

  // ===== 4. Multimédia =====
  '4.1': { human: true, pass: 'manuel', task: "Vérifier que chaque média temporel (audio/vidéo) pré-enregistré dispose d'une transcription textuelle et/ou de sous-titres synchronisés (ou est correctement signalé comme décoratif)." },
  '4.2': { human: true, pass: 'manuel', task: "Vérifier la pertinence de la transcription / des sous-titres (fidélité au contenu, dialogues + sons signifiants)." },
  '4.3': { human: true, pass: 'manuel', task: "Vérifier la présence de sous-titres synchronisés pour les médias temporels synchronisés." },
  '4.4': { human: true, pass: 'manuel', task: "Vérifier la pertinence des sous-titres synchronisés." },
  '4.5': { human: true, pass: 'manuel', task: "Vérifier la présence d'une audiodescription (ou d'une alternative) pour les vidéos qui en ont besoin." },
  '4.6': { human: true, pass: 'manuel', task: "Vérifier la pertinence de l'audiodescription." },
  '4.7': { human: true, pass: 'manuel', task: "Vérifier que chaque média temporel est clairement identifiable (titre visible / accessible)." },
  '4.8': { human: true, pass: 'manuel', task: "Vérifier que chaque média non temporel possède une alternative pertinente." },
  '4.9': { human: true, pass: 'manuel', task: "Vérifier la pertinence de l'alternative des médias non temporels." },
  '4.10': { human: true, pass: 'manuel', task: "Vérifier que le son déclenché automatiquement est contrôlable (arrêt/volume)." },
  '4.11': { human: true, pass: 'clavier', task: "Vérifier que les fonctionnalités du lecteur multimédia sont accessibles (clavier + technologies d'assistance)." },
  '4.12': { human: true, pass: 'clavier', task: "Vérifier que les fonctionnalités du lecteur multimédia sont utilisables au clavier." },
  '4.13': { human: true, pass: 'manuel', task: "Vérifier que média et fonctionnalités associées sont compatibles avec les technologies d'assistance." },

  // ===== 5. Tableaux =====
  '5.1': { human: true, pass: 'manuel', task: "Pour chaque tableau de données complexe, vérifier la présence d'un résumé décrivant sa structure." },
  '5.2': { ai: true, pass: 'ia-review', aiQuestion: "Le résumé de ce tableau de données complexe est-il pertinent (décrit-il correctement l'organisation du tableau) ?" },
  '5.3': { human: true, pass: 'manuel', task: "Pour chaque tableau de mise en forme, vérifier que le contenu linéarisé reste compréhensible." },
  '5.4': { auto: true, ai: true, pass: 'ia-review', aiQuestion: "Le titre (caption) de ce tableau de données décrit-il correctement son contenu ?" },
  '5.5': { ai: true, pass: 'ia-review', aiQuestion: "Le titre de ce tableau de données est-il pertinent ?" },
  '5.6': { auto: true, human: true, pass: 'manuel', task: "Vérifier que chaque tableau de données a des en-têtes de colonnes et/ou de lignes correctement déclarés (th)." },
  '5.7': { auto: true, autoConform: true, task: "Association en-têtes/cellules (scope, headers/id) vérifiée automatiquement. Contrôler les cas complexes." },
  '5.8': { auto: true, human: true, pass: 'manuel', task: "Vérifier que les tableaux de mise en forme n'utilisent pas d'éléments propres aux tableaux de données (th, caption, summary…)." },

  // ===== 6. Liens =====
  '6.1': { auto: true, ai: true, pass: 'ia-review', aiQuestion: "L'intitulé de ce lien (contexte inclus) permet-il d'en comprendre la fonction/destination ? (éviter « cliquez ici », « en savoir plus » ambigus)" },
  '6.2': { auto: true, autoConform: true, task: "Présence d'un intitulé de lien vérifiée automatiquement (liens vides détectés par axe-core)." },

  // ===== 7. Scripts =====
  '7.1': { auto: true, human: true, pass: 'lecteur-ecran', task: "Vérifier au lecteur d'écran que les composants riches (menus, onglets, modales, carrousels) exposent bien rôle/nom/état/valeur (WAI-ARIA). Les erreurs ARIA détectées par le code sont un premier filtre." },
  '7.2': { human: true, pass: 'manuel', task: "Vérifier que chaque script porteur d'information/de fonctionnalité a une alternative pertinente." },
  '7.3': { human: true, pass: 'clavier', task: "Vérifier que chaque fonctionnalité pilotée par script est utilisable au clavier ET au pointeur (activation, manipulation)." },
  '7.4': { human: true, pass: 'lecteur-ecran', task: "Vérifier que chaque changement de contexte déclenché par script est signalé ou provient d'une action de l'utilisateur." },
  '7.5': { auto: true, human: true, pass: 'lecteur-ecran', task: "Vérifier que les messages de statut (confirmations, erreurs, chargements) sont restitués par les technologies d'assistance (aria-live / role status/alert)." },

  // ===== 8. Éléments obligatoires =====
  '8.1': { auto: true, autoConform: true, task: "Présence et validité du doctype vérifiées automatiquement." },
  '8.2': { auto: true, autoConform: false, pass: 'manuel', task: "Validité du code source vérifiée automatiquement (html-validate : imbrication des balises, attributs dupliqués, identifiants uniques — les tests officiels du critère). Vérification manuelle uniquement si le résultat est indéterminé." },
  '8.3': { auto: true, autoConform: true, task: "Présence de la langue par défaut (attribut lang) vérifiée automatiquement." },
  '8.4': { auto: true, autoConform: true, task: "Validité du code de langue par défaut vérifiée automatiquement." },
  '8.5': { auto: true, autoConform: true, task: "Présence d'un titre de page vérifiée automatiquement." },
  '8.6': { auto: true, ai: true, pass: 'ia-review', aiQuestion: "Le titre de cette page (<title>) est-il pertinent : décrit-il le sujet/objet de la page ?" },
  '8.7': { auto: true, ai: true, pass: 'ia-review', aiQuestion: "Les changements de langue dans le contenu sont-ils tous signalés là où c'est nécessaire (mots/passages en langue étrangère) ?" },
  '8.8': { auto: true, autoConform: true, task: "Validité des codes de langue des changements de langue vérifiée automatiquement." },
  '8.9': { auto: true, human: true, pass: 'manuel', task: "Vérifier que les balises ne sont pas utilisées uniquement à des fins de présentation (ex. <table> pour la mise en page, titres factices)." },
  '8.10': { auto: true, human: true, pass: 'manuel', task: "Vérifier que les changements du sens de lecture (attribut dir) sont signalés là où nécessaire." },

  // ===== 9. Structuration =====
  '9.1': { auto: true, ai: true, pass: 'ia-review', aiQuestion: "La hiérarchie des titres (h1..h6) reflète-t-elle correctement la structure logique du contenu (pas de saut de niveau injustifié, titres pertinents) ?" },
  '9.2': { auto: true, human: true, pass: 'lecteur-ecran', task: "Vérifier que la structure du document est cohérente (régions/landmarks : header, nav, main, footer) et reflète l'organisation visuelle." },
  '9.3': { auto: true, human: true, pass: 'manuel', task: "Vérifier que les listes visuelles sont bien structurées avec ul/ol/dl (et inversement, pas de fausses listes)." },
  '9.4': { human: true, pass: 'manuel', task: "Vérifier que les citations sont correctement indiquées (blockquote / q)." },

  // ===== 10. Présentation =====
  '10.1': { human: true, pass: 'manuel', task: "Vérifier que les feuilles de style sont utilisées pour la présentation (pas d'attributs/balises de présentation obsolètes)." },
  '10.2': { human: true, pass: 'manuel', task: "Désactiver les CSS et vérifier que le contenu visible porteur d'information reste présent." },
  '10.3': { human: true, pass: 'manuel', task: "Désactiver les CSS et vérifier que l'information reste compréhensible dans l'ordre du DOM." },
  '10.4': { human: true, pass: 'zoom', task: "Agrandir la taille des caractères à 200 % et vérifier qu'aucune information n'est perdue (pas de texte tronqué/superposé)." },
  '10.5': { auto: true, human: true, pass: 'manuel', task: "Vérifier que les déclarations CSS de couleurs de fond et de police sont correctement utilisées (contenu lisible)." },
  '10.6': { ai: true, pass: 'ia-review', aiQuestion: "Chaque lien dont la nature n'est pas évidente est-il visuellement distinguable de son entourage autrement que par la seule couleur ?" },
  '10.7': { human: true, pass: 'clavier', task: "Naviguer au clavier (Tab) et vérifier que la prise de focus est TOUJOURS visible sur chaque élément interactif." },
  '10.8': { human: true, pass: 'lecteur-ecran', task: "Vérifier que les contenus cachés destinés à être ignorés par les technologies d'assistance le sont effectivement (aria-hidden / display none)." },
  '10.9': { human: true, pass: 'manuel', task: "Vérifier qu'aucune information n'est donnée uniquement par la forme, la taille ou la position." },
  '10.10': { human: true, pass: 'manuel', task: "Vérifier (bis) qu'aucune information n'est donnée uniquement par un repère sensoriel (forme/position)." },
  '10.11': { auto: true, human: true, pass: 'zoom', task: "Passer la fenêtre à 320 px de large (zoom 400 % / reflow) et vérifier l'absence de défilement à deux dimensions et de perte de contenu." },
  '10.12': { auto: true, human: true, pass: 'zoom', task: "Appliquer les propriétés d'espacement du texte (interligne 1.5, etc.) et vérifier l'absence de perte de contenu/fonction." },
  '10.13': { human: true, pass: 'clavier', task: "Vérifier que les contenus additionnels au survol/focus (infobulles) sont contrôlables (persistants, masquables, non intrusifs)." },
  '10.14': { human: true, pass: 'clavier', task: "Vérifier que les contenus additionnels rendus visibles via CSS (:hover/:focus) sont aussi atteignables/affichables au clavier." },

  // ===== 11. Formulaires =====
  '11.1': { auto: true, ai: true, pass: 'ia-review', aiQuestion: "Chaque champ de formulaire a-t-il une étiquette, et cette étiquette est-elle correctement associée au champ ?" },
  '11.2': { auto: true, ai: true, pass: 'ia-review', aiQuestion: "L'étiquette de ce champ est-elle pertinente (décrit clairement l'information attendue) ?" },
  '11.3': { human: true, pass: 'manuel', task: "Vérifier que des étiquettes identiques désignent des champs de fonction identique." },
  '11.4': { human: true, pass: 'zoom', task: "Vérifier que chaque étiquette est accolée visuellement à son champ (au zoom / espacement)." },
  '11.5': { human: true, pass: 'manuel', task: "Vérifier que les champs de même nature sont regroupés (fieldset)." },
  '11.6': { auto: true, human: true, pass: 'manuel', task: "Vérifier que chaque regroupement de champs (fieldset) a une légende (legend)." },
  '11.7': { ai: true, pass: 'ia-review', aiQuestion: "La légende (legend) de ce regroupement de champs est-elle pertinente ?" },
  '11.8': { human: true, pass: 'manuel', task: "Vérifier que les items de listes de choix sont regroupés de manière pertinente (optgroup)." },
  '11.9': { auto: true, ai: true, pass: 'ia-review', aiQuestion: "L'intitulé de ce bouton est-il pertinent (décrit l'action réalisée) ?" },
  '11.10': { human: true, pass: 'manuel', task: "Vérifier la pertinence du contrôle de saisie : erreurs signalées, champs obligatoires indiqués, messages d'erreur clairs et reliés aux champs." },
  '11.11': { human: true, pass: 'manuel', task: "Vérifier que des suggestions de correction sont fournies quand une saisie est en erreur (quand c'est pertinent)." },
  '11.12': { human: true, pass: 'manuel', task: "Pour les formulaires à conséquence financière/juridique, vérifier la possibilité de modifier/annuler/confirmer les données." },
  '11.13': { auto: true, autoConform: true, task: "Finalité des champs (attribut autocomplete) vérifiée automatiquement quand présente." },

  // ===== 12. Navigation =====
  '12.1': { human: true, pass: 'manuel', task: "Vérifier que chaque page propose au moins deux systèmes de navigation parmi : menu, plan du site, moteur de recherche." },
  '12.2': { human: true, pass: 'manuel', task: "Vérifier que menu et barres de navigation sont au même endroit d'une page à l'autre (cohérence)." },
  '12.3': { human: true, pass: 'manuel', task: "Vérifier la présence et la pertinence d'un plan du site." },
  '12.4': { human: true, pass: 'manuel', task: "Vérifier que le plan du site est atteignable de manière identique sur toutes les pages." },
  '12.5': { human: true, pass: 'manuel', task: "Vérifier que le moteur de recherche est atteignable de manière identique sur toutes les pages (si présent)." },
  '12.6': { auto: true, human: true, pass: 'lecteur-ecran', task: "Vérifier que les zones de regroupement (landmarks : header/banner, nav, main, footer/contentinfo) sont présentes et correctes." },
  '12.7': { auto: true, human: true, pass: 'clavier', task: "Vérifier la présence et le bon fonctionnement d'un lien d'évitement ou d'accès rapide vers la zone de contenu principal." },
  '12.8': { human: true, pass: 'clavier', task: "Naviguer au clavier et vérifier que l'ordre de tabulation est cohérent avec l'ordre logique de lecture." },
  '12.9': { human: true, pass: 'clavier', task: "Vérifier l'absence de piège au clavier (on peut toujours sortir d'un composant avec Tab / Échap)." },
  '12.10': { human: true, pass: 'clavier', task: "Vérifier que les raccourcis clavier à touche unique sont désactivables/remappables (si présents)." },
  '12.11': { human: true, pass: 'clavier', task: "Vérifier que les contenus additionnels (menus déroulants, sous-menus) sont atteignables au clavier." },

  // ===== 13. Consultation =====
  '13.1': { auto: true, human: true, pass: 'manuel', task: "Vérifier que chaque limite de temps est contrôlable par l'utilisateur (le code détecte les redirections/refresh automatiques)." },
  '13.2': { human: true, pass: 'manuel', task: "Vérifier que l'ouverture d'une nouvelle fenêtre n'est pas déclenchée sans action de l'utilisateur (et est signalée)." },
  '13.3': { human: true, pass: 'manuel', task: "Pour chaque document bureautique en téléchargement (PDF, Word…), vérifier l'existence d'une version accessible (ou du document lui-même accessible)." },
  '13.4': { human: true, pass: 'manuel', task: "Vérifier la pertinence de la version accessible des documents bureautiques." },
  '13.5': { human: true, pass: 'manuel', task: "Vérifier que les contenus cryptiques (ASCII art, émoticônes, etc.) ont une alternative." },
  '13.6': { human: true, pass: 'manuel', task: "Vérifier la pertinence de l'alternative des contenus cryptiques." },
  '13.7': { human: true, pass: 'manuel', task: "Vérifier l'absence d'effets de flash/clignotement rapides (> 3/s) susceptibles de provoquer des crises." },
  '13.8': { auto: true, human: true, pass: 'manuel', task: "Vérifier que tout contenu en mouvement ou clignotant déclenché automatiquement est contrôlable (pause/stop/masquer)." },
  '13.9': { human: true, pass: 'zoom', task: "Vérifier que le contenu est consultable en orientation portrait ET paysage (pas de blocage d'orientation)." },
  '13.10': { human: true, pass: 'manuel', task: "Vérifier que les fonctionnalités utilisables via un geste complexe le sont aussi via un geste simple." },
  '13.11': { human: true, pass: 'manuel', task: "Vérifier que les actions déclenchées au pointeur sur un seul point d'écran sont annulables." },
  '13.12': { human: true, pass: 'manuel', task: "Vérifier que les fonctionnalités reposant sur un mouvement de l'appareil sont aussi accessibles via des composants d'interface." },
};

/** Métadonnées effectives d'un critère (override ou défaut de thématique). */
export function metaFor(critId) {
  const topic = parseInt(critId.split('.')[0], 10);
  const override = CRITERIA_META[critId];
  if (override) {
    return {
      auto: !!override.auto,
      autoConform: !!override.autoConform,
      ai: !!override.ai,
      human: !!override.human,
      pass: override.pass || DEFAULT_PASS[topic] || 'manuel',
      task: override.task || null,
      aiQuestion: override.aiQuestion || null,
      scope: SITE_LEVEL.has(critId) ? 'site' : 'page',
    };
  }
  // Défaut prudent : vérification humaine dans la passe de la thématique.
  return {
    auto: false, autoConform: false, ai: false, human: true,
    pass: DEFAULT_PASS[topic] || 'manuel', task: null, aiQuestion: null,
    scope: SITE_LEVEL.has(critId) ? 'site' : 'page',
  };
}
