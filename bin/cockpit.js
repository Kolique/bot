#!/usr/bin/env node
// Cockpit RGAA — CLI orchestrateur de l'usine d'audit d'accessibilité.
import { Command } from 'commander';
import path from 'node:path';
import { AuditProject } from '../src/audit/project.js';
import { log, AUDITS_DIR, exists } from '../src/utils/io.js';
import { crawlSite } from '../src/step1-cartographie/crawler.js';
import { proposeEchantillon } from '../src/step1-cartographie/echantillon.js';
import { runAutomatedTests } from '../src/step2-auto/index.js';
import { runAiJudgments } from '../src/step3-ia/index.js';
import { generateCockpit } from '../src/step4-cockpit/index.js';
import { consolidate } from '../src/step5-consolidation/index.js';
import { generateDeliverables } from '../src/step6-livrables/index.js';
import { exportPdf } from '../src/step6-livrables/pdf.js';
import { generateCorrectifs } from '../src/step7-correctifs/index.js';
import { compareAudits, comparableAudits } from '../src/compare/index.js';
import { readJSON } from '../src/utils/io.js';
import { exportGrille } from '../src/step5-consolidation/grille.js';

const program = new Command();
program.name('cockpit').description('Cockpit RGAA — audit d\'accessibilité assisté par IA (v1 locale)').version('0.1.0');

function openProject(opts) {
  const p = AuditProject.open(opts.audit);
  if (!p) {
    log.err('Aucun projet d\'audit trouvé. Lancez d\'abord : cockpit init <url>');
    process.exit(1);
  }
  return p;
}

// ---------- Étape 1 : cartographie & échantillon ----------
program
  .command('init <url>')
  .description('Crée un audit, explore le site et propose un échantillon (étape 1)')
  .option('--max <n>', 'nombre maximum de pages explorées', '40')
  .action(async (url, opts) => {
    const nowISO = new Date().toISOString();
    log.step(1, 'Cartographie & échantillon');
    const project = AuditProject.create(url, { nowISO });
    log.info(`Projet : ${path.relative(process.cwd(), project.dir)}`);
    log.info(`Exploration de ${url} (max ${opts.max} pages)…`);
    const sitemap = await crawlSite(url, { maxPages: parseInt(opts.max, 10), nowISO });
    project.saveSitemap(sitemap);
    log.ok(`${sitemap.pages.length} page(s) explorée(s), ${sitemap.discovered} URL(s) découvertes.`);

    const ech = proposeEchantillon(sitemap);
    project.saveEchantillon(ech);
    project.markStep('1-cartographie', { pages: sitemap.pages.length, echantillon: ech.sample.length, at: nowISO });
    log.title('Échantillon proposé (méthode DINUM)');
    log.info(`${ech.stats.gabarits} gabarit(s) détecté(s) — ${ech.sample.length} page(s) dans l'échantillon :`);
    for (const s of ech.sample) log.dim(`• ${s.title || s.url}\n     ${s.url}\n     → ${s.raison}`);
    if (ech.stats.obligatoiresManquantes.length)
      log.warn(`Pages obligatoires non trouvées automatiquement : ${ech.stats.obligatoiresManquantes.join(', ')}`);
    log.title('À VÉRIFIER PAR VOUS');
    log.info(`Ouvrez et ajustez : ${path.relative(process.cwd(), project.file('echantillon.json'))}`);
    log.info("Puis lancez :  cockpit scan");
  });

// ---------- Étape 2 : tests automatiques ----------
program
  .command('scan')
  .description('Exécute les tests automatiques (axe-core + captures) sur l\'échantillon (étape 2)')
  .option('--audit <dir>', 'dossier ou slug de l\'audit (défaut : le plus récent)')
  .action(async (opts) => {
    const project = openProject(opts);
    log.step(2, 'Tests automatiques par code');
    const findings = await runAutomatedTests(project);
    const nc = new Set();
    let nd = 0;
    for (const pg of findings.pages)
      for (const [id, e] of Object.entries(pg.criteria)) {
        if (e.status === 'NC') nc.add(id);
        if (e.status === 'ND') nd++;
      }
    log.ok(`${findings.pages.length} page(s) scannée(s).`);
    log.info(`Critères en non-conformité détectée par le code : ${nc.size}`);
    log.info(`Vérifications restant à faire (IA/humain) : à voir dans le cockpit.`);
    log.title('SUITE');
    log.info('Étape 3 (IA)     :  cockpit ia          (nécessite ANTHROPIC_API_KEY)');
    log.info('Étape 4 (cockpit):  cockpit cockpit     (génère le cockpit humain HTML)');
    log.info('Consolidation    :  cockpit consolidate');
  });

// ---------- Étape 3 : jugements IA ----------
program
  .command('ia')
  .description('Jugements par IA (Claude vision) sur les critères de pertinence (étape 3)')
  .option('--audit <dir>', 'dossier ou slug de l\'audit')
  .action(async (opts) => {
    const project = openProject(opts);
    log.step(3, 'Jugements par IA (vision)');
    const res = await runAiJudgments(project);
    if (res.skipped) return;
    log.ok(`${res.judged} critère(s) jugé(s) par l'IA — ${res.routedHuman} renvoyé(s) en revue humaine (confiance insuffisante).`);
    log.info('Suite : cockpit cockpit  puis  cockpit consolidate');
  });

// ---------- Étape 4 : cockpit humain ----------
program
  .command('cockpit')
  .description('Génère le cockpit humain interactif (HTML) — étape 4')
  .option('--audit <dir>', 'dossier ou slug de l\'audit')
  .action((opts) => {
    const project = openProject(opts);
    log.step(4, 'Cockpit humain');
    const res = generateCockpit(project);
    log.ok(`Cockpit généré : ${path.relative(process.cwd(), res.path)}`);
    log.info(`${res.tasks} vérification(s) à traiter — temps estimé ~${res.estimationMinutes} min.`);
    log.title('À FAIRE');
    log.info('1. Ouvrez le fichier cockpit.html dans votre navigateur.');
    log.info('2. Traitez les cartes (4 passes + vérifications manuelles).');
    log.info('3. Cliquez « Exporter mes réponses » → enregistrez reponses-humaines.json dans le dossier de l\'audit.');
    log.info('4. Réintégrez :  cockpit import reponses-humaines.json   puis  cockpit consolidate');
  });

program
  .command('import <fichier>')
  .description('Réintègre les réponses humaines exportées depuis le cockpit')
  .option('--audit <dir>', 'dossier ou slug de l\'audit')
  .action((fichier, opts) => {
    const project = openProject(opts);
    const data = readJSON(path.resolve(fichier));
    const reponses = data.reponses || data;
    project.saveReponsesHumaines({ importedAt: new Date().toISOString(), reponses });
    log.ok(`${Object.keys(reponses).length} réponse(s) humaine(s) réintégrée(s).`);
    log.info('Lancez :  cockpit consolidate  pour recalculer le taux.');
  });

// ---------- Étape 5 : consolidation & grille ----------
program
  .command('consolidate')
  .description('Consolide les verdicts et calcule le taux de conformité (étape 5)')
  .option('--audit <dir>', 'dossier ou slug de l\'audit')
  .action(async (opts) => {
    const project = openProject(opts);
    log.step(5, 'Consolidation & taux de conformité');
    const conso = consolidate(project);
    const grille = await exportGrille(project);
    log.ok(`Taux de conformité : ${conso.tauxConformite} %${conso.complet ? '' : ' (provisoire)'}`);
    log.info(`Conformes : ${conso.counts.C} | Non conformes : ${conso.counts.NC} | Non applicables : ${conso.counts.NA} | Non déterminés : ${conso.counts.ND}`);
    if (conso.avertissement) log.warn(conso.avertissement);
    log.info(`Grille tableur : ${path.relative(process.cwd(), grille.xlsx)}`);
    log.info(`Grille CSV     : ${path.relative(process.cwd(), grille.csv)}`);
  });

// ---------- Étape 6 : livrables ----------
program
  .command('livrables')
  .description('Génère les livrables finaux : rapport, déclaration, plan d\'action, e-mail (étape 6)')
  .option('--audit <dir>', 'dossier ou slug de l\'audit')
  .action((opts) => {
    const project = openProject(opts);
    log.step(6, 'Livrables finaux');
    const files = generateDeliverables(project);
    log.ok('Livrables générés dans le dossier livrables/ :');
    for (const [k, f] of Object.entries(files)) log.info(`• ${k} : ${path.relative(process.cwd(), f)}`);
    log.info('Auditeur et entité auditée : configurables depuis l\'interface (npm start → ⚙️ Paramètres / Entité auditée).');
  });

// ---------- pipeline complet ----------
program
  .command('run <url>')
  .description('Pipeline complet : cartographie → tests → IA → cockpit → consolidation → livrables')
  .option('--max <n>', 'nombre maximum de pages explorées', '40')
  .option('--yes', 'ne pas s\'arrêter pour valider l\'échantillon (utilise la proposition automatique)')
  .action(async (url, opts) => {
    const nowISO = new Date().toISOString();
    const project = AuditProject.create(url, { nowISO });
    log.step(1, 'Cartographie & échantillon');
    const sitemap = await crawlSite(url, { maxPages: parseInt(opts.max, 10), nowISO });
    project.saveSitemap(sitemap);
    const ech = proposeEchantillon(sitemap);
    project.saveEchantillon(ech);
    log.ok(`${sitemap.pages.length} pages, ${ech.sample.length} dans l'échantillon.`);
    if (!opts.yes) {
      log.warn(`Échantillon proposé dans ${path.relative(process.cwd(), project.file('echantillon.json'))}.`);
      log.info('Ajustez-le puis relancez chaque étape, ou relancez « run » avec --yes pour tout enchaîner.');
      return;
    }
    log.step(2, 'Tests automatiques');
    await runAutomatedTests(project);
    log.step(3, 'Jugements IA');
    await runAiJudgments(project);
    log.step(4, 'Cockpit humain');
    generateCockpit(project);
    log.step(5, 'Consolidation');
    const conso = consolidate(project);
    await exportGrille(project);
    log.step(6, 'Livrables');
    generateDeliverables(project);
    log.ok(`Terminé. Taux ${conso.tauxConformite} %${conso.complet ? '' : ' (provisoire)'}. Dossier : ${path.relative(process.cwd(), project.dir)}`);
    log.info('Ouvrez cockpit.html pour la revue humaine, puis « import » + « consolidate » + « livrables » pour finaliser.');
  });

// ---------- options : correctifs IA, PDF, contre-audit ----------
program
  .command('correctifs')
  .description('OPTION « audit + correction » : génère les correctifs de code par IA (livrable séparé)')
  .option('--audit <dir>', 'dossier ou slug de l\'audit')
  .action(async (opts) => {
    const project = openProject(opts);
    log.title('Option : correctifs techniques (IA)');
    const res = await generateCorrectifs(project);
    if (res.rapport) log.info(`Livrable : ${path.relative(process.cwd(), res.rapport)}`);
  });

program
  .command('pdf')
  .description('Exporte tous les livrables HTML en PDF (A4)')
  .option('--audit <dir>', 'dossier ou slug de l\'audit')
  .action(async (opts) => {
    const project = openProject(opts);
    log.title('Export PDF des livrables');
    const files = await exportPdf(project);
    log.ok(`${files.length} PDF générés dans livrables/.`);
  });

program
  .command('compare [refSlug]')
  .description('Contre-audit : compare cet audit à un audit précédent du même site (rapport d\'évolution)')
  .option('--audit <dir>', 'dossier ou slug de l\'audit courant (le plus récent)')
  .action((refSlug, opts) => {
    const project = openProject(opts);
    log.title('Contre-audit / rapport d\'évolution');
    if (!refSlug) {
      // Référence = l'audit consolidé le plus récent ANTÉRIEUR à l'audit courant.
      const cur = project.meta().createdAt || '';
      const cands = comparableAudits(project).filter((c) => String(c.createdAt) < String(cur));
      if (!cands.length) {
        log.err('Aucun audit consolidé antérieur pour ce site. Précisez la référence : cockpit compare <slug> --audit <audit-courant>.');
        process.exit(1);
      }
      refSlug = cands[0].slug;
      log.info(`Référence choisie automatiquement : ${refSlug}`);
    }
    const { evolution, rapport } = compareAudits(project, refSlug);
    const s = evolution.delta > 0 ? '+' : '';
    log.ok(`Évolution du taux : ${evolution.reference.taux} % → ${evolution.courant.taux} % (${s}${evolution.delta} pt)`);
    log.info(`Corrigées : ${evolution.corriges.length} · Restantes : ${evolution.restants.length} · Nouvelles : ${evolution.nouveaux.length}${evolution.regressions.length ? ` (dont ${evolution.regressions.length} régression(s) !)` : ''}`);
    log.info(`Rapport : ${path.relative(process.cwd(), rapport)}`);
  });

// ---------- interface graphique ----------
program
  .command('ui')
  .description('Ouvre l\'interface graphique locale (tableau de bord dans le navigateur)')
  .option('--port <n>', 'port d\'écoute local', '4321')
  .option('--no-open', 'ne pas ouvrir le navigateur automatiquement')
  .action(async (opts) => {
    const { startUi } = await import('../src/ui/server.js');
    await startUi({ port: parseInt(opts.port, 10), open: opts.open });
    // le serveur garde le processus vivant ; Ctrl+C pour quitter
  });

// ---------- statut ----------
program
  .command('status')
  .description('Affiche l\'état de l\'audit courant')
  .option('--audit <dir>', 'dossier ou slug de l\'audit')
  .action((opts) => {
    const project = openProject(opts);
    const m = project.meta();
    log.title(`Audit : ${m.slug}`);
    log.info(`URL : ${m.url}`);
    log.info(`Dossier : ${project.dir}`);
    log.info('Étapes réalisées :');
    for (const [k, v] of Object.entries(m.etapes || {})) log.dim(`• ${k} : ${JSON.stringify(v)}`);
  });

program.parseAsync(process.argv);
