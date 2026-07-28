// Correspondance règle axe-core -> critère(s) RGAA 4.1.
// Une violation axe est une PREUVE de non-conformité sur le(s) critère(s) visé(s).
// L'absence de violation ne suffit pas à conclure « conforme » sur les critères
// qui exigent un jugement de pertinence (gérés par l'IA ou l'humain, cf. meta.js).
//
// Sources : documentation axe-core (rules) + table de correspondance
// axe -> RGAA maintenue par la communauté accessibilité FR. Mapping volontairement
// conservateur : on préfère ne pas rattacher une règle que la rattacher à tort.

export const AXE_TO_RGAA = {
  // --- 1. Images ---
  'image-alt': ['1.1'],
  'input-image-alt': ['1.1'],
  'area-alt': ['1.1'],
  'role-img-alt': ['1.1'],
  'svg-img-alt': ['1.1'],
  'object-alt': ['1.1'],
  'image-redundant-alt': ['1.2'],

  // --- 2. Cadres ---
  'frame-title': ['2.1'],
  'frame-title-unique': ['2.2'],
  'frame-tested': ['2.1'],

  // --- 3. Couleurs ---
  'color-contrast': ['3.2'],
  'color-contrast-enhanced': ['3.2'],
  'link-in-text-block': ['3.1'],

  // --- 4. Multimédia (peu d'automatisable) ---
  'video-caption': ['4.1'],
  'audio-caption': ['4.1'],
  'no-autoplay-audio': ['4.13', '13.9'],

  // --- 5. Tableaux ---
  'td-headers-attr': ['5.7'],
  'th-has-data-cells': ['5.7'],
  'scope-attr-valid': ['5.7'],
  'table-duplicate-name': ['5.6'],
  'table-fake-caption': ['5.4', '5.6'],
  'td-has-header': ['5.7'],
  'empty-table-header': ['5.7'],
  'caption-faked': ['5.4'],

  // --- 6. Liens ---
  'link-name': ['6.1', '6.2'],

  // --- 7. Scripts / WAI-ARIA ---
  'aria-allowed-attr': ['7.1'],
  'aria-allowed-role': ['7.1'],
  'aria-command-name': ['7.1', '11.2'],
  'aria-hidden-body': ['7.1'],
  'aria-hidden-focus': ['7.1', '7.3'],
  'aria-input-field-name': ['7.1', '11.1'],
  'aria-meter-name': ['7.1'],
  'aria-progressbar-name': ['7.1'],
  'aria-required-attr': ['7.1'],
  'aria-required-children': ['7.1'],
  'aria-required-parent': ['7.1'],
  'aria-roles': ['7.1'],
  'aria-toggle-field-name': ['7.1', '11.1'],
  'aria-tooltip-name': ['7.1'],
  'aria-valid-attr': ['7.1'],
  'aria-valid-attr-value': ['7.1'],
  'aria-dialog-name': ['7.1'],
  'aria-text': ['7.1'],
  'aria-treeitem-name': ['7.1'],
  'nested-interactive': ['7.1'],
  'blink': ['13.8'],
  'marquee': ['13.8'],

  // --- 8. Éléments obligatoires ---
  'html-has-lang': ['8.3'],
  'html-lang-valid': ['8.4'],
  'html-xml-lang-mismatch': ['8.4'],
  'valid-lang': ['8.10'],
  'document-title': ['8.5', '8.6'],
  'duplicate-id': ['8.2'],
  'duplicate-id-active': ['8.2'],
  'duplicate-id-aria': ['8.2'],

  // --- 9. Structuration ---
  'heading-order': ['9.1'],
  'empty-heading': ['9.1'],
  'p-as-heading': ['9.1'],
  'list': ['9.3'],
  'listitem': ['9.3'],
  'definition-list': ['9.3'],
  'dlitem': ['9.3'],

  // --- 10. Présentation ---
  'meta-viewport': ['10.11'],
  'meta-viewport-large': ['10.11'],
  'avoid-inline-spacing': ['10.12'],

  // --- 11. Formulaires ---
  'label': ['11.1'],
  'label-title-only': ['11.1'],
  'form-field-multiple-labels': ['11.1'],
  'select-name': ['11.1'],
  'autocomplete-valid': ['11.13'],
  'label-content-name-mismatch': ['11.2'],

  // --- 12. Navigation ---
  'bypass': ['12.7'],
  'skip-link': ['12.7'],
  'landmark-one-main': ['12.6'],
  'landmark-complementary-is-top-level': ['12.6'],
  'landmark-main-is-top-level': ['12.6'],
  'landmark-no-duplicate-banner': ['12.6'],
  'landmark-no-duplicate-contentinfo': ['12.6'],
  'landmark-no-duplicate-main': ['12.6'],
  'landmark-unique': ['12.6'],
  'region': ['12.6'],
  'tabindex': ['12.8'],

  // --- 13. Consultation ---
  'meta-refresh': ['13.1'],
  'meta-refresh-no-exceptions': ['13.1'],
};

/** Retourne la liste des critères RGAA impactés par une règle axe. */
export function criteriaForAxeRule(ruleId) {
  return AXE_TO_RGAA[ruleId] || [];
}

// Index inverse : critère RGAA -> règles axe qui le couvrent.
const RGAA_TO_AXE = {};
for (const [rule, crits] of Object.entries(AXE_TO_RGAA)) {
  for (const c of crits) (RGAA_TO_AXE[c] = RGAA_TO_AXE[c] || []).push(rule);
}

/** Règles axe couvrant un critère RGAA (vide si aucune). */
export function rulesForCriterion(critId) {
  return RGAA_TO_AXE[critId] || [];
}
