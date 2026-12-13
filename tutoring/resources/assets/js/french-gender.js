/* Un or une? One round of 15 nouns: 11 that follow their ending's rule (one per ending) and 4 exceptions.
   Every answer shows the rule behind it. The nouns and rules are the site's own gender deck. */
(function () {
  'use strict';
  const G = [
    // ---- masculine endings ----
    { g: 'm', hint: '-age is masculine: le fromage, le voyage. The exceptions are short everyday words: la page, la plage, la cage, l’image, la nage.',
      w: 'fromage=cheese; voyage=trip; garage=garage; message=message; village=village; visage=face; nuage=cloud; courage=courage; paysage=landscape; mariage=wedding; âge=age; étage=floor (storey); orage=storm; f:page=page; f:plage=beach; f:cage=cage; f:image=picture; f:nage=swimming' },
    { g: 'm', hint: '-ment is masculine: le moment, le gouvernement.',
      w: 'moment=moment; gouvernement=government; bâtiment=building; médicament=medicine (a drug); logement=housing; changement=change; appartement=apartment; vêtement=piece of clothing; sentiment=feeling; événement=event; élément=element; équipement=equipment' },
    { g: 'm', hint: '-isme is always masculine.',
      w: 'tourisme=tourism; journalisme=journalism; optimisme=optimism; organisme=organism; mécanisme=mechanism; réalisme=realism' },
    { g: 'm', hint: '-eau is masculine, except two everyday words: l’eau (water) and la peau (skin).',
      w: 'bureau=office, desk; gâteau=cake; chapeau=hat; couteau=knife; bateau=boat; château=castle; cadeau=present; tableau=painting, board; manteau=coat; rideau=curtain; niveau=level; oiseau=bird; f:eau=water; f:peau=skin' },
    { g: 'm', hint: '-oir is masculine (-oire is a different ending).',
      w: 'miroir=mirror; soir=evening; couloir=hallway; trottoir=sidewalk; espoir=hope; devoir=homework; mouchoir=handkerchief; rasoir=razor; pouvoir=power' },
    { g: 'm', hint: '-et is masculine: le billet, le projet. (La forêt ends in -êt and is feminine.)',
      w: 'billet=ticket; jouet=toy; projet=project; sujet=subject; secret=secret; poulet=chicken; bouquet=bouquet; objet=object; carnet=notebook; robinet=faucet; volet=shutter' },
    { g: 'm', hint: '-ier is masculine for things: le papier, le cahier.',
      w: 'papier=paper; cahier=exercise book; quartier=neighborhood; métier=trade, job; panier=basket; dossier=file, folder; clavier=keyboard; escalier=staircase; sentier=path; évier=sink; tablier=apron; collier=necklace' },
    { g: 'm', hint: '-in and -ain are masculine, except la main (hand), la fin (end) and la faim (hunger).',
      w: 'jardin=garden; matin=morning; chemin=way, path; vin=wine; sapin=fir tree; bain=bath; pain=bread; train=train; terrain=ground, field; lendemain=the next day; dessin=drawing; magasin=shop; raisin=grapes; coussin=cushion; f:main=hand; f:fin=end; f:faim=hunger' },
    { g: 'm', hint: '-eil, -euil and -ail are masculine (but -eille, with the e, is feminine: la bouteille).',
      w: 'soleil=sun; conseil=advice; sommeil=sleep; appareil=device; réveil=alarm clock; orteil=toe; fauteuil=armchair; accueil=welcome; travail=work; détail=detail; éventail=folding fan; ail=garlic; portail=gate' },
    { g: 'm', hint: '-al is masculine.',
      w: 'journal=newspaper; cheval=horse; hôpital=hospital; animal=animal; canal=canal; festival=festival; signal=signal; métal=metal; bocal=jar' },
    { g: 'm', hint: 'A noun ending in a silent consonant (-at, -ot, -ard, -ais, -ois, -as, -is, -it, -ied, -ix, -os, -ays, -z, -ps) is usually masculine. The feminine ones have to be learned: la nuit, la voix, la fois, la souris.',
      w: 'chat=cat; climat=climate; résultat=result; chocolat=chocolate; plat=dish; état=state; contrat=contract; mot=word; pot=pot; robot=robot; canard=duck; regard=look, gaze; retard=delay; brouillard=fog; foulard=scarf; palais=palace; bois=wood; mois=month; repas=meal; bras=arm; tapis=rug; riz=rice; nez=nose; pied=foot; lit=bed; fruit=fruit; bruit=noise; prix=price, prize; choix=choice; dos=back; corps=body; temps=time, weather; pays=country' },
    { g: 'm', hint: '-o is masculine. The feminine ones are short forms of feminine words: la photo(graphie), la radio(diffusion), la moto(cyclette), la météo(rologie).',
      w: 'vélo=bike; piano=piano; stylo=pen; numéro=number (on a door, a phone); métro=subway; studio=studio; lavabo=washbasin; kilo=kilo; zéro=zero; écho=echo; f:photo=photo; f:radio=radio; f:moto=motorbike; f:météo=weather forecast' },
    { g: 'm', hint: '-eur for a machine is masculine: le moteur, l’ordinateur. (-eur for a quality or feeling is feminine: la chaleur.)',
      w: 'moteur=engine; ordinateur=computer; ascenseur=elevator; aspirateur=vacuum cleaner; réfrigérateur=refrigerator; radiateur=radiator; ventilateur=electric fan; téléviseur=TV set; congélateur=freezer; projecteur=projector; capteur=sensor' },
    { g: 'm', hint: 'Greek words in -ème, -ôme, -ame, -amme or -emme, -mètre, -phone and -ma are masculine, even with their -e: le problème, le programme. (La crème is French, not Greek, and feminine.)',
      w: 'problème=problem; système=system; thème=theme; poème=poem; programme=program; diplôme=diploma; symptôme=symptom; drame=drama; dilemme=dilemma; kilogramme=kilogram; télégramme=telegram; mètre=meter; thermomètre=thermometer; téléphone=telephone; microphone=microphone; cinéma=cinema; schéma=diagram; f:crème=cream' },

    // ---- feminine endings ----
    { g: 'f', hint: '-tion, -sion and -ssion are feminine, and so are most other -ion words (la réunion, l’opinion). The exceptions: le camion, l’avion, le million, le lion.',
      w: 'nation=nation; question=question; station=station; télévision=television; décision=decision; attention=attention; réunion=meeting; opinion=opinion; région=region; religion=religion; passion=passion; discussion=discussion; information=information; solution=solution; émission=broadcast, emission; condition=condition; m:camion=truck; m:avion=plane; m:million=million; m:lion=lion' },
    { g: 'f', hint: '-té and -tié are feminine: la liberté, l’amitié. The exceptions: l’été, le côté, le comité, le pâté, le traité.',
      w: 'liberté=freedom; société=society, company; santé=health; beauté=beauty; vérité=truth; université=university; qualité=quality; réalité=reality; curiosité=curiosity; électricité=electricity; sécurité=safety; moitié=half; amitié=friendship; pitié=pity; m:été=summer; m:côté=side; m:comité=committee; m:pâté=pâté; m:traité=treaty' },
    { g: 'f', hint: '-ure is feminine.',
      w: 'voiture=car; nature=nature; culture=culture; confiture=jam; peinture=paint, painting; température=temperature; écriture=handwriting; nourriture=food; aventure=adventure; ceinture=belt; coiffure=hairstyle; ouverture=opening; facture=bill (invoice)' },
    { g: 'f', hint: '-ette is feminine. The one common exception is le squelette (skeleton).',
      w: 'fourchette=fork; serviette=napkin, towel; chaussette=sock; cigarette=cigarette; baguette=baguette; recette=recipe; bicyclette=bicycle; assiette=plate; omelette=omelet; allumette=match; étiquette=label; raquette=racket; m:squelette=skeleton' },
    { g: 'f', hint: '-ance and -ence are feminine. The one common exception is le silence.',
      w: 'chance=luck; confiance=trust; distance=distance; enfance=childhood; naissance=birth; ambiance=atmosphere, mood; assurance=insurance; connaissance=knowledge; science=science; différence=difference; patience=patience; expérience=experience, experiment; conférence=lecture; présence=presence; absence=absence; urgence=emergency; essence=gasoline; m:silence=silence' },
    { g: 'f', hint: '-ie is feminine. The exceptions: le parapluie, l’incendie, le génie, le foie.',
      w: 'vie=life; pluie=rain; boulangerie=bakery; boucherie=butcher’s shop; sortie=exit; partie=part, game; philosophie=philosophy; géographie=geography; maladie=illness; économie=economy; librairie=bookshop; pharmacie=pharmacy; mairie=town hall; envie=wish, desire; énergie=energy; m:parapluie=umbrella; m:incendie=fire (a blaze); m:génie=genius; m:foie=liver' },
    { g: 'f', hint: '-ée is feminine, except le musée, le lycée and le trophée.',
      w: 'journée=day; année=year; soirée=evening, party; matinée=morning; idée=idea; poupée=doll; fusée=rocket; entrée=entrance, starter; armée=army; purée=mashed potatoes; cheminée=fireplace; pensée=thought; randonnée=hike; fumée=smoke; arrivée=arrival; vallée=valley; m:musée=museum; m:lycée=high school; m:trophée=trophy' },
    { g: 'f', hint: '-aison is feminine.',
      w: 'maison=house; raison=reason; saison=season; livraison=delivery; comparaison=comparison; combinaison=combination' },
    { g: 'f', hint: '-ade and -ude are feminine. The exceptions: le stade, le grade.',
      w: 'salade=salad; promenade=walk; limonade=lemonade; balade=stroll; habitude=habit; solitude=solitude; attitude=attitude; altitude=altitude; étude=study; inquiétude=worry; m:stade=stadium; m:grade=rank' },
    { g: 'f', hint: '-ise, -aise and -oise are feminine (le malaise is the exception).',
      w: 'valise=suitcase; chemise=shirt; église=church; surprise=surprise; crise=crisis; cerise=cherry; entreprise=business, firm; bêtise=silly thing; chaise=chair; fraise=strawberry; falaise=cliff; framboise=raspberry; m:malaise=faintness, unease' },
    { g: 'f', hint: '-esse is feminine.',
      w: 'jeunesse=youth; vitesse=speed; promesse=promise; adresse=address; richesse=wealth; politesse=politeness; sagesse=wisdom; tristesse=sadness; faiblesse=weakness' },
    { g: 'f', hint: 'A doubled consonant before the final -e is a strong feminine sign: -elle, -enne, -onne, -eille, -euille. (Le portefeuille is the exception.)',
      w: 'poubelle=trash can; vaisselle=dishes; ficelle=string; nouvelle=piece of news; échelle=ladder; chapelle=chapel; personne=person; colonne=column; antenne=antenna; couronne=crown; bouteille=bottle; oreille=ear; abeille=bee; merveille=wonder; feuille=leaf, sheet; m:portefeuille=wallet' },
    { g: 'f', hint: '-eur for a quality or feeling is feminine: la chaleur, la peur, la couleur. The exceptions: le bonheur, le malheur, l’honneur.',
      w: 'chaleur=heat; peur=fear; couleur=color; douleur=pain; fleur=flower; odeur=smell; valeur=value; largeur=width; longueur=length; hauteur=height; profondeur=depth; erreur=mistake; humeur=mood; saveur=flavor; vapeur=steam; sueur=sweat; m:bonheur=happiness; m:malheur=misfortune; m:honneur=honor' },
    { g: 'f', hint: 'A noun ending in -e, especially after a pronounced consonant, is most often feminine: la porte, la ville. It is the best single guess for an -e noun. The masculine -e nouns are the ones to learn.',
      w: 'porte=door; ville=town; rue=street; gare=train station; tasse=cup; carte=card, map; tête=head; jambe=leg; bouche=mouth; langue=tongue, language; route=road; classe=class; plume=feather; lune=moon; terre=earth; pomme=apple; banane=banana; robe=dress; bague=ring; boîte=box; salle=room; glace=ice, ice cream; place=square, seat; cuisine=kitchen; usine=factory; piscine=swimming pool; machine=machine; minute=minute; heure=hour; semaine=week' },

    // ---- trap groups: exceptions that share one hint ----
    { trap: true, g: 'f', hint: 'Ends in a consonant, -é or -oi but feminine: no ending rule helps, so learn it as une ___.',
      w: 'nuit=night; souris=mouse; fois=time (occurrence); voix=voice; croix=cross; paix=peace; dent=tooth; part=share; mort=death; forêt=forest; clé=key; mer=sea; soif=thirst; loi=law' },
    { trap: true, g: 'm', hint: '-aison is feminine, but other -son and -çon words split: le poisson, le glaçon, le buisson against la leçon, la façon, la chanson, la boisson.',
      w: 'poisson=fish; glaçon=ice cube; buisson=bush; frisson=shiver; hérisson=hedgehog; f:leçon=lesson; f:façon=way, manner; f:chanson=song; f:boisson=drink' },
    { trap: true, g: 'm', hint: '-aire is mostly masculine: le salaire, le dictionnaire. The common feminine ones are la grammaire, l’affaire and la paire.',
      w: 'dictionnaire=dictionary; salaire=salary; anniversaire=birthday; commentaire=comment; vocabulaire=vocabulary; questionnaire=questionnaire; f:grammaire=grammar; f:affaire=matter, deal; f:paire=pair' },
    { trap: true, g: 'm', hint: '-ode splits: le code and l’épisode are masculine, la méthode and la période are feminine.',
      w: 'code=code; épisode=episode; f:méthode=method; f:période=period' },
    { trap: true, g: 'm', hint: 'Many nouns ending in a consonant + -re or -le are masculine (le livre, le siècle), but not all (la table, la lettre, la fenêtre). Learn each with its article.',
      w: 'livre=book; nombre=number (a quantity); centre=center; cercle=circle; siècle=century; peuple=people (a nation); meuble=piece of furniture; chiffre=digit; titre=title; théâtre=theater; spectacle=show; exemple=example; sable=sand; f:table=table; f:lettre=letter; f:fenêtre=window; f:chambre=bedroom; f:règle=rule, ruler; f:montre=watch; f:ombre=shadow' },
    { trap: true, g: 'm', hint: 'Ends in -e but masculine, and no ending rule predicts it: learn it as un ___.',
      w: 'groupe=group; monde=world; modèle=model; rôle=role; contrôle=check, test; légume=vegetable; volume=volume; costume=suit; rhume=cold (illness); crime=crime; rêve=dream; fleuve=river (to the sea); beurre=butter; verre=glass; mystère=mystery; caractère=character; cimetière=cemetery; magazine=magazine; domaine=field, area; sourire=smile; rire=laugh; empire=empire; navire=ship; reste=rest; geste=gesture; texte=text; risque=risk; masque=mask; disque=record, disc; casque=helmet; service=service; exercice=exercise; bénéfice=profit' },
  ];

  const H_ASPIRE = new Set(['hauteur', 'hérisson']);
  const elides = (w) => /^[aeiouyâàéèêëîïôœûh]/i.test(w) && !H_ASPIRE.has(w);
  const art = (g, w) => (g === 'm' ? 'un ' : 'une ') + w;
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const nouns = [];
  G.forEach((grp, gi) => {
    for (const item of grp.w.split(';')) {
      let [word, gloss] = item.trim().split('=');
      let g = grp.g, exc = !!grp.trap;
      const m = /^([mf]):(.*)$/.exec(word);
      if (m) { g = m[1]; word = m[2]; exc = true; }
      nouns.push({ word, gloss, g, exc, hint: grp.hint, gi });
    }
  });
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const ROUND = 15, EXC = 4;
  function newRound() {
    const byGroup = new Map();
    for (const n of nouns) if (!n.exc) { if (!byGroup.has(n.gi)) byGroup.set(n.gi, []); byGroup.get(n.gi).push(n); }
    const rule = shuffle([...byGroup.values()]).slice(0, ROUND - EXC).map((l) => l[Math.floor(Math.random() * l.length)]);
    return shuffle(rule.concat(shuffle(nouns.filter((n) => n.exc)).slice(0, EXC)));
  }

  const $ = (id) => document.getElementById(id);
  const card = $('gq-card'), prog = $('gq-prog'), word = $('gq-word'), gloss = $('gq-gloss'), bUn = $('gq-un'), bUne = $('gq-une');
  const fb = $('gq-fb'), next = $('gq-next'), summary = $('gq-sum'), sumBody = $('gq-sumbody');
  let round, i, right, missed;
  function start() { round = newRound(); i = 0; right = 0; missed = []; show(); }
  function show() {
    const n = round[i];
    prog.textContent = `Noun ${i + 1} of ${round.length}`;
    word.textContent = elides(n.word) ? 'l’' + n.word : n.word;
    gloss.textContent = n.gloss;
    fb.hidden = true; next.hidden = true;
    for (const b of [bUn, bUne]) { b.disabled = false; b.classList.remove('right', 'wrong'); }
    card.hidden = false; summary.hidden = true;
  }
  function answer(pick) {
    if (bUn.disabled) return;
    const n = round[i], ok = pick === n.g;
    if (ok) right++; else missed.push(n);
    bUn.disabled = bUne.disabled = true;
    (n.g === 'm' ? bUn : bUne).classList.add('right');
    if (!ok) (pick === 'm' ? bUn : bUne).classList.add('wrong');
    const note = elides(n.word) ? ` You will mostly hear l’${n.word}, which hides the gender, so learn it as ${art(n.g, n.word)}.` : '';
    fb.innerHTML = `<b>${ok ? 'Right' : 'Not quite'}: ${esc(art(n.g, n.word))}.</b> ${esc(n.hint)}${esc(note)}`;
    fb.hidden = false; next.hidden = false;
    next.textContent = i + 1 < round.length ? 'Next noun' : 'See how you did';
    next.focus({ preventScroll: true });
  }
  function advance() { i++; if (i < round.length) show(); else finish(); }
  function finish() {
    card.hidden = true; summary.hidden = false;
    let h = `<p class="gq-score">${right} of ${round.length} right.</p>`;
    if (missed.length) {
      const rules = [...new Map(missed.map((n) => [n.hint, n])).values()];
      h += '<p>The rules behind the ones you missed:</p><ul class="qs">'
        + rules.map((n) => `<li><b>${esc(art(n.g, n.word))}</b>: ${esc(n.hint)}</li>`).join('') + '</ul>';
    } else h += '<p>Every one right. Start a new round for a different set of nouns.</p>';
    sumBody.innerHTML = h;
  }
  bUn.addEventListener('click', () => answer('m'));
  bUne.addEventListener('click', () => answer('f'));
  next.addEventListener('click', advance);
  $('gq-again').addEventListener('click', start);
  $('gq-restart').addEventListener('click', start);

  // the reference list: every ending rule, grouped
  const lists = { m: $('gq-rules-m'), f: $('gq-rules-f'), t: $('gq-rules-t') };
  for (const grp of G) {
    const li = document.createElement('li');
    li.textContent = grp.hint;
    (grp.trap ? lists.t : lists[grp.g]).appendChild(li);
  }
  start();
})();
