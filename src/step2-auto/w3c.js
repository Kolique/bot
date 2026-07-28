// Validation du code source pour le critère RGAA 8.2.
// Les tests officiels du 8.2 portent sur : balises correctement ouvertes/fermées
// et imbriquées, attributs non dupliqués, identifiants uniques. On les vérifie
// localement avec html-validate (pas d'appel au validateur W3C distant).
import { HtmlValidate } from 'html-validate';

const validator = new HtmlValidate({
  root: true,
  extends: [],
  rules: {
    // Les 3 familles de défauts visées par les tests du critère 8.2
    'close-order': 'error', // balises mal fermées / mal imbriquées
    'no-dup-attr': 'error', // attributs dupliqués sur un même élément
    'no-dup-id': 'error', // identifiants dupliqués
    'element-permitted-content': 'error', // imbrications interdites (ex. <p><div>)
  },
});

/**
 * Valide le HTML d'une page. Retourne { errors: [{message, line, ruleId, selector}] }.
 * Une liste vide = les tests automatisables du 8.2 passent.
 */
export async function validateHtml(html) {
  try {
    const report = await validator.validateString(html);
    const errors = [];
    for (const result of report.results || []) {
      for (const m of result.messages || []) {
        errors.push({
          message: m.message,
          line: m.line,
          column: m.column,
          ruleId: m.ruleId,
          selector: m.selector || null,
        });
        if (errors.length >= 50) return { errors }; // borne de sécurité
      }
    }
    return { errors };
  } catch (e) {
    // Le validateur ne doit jamais faire échouer le scan : en cas de pépin,
    // on renvoie « indéterminé » (null) et le critère restera à vérifier.
    return { errors: null, failure: e.message };
  }
}
