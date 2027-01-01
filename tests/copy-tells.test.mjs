import test from 'node:test';
import assert from 'node:assert/strict';
import { copyTells, isTwoFragment, isNumberPair, languageOf, HABIT } from '../scripts/copy-tells.mjs';

const tells = (page) => copyTells({ year: 2026, ...page }).map((f) => `${f.tell} ${f.value}`);

test('the language comes from the page lang; other languages get only the language-free checks', () => {
  assert.equal(languageOf('fr-CH'), 'fr');
  assert.equal(languageOf('EN'), 'en');
  assert.equal(languageOf('de'), null);
  assert.deepEqual(tells({ lang: 'de', text: 'Nahtlos und seamless. Lorem ipsum. © 2020' }), ['residue "lorem ipsum"', 'stale year © 2020']);
});

test('words and stock lines that stand in for a fact are reported once each, with a count', () => {
  const english = tells({ lang: 'en', text: 'A seamless setup. Seamless billing. Look no further for world-class bread.' });
  assert.deepEqual(english, ['slop word "seamless"', 'slop word "world-class"', 'stock line "look no further"']);
  assert.equal(copyTells({ lang: 'en', text: 'Seamless. Seamless.' })[0].count, 2);
  const french = tells({ lang: 'fr', text: 'Un savoir‑faire unique. Plongez dans l’univers du bois. N’hésitez pas à m’écrire.' });
  assert.ok(french.includes('slop word "plongez"'));
  assert.ok(french.includes(`stock line "n'hésitez pas à"`), 'typographic apostrophes match');
});

test('a word the trade uses literally is allowed by the site, and quoted words are never read', () => {
  assert.deepEqual(tells({ lang: 'en', text: 'Our tailoring is bespoke: cut to your measure.', allow: ['Bespoke'] }), []);
  assert.deepEqual(tells({ lang: 'en', text: 'A climbing harness and a robust 40 mm rope.', allow: ['robust'] }), []);
});

test('words of the design process printed for visitors are reported, in either language', () => {
  assert.deepEqual(tells({ lang: 'en', text: 'The source object: our enamel sign. Each pinned scene tells the night. Pinned scene two.' }),
    ['process word "source object"', 'process word "pinned scene"']);
  assert.equal(copyTells({ lang: 'en', text: 'A pinned scene. Another pinned  scene.' })[0].count, 2);
  assert.deepEqual(tells({ lang: 'fr', text: "L'objet source du site, en premier écran : le panneau émaillé." }),
    ['process word "objet source"', 'process word "premier écran"']);
  assert.ok(tells({ lang: 'en', text: "The world's objects, set in their surfaces." }).includes(`process word "the world's objects"`), 'typographic apostrophes match');
  // Ordinary words pass: only the workflow's two-word phrases are read.
  assert.deepEqual(tells({ lang: 'en', text: 'A small world of objects. The first photograph. Our signature dish.' }), []);
  assert.deepEqual(tells({ lang: 'fr', text: 'Le monde du bois, nos objets, notre plat signature.' }), []);
  // A studio that uses a phrase about its own work allows it.
  assert.deepEqual(tells({ lang: 'en', text: 'We plan the first screen of every site with you.', allow: ['first screen'] }), []);
});

test('template and conversation residue is reported on any page', () => {
  assert.deepEqual(tells({ lang: 'en', text: 'Certainly! Here is [Company Name] and {{ phone }}.' }).sort(), ['residue "certainly!"', 'residue "[company name]"', 'residue "{{ phone }}"'].sort());
  assert.deepEqual(tells({ lang: 'fr', text: 'Atelier ouvert. © 2024–2026 Atelier' }), [], 'a range ending this year is current');
});

test('launch-placeholder residue is matched case-insensitively as whole phrases', () => {
  assert.deepEqual(
    tells({ lang: 'en', text: 'Coming soon. Our new shop is UNDER CONSTRUCTION.' }),
    ['residue "coming soon"', 'residue "under construction"'],
  );
  assert.deepEqual(
    tells({ lang: 'fr', text: 'Page Bientôt disponible — site en construction.' }),
    ['residue "bientôt disponible"', 'residue "en construction"'],
  );
  assert.deepEqual(
    tells({ lang: 'en', text: 'Incoming sooner than expected, ongoing construction work.' }),
    [],
    'partial words must not match whole-phrase residue',
  );
});

test('headings in two fragments and pairs of counts are habits only when repeated', () => {
  assert.equal(isTwoFragment('Un arbre tombe. Il reste.'), true);
  assert.equal(isTwoFragment('Où je sculpte'), false);
  assert.equal(isTwoFragment('Short menu. A long list of regulars who come back every single week.'), false, 'a long second sentence is a sentence');
  assert.equal(isNumberPair('Un tronc, onze mois', 'fr'), true);
  assert.equal(isNumberPair('Un ours, un tigre', 'fr'), false, 'French articles are not counts');
  assert.equal(isNumberPair('Four projects, four very different problems', 'en'), true);
  assert.deepEqual(tells({ lang: 'fr', text: 'x', headings: ['Un arbre tombe. Il reste.', 'Le bois. La main.'] }), [], 'two is under the habit line');
  assert.deepEqual(tells({ lang: 'fr', text: 'x', headings: ['Un arbre tombe. Il reste.', 'Le bois. La main.', 'Un atelier. Un jardin.'] }), [`two-fragment heading ${HABIT['two-fragment heading']} on the page`]);
});

test('contrast frames count together, whatever their form', () => {
  const text = 'Not a shop but a workshop. Made rather than bought. Instead of a catalogue, a visit. Without the waiting. More than just bread.';
  assert.deepEqual(tells({ lang: 'en', text }), ['contrast frame 5 on the page']);
  const french = "Ce n'est pas un magasin mais un atelier. Plutôt que d'acheter, commandez. Au lieu d'un catalogue, une visite. Pas seulement du pain. Non pas vendre, mais montrer.";
  assert.deepEqual(tells({ lang: 'fr', text: french }), ['contrast frame 5 on the page']);
});

test('virtue words, negation runs, em dashes and exclamations are reported as habits', () => {
  assert.deepEqual(tells({ lang: 'en', text: 'An honest bakery. Truly good bread. Carefully made.' }), ['virtue word 3 on the page']);
  assert.deepEqual(tells({ lang: 'en', text: 'A quiet room. Quietly roasted. An unhurried morning.' }), ['virtue word 3 on the page']);
  const runs = 'Pas de formulaire. Pas d’attente. Sans frais. Un atelier. Pas de devis, pas de file. Ni contrat. Ni engagement. Le bois. Pas de vernis. Pas de colle.';
  assert.deepEqual(tells({ lang: 'fr', text: runs }).filter((t) => t.startsWith('negation')), ['negation run 3 on the page'], 'items that follow one another are one run');
  assert.deepEqual(tells({ lang: 'en', text: 'No forms. No waiting. No fees.' }), [], 'one run is a device, not a habit');
  assert.deepEqual(tells({ lang: 'en', text: 'A — b — c — d — e — f — g' }), ['em dash 6 on the page']);
  assert.deepEqual(tells({ lang: 'fr', text: 'Bienvenue ! Venez ! Commandez ! Merci.' }), ['exclamation 3 on the page']);
});

test('bilingual EN and FR microcopy tells flag vague buttons, generic errors, confirms and naive plurals without prose false positives', () => {
  const en = tells({
    lang: 'en',
    text: 'Are you sure? Something went wrong. Click here to download 3 file(s). Please submit your note when it is ok with the team.',
    controls: ['OK', 'Submit', 'Learn more', 'Download invoice'],
  });
  assert.ok(en.includes('microcopy tell "are you sure?"'));
  assert.ok(en.includes('microcopy tell "something went wrong"'));
  assert.ok(en.includes('microcopy tell "click here"'));
  assert.ok(en.includes('microcopy plural "file(s)"'));
  assert.ok(en.includes('vague control "ok"'));
  assert.ok(en.includes('vague control "submit"'));
  assert.ok(en.includes('vague control "learn more"'));
  assert.ok(!en.some(t => t.includes('download invoice')));

  const fr = tells({
    lang: 'fr',
    text: 'Êtes-vous sûr ? Une erreur est survenue. Cliquez ici pour lire 2 fichier(s) et 4 inscrit(e)s.',
    controls: ['OK', 'En savoir plus', 'Demander un devis'],
  });
  assert.ok(fr.includes('microcopy tell "êtes-vous sûr ?"'));
  assert.ok(fr.includes('microcopy tell "une erreur est survenue"'));
  assert.ok(fr.includes('microcopy tell "cliquez ici"'));
  assert.ok(fr.includes('microcopy plural "fichier(s)"'));
  assert.ok(fr.includes('microcopy plural "inscrit(e)s"'));
  assert.ok(fr.includes('vague control "ok"'));
  assert.ok(fr.includes('vague control "en savoir plus"'));
  assert.ok(!fr.some(t => t.includes('demander un devis')));

  // Ordinary prose mentioning "submit" or "ok" without vague control labels stays clean.
  assert.deepEqual(tells({ lang: 'en', text: 'Send the form and wait for an ok reply before you submit the signed copy.', controls: ['Send application'] }), []);
  assert.deepEqual(tells({ lang: 'fr', text: 'Consultez la liste des membres et des fichiers du dossier.', controls: ['Voir le dossier'] }), []);
  // Trade allow list can suppress a specific vague control label or phrase.
  assert.deepEqual(tells({ lang: 'en', text: 'OK.', controls: ['OK'], allow: ['OK'] }), []);
});

test('expanded vague control labels strip trailing arrows/punctuation in EN and FR while preserving real verb+object labels', () => {
  const en = tells({
    lang: 'en',
    text: 'Check our pricing.',
    controls: ['Sign up →', 'Send!', 'Read more ›', 'Get started »', 'Send application', 'Download invoice'],
  });
  assert.ok(en.includes('vague control "sign up"'));
  assert.ok(en.includes('vague control "send"'));
  assert.ok(en.includes('vague control "read more"'));
  assert.ok(en.includes('vague control "get started"'));
  assert.ok(!en.some(t => t.includes('send application') || t.includes('download invoice')));

  const fr = tells({
    lang: 'fr',
    text: 'Consulter nos tarifs.',
    controls: ['Envoyer →', 'Valider', "S'inscrire", 'Lire la suite ›', "Plus d'infos", 'Demander un devis'],
  });
  assert.ok(fr.includes('vague control "envoyer"'));
  assert.ok(fr.includes('vague control "valider"'));
  assert.ok(fr.includes(`vague control "s'inscrire"`));
  assert.ok(fr.includes('vague control "lire la suite"'));
  assert.ok(fr.includes(`vague control "plus d'infos"`));
  assert.ok(!fr.some(t => t.includes('demander un devis')));
});

test('headings support both string and { level, text } objects and flag Title Case while skipping acronyms, brands, and copyAllow', () => {
  const hits = tells({
    lang: 'en',
    text: 'Body copy.',
    headings: [
      { level: 1, text: 'Build Better Software Faster' },
      'Guide to the Best Coffee Shops',
      { level: 2, text: 'How iOS and macOS sync via API and CMS' },
      'Use sentence case for long technical guides',
      { level: 2, text: 'Atelier Vermeulen Solutions' },
    ],
    allow: ['Atelier Vermeulen Solutions'],
  });
  assert.ok(hits.includes('title-case-heading "Build Better Software Faster"'));
  assert.ok(hits.includes('title-case-heading "Guide to the Best Coffee Shops"'));
  assert.ok(!hits.some(t => t.includes('How iOS and macOS')));
  assert.ok(!hits.some(t => t.includes('Use sentence case')));
  assert.ok(!hits.some(t => t.includes('Atelier Vermeulen Solutions')));

  const frHits = tells({
    lang: 'fr',
    text: 'Texte courant.',
    headings: [
      { level: 2, text: "L'Atelier du Pain Artisanal" },
      { level: 2, text: "Côte d'Or Vineyards" },
      { level: 2, text: 'Les étapes de notre chantier' },
    ],
  });
  assert.ok(frHits.includes(`title-case-heading "L'Atelier du Pain Artisanal"`));
  assert.ok(frHits.includes(`title-case-heading "Côte d'Or Vineyards"`));
  assert.ok(!frHits.some(t => t.includes('Les étapes')));

  // Proper-noun entity names in h3+ list items (ampersand, parenthetical, or St./Dr. cues) are not false-flagged.
  const entityHits = tells({
    lang: 'en',
    text: 'Programme list.',
    headings: [
      { level: 3, text: 'Klara Tobler & Basel String Consort' },
      { level: 3, text: 'Lukas Haldimann (Buchla & Ribbon Mics)' },
      { level: 3, text: 'St. Johann Acoustic Workshop' },
      { level: 2, text: 'Why Our Concert Hall Matters Most' },
    ],
  });
  assert.ok(!entityHits.some(t => t.includes('Klara Tobler')));
  assert.ok(!entityHits.some(t => t.includes('Lukas Haldimann')));
  assert.ok(!entityHits.some(t => t.includes('St. Johann')));
  assert.ok(entityHits.includes('title-case-heading "Why Our Concert Hall Matters Most"'));
});

test('sentence-length monotony flags uniform >= 6 sentences and passes varied rhythm', () => {
  const uniform = [
    'Our bakery opens early every morning at six.',
    'Fresh sourdough loaves cool slowly on wooden racks.',
    'Local farmers deliver organic grain twice each week.',
    'Customers queue quietly outside before the doors open.',
    'Every baker shapes dough carefully by hand daily.',
    'Warm croissants leave the stone oven every hour.',
  ].join(' ');
  const uniformHits = tells({ lang: 'en', text: uniform });
  assert.ok(uniformHits.includes('sentence-monotony 6 uniform sentences'));

  const varied = [
    'We bake.',
    'Every morning at five, stone-milled flour from Vaud meets cold spring water in heavy oak troughs before the sun clears the ridge.',
    'Nothing arrives frozen.',
    'Our three ovens run on split beech logs cut twenty kilometers north of the shop, giving each dark crust its blistered snap.',
    'Come early.',
    'By noon only rye boules remain on the lower shelf beside the espresso grinder.',
  ].join(' ');
  assert.deepEqual(tells({ lang: 'en', text: varied }), []);
});

test('tricolon habit flags repeated staccato triads and paired rhetorical lists in EN and FR', () => {
  const repeatedStaccato = 'Fast. Simple. Proven. We publish new field notes every Monday morning. Clear. Direct. Honest.';
  const hits = tells({ lang: 'en', text: repeatedStaccato });
  assert.ok(hits.includes('tricolon 2 three-part list(s)'));

  const sixStaccato = 'Fast. Simple. Proven. Clear. Direct. Reliable.';
  assert.ok(tells({ lang: 'en', text: sixStaccato }).includes('tricolon 2 three-part list(s)'));

  const repeatedPaired = 'Built for speed, clarity, and trust. Designed for teams, studios, and founders.';
  const pairedHits = tells({ lang: 'en', text: repeatedPaired });
  assert.ok(pairedHits.includes('tricolon 2 three-part list(s)'));

  const frPaired = 'Pensé pour la vitesse, la clarté et la rigueur. Conçu pour les équipes, les ateliers et les artisans.';
  const frHits = tells({ lang: 'fr', text: frPaired });
  assert.ok(frHits.includes('tricolon 2 three-part list(s)'));

  const singleAndAllowed = copyTells({
    lang: 'en',
    text: 'Built for speed, clarity, and trust. Designed for teams, studios, and founders.',
    allow: ['Built for speed, clarity, and trust'],
  });
  assert.ok(!singleAndAllowed.some(t => t.tell === 'tricolon'));

  // Abbreviations (Dr., St., p.m., Mr., Ms.) must not split into fake 1-3 word tricolon sentences.
  const abbrevProse = 'Dr. Elena Vance leads the St. Gallen clinic at 2 p.m. on Tuesdays. Mr. Marc Weber oversees our Bern office at 9 a.m. on Wednesdays. Ms. Nora Klein coordinates St. Moritz intake at 4 p.m. on Fridays.';
  assert.deepEqual(tells({ lang: 'en', text: abbrevProse }), []);
});

test('advisory unverified-claim warnings catch EN and accented FR boasts while respecting source cues and copyAllow', () => {
  const raw = copyTells({
    lang: 'fr',
    text: 'Notre solution est inégalée et révolutionnaire, numéro 1 en Europe. Produit garanti à 100 % et 40% plus rapide.',
  });
  const advisories = raw.filter(t => t.tell === 'unverified-claim');
  assert.ok(advisories.length >= 4);
  assert.ok(advisories.every(a => a.advisory === true));
  assert.ok(advisories.some(a => a.value === '"inégalée"'));
  assert.ok(advisories.some(a => a.value === '"révolutionnaire"'));
  assert.ok(advisories.some(a => a.value === '"numéro 1"'));
  assert.ok(advisories.some(a => a.value === '"40% plus rapide"'));

  const enRaw = copyTells({
    lang: 'en',
    text: 'Rated #1 by our team. Award-winning design with zero downtime. Trusted by 500+ studios.',
  });
  const enAdvisories = enRaw.filter(t => t.tell === 'unverified-claim');
  assert.ok(enAdvisories.some(a => a.value === '"#1"'));
  assert.ok(enAdvisories.some(a => a.value === '"award-winning"'));
  assert.ok(enAdvisories.some(a => a.value === '"zero downtime"'));
  assert.ok(enAdvisories.some(a => a.value === '"trusted by 500+"'));

  // Sourced or year-grounded claims and copyAllow are respected.
  const sourced = copyTells({
    lang: 'en',
    text: 'Our 2025 Red Dot award-winning fixture measured 35% faster in the 2025 study according to ETH.',
    allow: ['zero downtime'],
  });
  assert.deepEqual(sourced.filter(t => t.tell === 'unverified-claim'), []);

  // French plural forms for garanties à 100 % and inégalés/inégalées.
  const frPlurals = copyTells({
    lang: 'fr',
    text: 'Des garanties à 100 % sur nos pièces. Des performances inégalés et des outils inégalées.',
  });
  assert.ok(frPlurals.some(t => t.tell === 'unverified-claim' && t.value === '"garanties à 100 %"'));
  assert.ok(frPlurals.some(t => t.tell === 'slop word' && t.value === '"inégalés"'));
  assert.ok(frPlurals.some(t => t.tell === 'slop word' && t.value === '"inégalées"'));
  assert.ok(frPlurals.some(t => t.tell === 'unverified-claim' && t.value === '"inégalés"'));
  assert.ok(frPlurals.some(t => t.tell === 'unverified-claim' && t.value === '"inégalées"'));

  // Enumerated #1 labels (Bench #1 ... Bench #2, Banc #1, Step #1, Issue #1) are not superlative claims.
  const enumeratedEn = copyTells({
    lang: 'en',
    text: 'WebGL Shader Surface matrix: Bench #1 (caustics) at 520 nm and Bench #2 (wash) at 535 nm.',
  });
  assert.deepEqual(enumeratedEn.filter(t => t.tell === 'unverified-claim'), []);

  const enumeratedSingle = copyTells({
    lang: 'fr',
    text: 'Calibration du Banc #1 terminée à 293 K; passez à la salle suivante.',
  });
  assert.deepEqual(enumeratedSingle.filter(t => t.tell === 'unverified-claim'), []);

  // Accented French prefix ("Étape #1", "Voir étape #1") must match Unicode boundaries cleanly.
  const enumeratedAccentedFr = copyTells({
    lang: 'fr',
    text: 'Étape #1 : préparation de la pâte. Voir étape #1 dans le cahier technique.',
  });
  assert.deepEqual(enumeratedAccentedFr.filter(t => t.tell === 'unverified-claim'), []);
});
