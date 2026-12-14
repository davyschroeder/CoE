# R8, R9 en R10: levende personages en gesprekken.

## Doel, basis en actuele status.

Deze update geeft de acht primaire spelerarchetypen en tien companions afzonderlijk geschilderde loop- en actiehoudingen, geeft twaalf benoemde NPC’s een eigen lichaam en voegt locatiebeelden toe aan gesprekken. De game blijft een Engelstalige browsergame. De documenten en dit reviewoverzicht zijn Nederlands.

Bronbasis: de actuele opgehaalde main-commit `b88c8be0b9790581c9f1d087c83e4e407132b204`. Werkbranch: `chatgpt/painted-motion-and-dialogues`. Het manifest hieronder vergelijkt de werkboom met die exacte `origin/main`, inclusief nieuwe bestanden en dit overzicht. De lokale branchnaam `main` wijst in deze checkout nog naar een oudere commit en is daarom geen juiste vergelijkingsbasis voor deze update.

De implementatie en assets zijn aanwezig. De volledige lokale TypeScript-/testsuite en productiebuild zijn geslaagd. Ook de push- en PR-CI op implementatiecommit `eb87e4cc6978bcbea17cc64a4ee0ef6e4e12fe1d` zijn groen: 373 tests en alle 67 browserchecks per run. De screenshots en werkelijke loop-/actiebeelden zijn beoordeeld; het bewijs staat onderaan. [PR #4](https://github.com/davyschroeder/CoE/pull/4) is de overdracht aan Claude. Merge en livepublicatie volgen pas na zijn review.

## R8. Afzonderlijk geschilderde animatiehoudingen.

Er zijn achttien nieuwe animatieatlassen, met één identiteit per bestand. Elk blad bevat acht richtingen en zes houdingen: 18 × 8 × 6 = **864 afzonderlijk geschilderde poses**.

| Groep | Identiteiten |
| --- | --- |
| Acht primaire spelerarchetypen | knight, arcanist, wayfarer, veilborn, stoneguard, ashkin, warden, lightbearer |
| Tien companions | brakka, vaelis, orren, tessa, kael, seris, nima, ilyra, varek, korr |

De kolomvolgorde is S, SW, W, NW, N, NE, E, SE. De rijen zijn `walkA`, `walkB`, `attackWindup`, `attackImpact`, `castGather` en `castRelease`. De twee loopstanden wisselen het dragende been en de kledinghouding. Aanval en spreuk hebben ieder een voorbereidings- en uitvoeringshouding. De bestaande anatomie, kleding en uitrusting vormen de identiteitsreferentie. Bij boog- en kruisboogdragers sluiten de aanvalshoudingen aan op hun eigen wapen.

Dit zijn zes geschilderde sleutelhoudingen per kijkrichting, geen volledige filmische reeks van tientallen tekeningen per actie. De bestaande positionering, bob, leun- en uitvalbeweging geven de overgang zijn doorlopende plaatsing. Overige lichaamsarchetypen, waaronder de nieuwe NPC’s, behouden de bestaande verbonden 2D-vervorming en hun acht aanzichten; er worden geen aanvullende geschilderde actierijen voor alle monsters of alle gedeelde cosmeticabodies geclaimd.

### Full, Subtle, apparaatvoorkeur en Instant.

In Full wordt per figuur en tekenmoment precies één geschilderde houding op volledig gewicht getekend, of kort de bestaande neutrale houding. Complete lichamen worden niet meer over elkaar heen vervaagd. Een eerdere mengvariant liet in de browser dubbele hoofden en armen zien en is vervangen door deze scherpe posekeuze. De aanvals- en spreukhouding is al actief op de bestaande impactmarkeringen van de presentatiequeue; de queue zelf is niet aangepast.

Zichtbare ondersteunde figuren mogen in Full hun animatieatlas alvast laden terwijl ze stilstaan. De renderer warmt alleen daadwerkelijk getekende identiteiten op, niet de hele roster. De cache bevat maximaal acht geladen of lopende atlasaanvragen. Recent gebruikte en nog ladende pagina’s worden niet voortdurend uitgewisseld als een negende identiteit om artwork vraagt; die figuur kan zijn bestaande rig blijven gebruiken. Een mislukte aanvraag wordt niet elke frame herhaald. De laadpaden blijven lokaal en gebruiken de bestaande Vite-basis.

Subtle en de rustige apparaatvoorkeur gebruiken de bestaande kalmere rigbeweging. Instant onderdrukt de betreffende actiemotion zoals voorheen. Deze standen starten geen nieuwe requests voor de geschilderde animatieatlassen. Ze blijven geldige werkende presentatiestanden; Full is geen voorwaarde om een gevecht of verplaatsing af te handelen.

### Atlasgeometrie en behoud van bronpixels.

De volgorde van de acht richtingen en zes rijen staat vast. De gegenereerde figuren liggen soms enkele pixels over een nominale, gelijk verdeelde celgrens, terwijl er tussen de volledige figuren wel een lege transparante strook ligt. Daarom bepaalt `paintedAnimationGutters.ts` de bronrechthoeken bij het laden aan de hand van de echte alpha-goten, binnen maximaal 20% van een cel rond de verwachte grens. Er is een lege strook van minimaal drie pixels vereist. Onduidelijke grenzen of een afgesneden buitenrand leiden tot de bestaande rigfallback.

De kalibratie leest alpha en maakt metadata. Zij verplaatst, schaalt, overschildert of herschrijft geen afbeeldingspixels. De uiteindelijke `drawImage` selecteert een regio uit de ongewijzigde atlas. Eén gedeelde maat in bronpixels bepaalt de lichaamschaal over alle 48 houdingen; de breedte van een uitgestrekt wapen kan daardoor niet de hele figuur kleiner maken. De gemeten rijbaselines houden de voeten op een passend gezamenlijk grondniveau.

De onafhankelijke controle met de werkelijke runtimefunctie heeft alle achttien definitieve bestanden doorgemeten: **864 geldige bronregio’s, nul verloren en nul dubbel meegenomen pixels met alpha boven 48**. De SHA-256’s van alle gecontroleerde bestanden komen overeen met de huidige verpakte assets. Het volledige rapport met achttien bestandshashes, bronrechthoeken en baselines staat in [painted-motion-gutters.json](art-provenance/painted-motion-gutters.json). Dit is bewijs voor de brongeometrie; het vervangt geen visuele beoordeling van de uiteindelijke animatie in een echt gevecht.

## R9. Negen geschilderde gesprekslocaties.

Negen scènes zijn verpakt in twee atlasbestanden:

| Atlas | Locaties |
| --- | --- |
| `locations-a.webp` | Hollowmere, The Lantern & Lamb, Cathedral of Saint Orlen, The Undercroft of Saint Orlen, The Whispering Woods, Ashenford |
| `locations-b.webp` | The Anchor Vault, The Ruins of Valdros, The Senate Dome of Valdros |

Het actuele map-ID selecteert het decor. Een onbekende locatie of reis krijgt de bestaande veilige donkere achtergrond met de neutrale aanduiding Elyndra. De afbeelding is een sfeertekening van de locatie; zij is geen exacte kaartplattegrond en probeert niet iedere veranderlijke quest- of werkelijkheidstoestand apart af te beelden.

De compacte banner staat boven de bestaande spreektekst. Het donkere tekstvlak, de keuzes en de begrensde scrollcontainer blijven behouden. De banner wordt lager op telefoon en op een kort landschapsscherm. De bestaande kleine portretten blijven herkenbaar aanwezig. Het decor wordt binnen het gesprek hergebruikt; een nieuwe node kan de rechts getekende NPC-figuur op basis van het speaker-ID wisselen.

Alleen de twaalf nieuwe named bodies, plus Caddocs expliciete plaatsingsalias, worden als grote dialoogfiguur getoond. Narrator, speler, companions en andere sprekers krijgen geen willekeurige vervangende figuur.

## R10. Twaalf unieke NPC-lichamen.

Drie nieuwe transparante bladen bevatten ieder vier personen met acht getekende richtingen: **12 × 8 = 96 nieuwe NPC-aanzichten**.

| Blad | Personen |
| --- | --- |
| `npcs-a.webp` | Sergeant Mabry Cole, Oswin Greaves, Ottoline Brisk, Matron Dilys Harrow |
| `npcs-b.webp` | Aunra Vell, Caddoc Briar, Dunla Reedwhistle, Agna Fell |
| `npcs-c.webp` | Archon Severin Cael, High Seeker Dorran Vex, Widow Annet Corran, Warden-Captain Ressa Hollin |

Harrow, Brisk, Aunra, Caddoc, Dunla en Agna hebben bestaande NPC-bordplaatsingen. Caddoc en Vex hebben ook bestaande vijandtemplates. **Cole, Greaves, Severin, Annet en Ressa zijn in de huidige inhoud alleen sprekers zonder eigen vast NPC-bordobject.** Hun nieuwe lichaam wordt via de dialoogbanner zichtbaar; deze update voegt geen nieuwe questplaatsingen toe.

De atlaspagina’s staan achter de oorspronkelijke tien pagina’s. Het totale directionele manifest telt nu 52 lichamen op dertien pagina’s. De eerste veertig lichamen behouden hun pagina, rij en identiteit. De zestien cosmeticaportretkeuzes en de tien unieke companionidentiteiten zijn ongewijzigd.

De toewijzing gebruikt expliciete IDs. Caddoc bij de steen, `a1w_breaking`, en zijn vijandvorm `a1w_caddoc_foe` blijven Caddoc. `a1v_high_seeker` blijft Vex. Severin behoudt de canonieke projectievorm via de presentatievariant met hover en alpha 0,65. Dunla behoudt haar kleine, stevige halflingbouw. Er zijn geen cirkelbases onder de nieuwe lichamen.

## Omvang en herkomst van de nieuwe assets.

| Groep | Aantal bestanden | Inhoud | Exacte WebP-bytes |
| --- | ---: | --- | ---: |
| `public/art/animation/` | 18 | 864 geschilderde poses | 22.669.104 |
| Nieuwe `public/art/directional/npcs-*.webp` | 3 | 96 NPC-aanzichten | 3.629.730 |
| `public/art/dialogue/` | 2 | Negen locatiescènes | 4.638.236 |
| **Totaal** | **23** | Alle nieuwe artworkbestanden | **30.937.070** |

Dit totaal is de som van de daadwerkelijke WebP-bestanden, ongeveer 29,50 MiB. Het is geen claim over de uiteindelijke ZIP-grootte. De volledige public/art-map telt nu 63.235.912 bytes: de bestaande 32.298.842 bytes plus deze nieuwe 30.937.070 bytes. De gecontroleerde productiebuild telt 70.124.887 bytes inclusief sourcemaps en 66.770.999 bytes zonder sourcemaps. Bestaande artworkbestanden blijven aanwezig.

De afbeeldingen zijn gemaakt met de ingebouwde beeldgeneratie. De uiteindelijke PNG’s zijn uitsluitend lossless naar WebP omgezet. Afmetingen en alle gedecodeerde RGBA-bytes zijn tegen die definitieve PNG’s vergeleken. Eventuele hergeneraties en imagegen-correcties staan in de herkomstdocumenten. Er is geen handmatige achtergrondverwijdering, pixeluitsnede of overschildering gebruikt om een afgekeurde atlas stilzwijgend passend te maken.

Relevante herkomst- en detaildocumenten:

- [NPC_MINIATURES.md](NPC_MINIATURES.md): exacte NPC-mapping, bronnen, prompts, beperkingen en pixelverificatie.
- [DIALOGUE_SCENERY.md](DIALOGUE_SCENERY.md) en [dialogue-scenery-prompts.json](dialogue-scenery-prompts.json): locatiekaart, banners, bronafmetingen en exacte scèneprompts.
- [painted-motion-companions-ac.json](painted-motion-companions-ac.json): Orren, Tessa, Varek en Korr, inclusief afgekeurde pogingen en Tessa’s transparantiecorrectie.
- [painted-motion-heroes-b.json](painted-motion-heroes-b.json): Stoneguard, Ashkin, Warden en Lightbearer.
- [painted-motion-heroes-a-prompts.json](art-provenance/painted-motion-heroes-a-prompts.json) en [painted-motion-companions-b-prompts.json](art-provenance/painted-motion-companions-b-prompts.json): de overige identiteitsgebonden prompts.
- [painted-motion-root.json](art-provenance/painted-motion-root.json), [painted-motion-corrections.json](art-provenance/painted-motion-corrections.json) en [arcanist-correction-prompt.json](art-provenance/arcanist-correction-prompt.json): aanvullende bron- en correctiegeschiedenis.
- De afzonderlijke `*-encoding.json`-bestanden in [art-provenance](art-provenance/) leggen de uiteindelijke bytes en formaat-/pixelcontroles vast.

## Behoud van de bestaande game.

Er zijn geen wijzigingen aan engine, gevechtsregels, RNG, AI-beslissingen, contentdata, saveschema, dialoogbomen, stemmen, checks of questlogica. Het manifest bevat geen gewijzigde bestanden onder `src/engine/` of `src/data/`. De bewegingssnelheid, CPU-snelheid, presentatiequeue, bestaande actievoortgang en bestaande impactmomenten blijven de invoer voor de nieuwe tekenlaag.

De gewone combat- en explorescreens zijn niet aangepast. De dialoogscreen krijgt alleen het decoratieve element en het bijwerken van de sprekerfiguur. Assetkeuze gebruikt identiteit en huidige map/speaker-informatie, niet naamherkenning, willekeur of het veranderen van characterdata. Er is geen nieuwe production debug-interface toegevoegd voor deze uitbreiding.

## Browserbeoordeling en praktische grenzen.

De hoofdtaak heeft in de beheerde browser de volgende concrete controles uitgevoerd:

| Controle | Waarneming |
| --- | --- |
| Desktopdialoog met Aunra | Eigen figuur en passend locatiebeeld zichtbaar met de bestaande leesbare spreektekst. |
| Desktopdialoog met Cole | De voorheen alleen sprekende NPC kan haar nieuwe lichaam in de banner tonen. |
| Desktopdialoog met Severin | Zijn eigen figuur en transparante projectievorm zijn zichtbaar. |
| Telefoonfixture, 393 × 852 CSS-pixels | De iframeviewport wordt werkelijk op deze maat ingesteld; de dialoog past zijn mediaqueries toe. |
| Landscapefixture, 852 × 393 CSS-pixels | De korte viewport gebruikt de lagere banner en de bestaande scrollbare dialoog. |
| Lange tekst, 150% tekstgrootte | De onderste keuze kon in de telefoon- en landscapecontrole worden bereikt en aangeklikt. |
| Echte game, Full-verplaatsing | Geschilderde loopintegratie is tijdens daadwerkelijk lopen in de game waargenomen. |

De telefooncontrole gebruikt een iframe met een onafhankelijke, exact gemeten CSS-viewport. Zij bewijst responsive opmaak en bereikbaarheid van de keuze in die viewport. Zij emuleert geen Pixel 7, touchinvoer, apparaat-DPR of besturingssysteemvoorkeur. De officiële browsersmoke moet de echte deviceconfiguratie aanvullend controleren.

De bestaande preview toonde bovendien het probleem van dubbele silhouetten bij het mengen van volledige tekeningen. Dat is in de finale code vervangen door één scherpe pose per tekenmoment. De interactieve preview werd daarna extern overgenomen. De finale scherpe posewissel is vervolgens bevestigd met de werkelijk gerenderde frames uit de officiële CI-smoke: de ridder loopt met beide getekende rijen, Brakka doorloopt haar hameruithaal en Vaelis haar spreukhoudingen. Beide desktopgevechten eindigen en alle queues zijn leeg bij de overdracht. Deze CI-beelden zijn visueel bekeken; een volledig handmatig gespeeld gevecht in de finale interactieve preview wordt niet geclaimd.

De ontwikkelfixtures zijn bereikbaar via:

- `/tools/animation-review.html`: echte renderer, alle richtingen, beweging-/actievoortgang en metadata van de daadwerkelijk gebruikte afbeelding.
- `/tools/dialogue-review.html`: desktoppreview en alle scènes.
- `/tools/dialogue-review.html?viewport=phone&map=ashenford&speaker=a1a_cole&long=1&scale=1.5`: telefoon, lange tekst en 150%.
- `/tools/dialogue-review.html?viewport=landscape&map=valdros&speaker=a1v_severin&long=1&scale=1.5`: kort landschapsscherm.
- `?embed=1` op dezelfde dialoogfixture laat alleen de echte dialoogstage zien; de omringende controls en galerij verdwijnen.

De fixtures laden geen save en voeren geen stemmen, checks of questeffecten uit. De browsersmoke blijft nodig voor de daadwerkelijke gameplay, eventvolgorde en afronding.

## Volledige bestandslijst tegenover de opgehaalde main-basis.

Deze lijst is opgemaakt uit `git diff --name-status origin/main` plus `git ls-files --others --exclude-standard`, met `origin/main` gelijk aan `b88c8be0b9790581c9f1d087c83e4e407132b204`. Het overzicht neemt zichzelf mee. Er zijn **10 gewijzigde bestanden, 55 toegevoegde bestanden en 0 verwijderingen: 65 bestanden totaal**. Eerdere wijzigingen uit reeds gemergede versies vallen buiten dit manifest.

### Gewijzigd.

| Status | Bestand | Doel |
| --- | --- | --- |
| M | `HANDOFF.md` | Registratie en overdracht van R8, R9 en R10. |
| M | `src/ui/render/directionalMiniatures.ts` | Getekende pose selecteren en zichtbare Full-figuren voorbereiden; bestaande rig blijft beschikbaar. |
| M | `src/ui/render/miniatureAppearance.ts` | Twaalf expliciete NPC-identiteiten, drie atlaspagina’s en consistente varianten. |
| M | `src/ui/screens/dialogueView.ts` | Locatiebanner toevoegen en bij een nieuwe spreker bijwerken. |
| M | `src/visual-edition.css` | Leesbare, schaalbare dialoogbanner en responsive opmaak. |
| M | `tests/artAssets.test.ts` | Alle verpakte nieuwe bestanden en verwachte runtime-paden bewaken. |
| M | `tests/directionalMiniatures.test.ts` | Uitgebreid manifest en integratie met de bestaande renderer controleren. |
| M | `tests/miniatureAppearance.test.ts` | Nieuwe exacte manifestomvang en Caddocs echte alias vastleggen. |
| M | `tools/animation-review.html` | Echte renderer met richting, pose en daadwerkelijk getekende bronmetadata inspecteren. |
| M | `tools/smoke.cjs` | Bestaande browsersmoke uitbreiden met geschilderde beweging en dialoogcontroles. |

### Toegevoegd.

| Status | Bestand | Doel |
| --- | --- | --- |
| A | `docs/DIALOGUE_SCENERY.md` | Locatiekaart, bereik, laadgedrag en herkomst van de dialoogpresentatie. |
| A | `docs/LIVING_CHARACTERS_UPDATE.md` | Dit volledige reviewer-overzicht en exacte wijzigingsmanifest. |
| A | `docs/NPC_MINIATURES.md` | NPC-keuzes, exacte mapping, generatieprompts en pixelverificatie. |
| A | `docs/art-provenance/arcanist-correction-prompt.json` | Exacte correctieprompts en herkomst van geselecteerde artworkversies. |
| A | `docs/art-provenance/arcanist-encoding.json` | Bron-, formaat-, byte- en pixelverificatie voor deze definitieve afbeelding. |
| A | `docs/art-provenance/brakka-encoding.json` | Bron-, formaat-, byte- en pixelverificatie voor deze definitieve afbeelding. |
| A | `docs/art-provenance/ilyra-encoding.json` | Bron-, formaat-, byte- en pixelverificatie voor deze definitieve afbeelding. |
| A | `docs/art-provenance/kael-encoding.json` | Bron-, formaat-, byte- en pixelverificatie voor deze definitieve afbeelding. |
| A | `docs/art-provenance/knight-encoding.json` | Bron-, formaat-, byte- en pixelverificatie voor deze definitieve afbeelding. |
| A | `docs/art-provenance/nima-encoding.json` | Bron-, formaat-, byte- en pixelverificatie voor deze definitieve afbeelding. |
| A | `docs/art-provenance/painted-motion-companions-b-prompts.json` | Exacte generatieprompts en gebruikte identiteitsreferenties. |
| A | `docs/art-provenance/painted-motion-corrections.json` | Exacte correctieprompts en herkomst van geselecteerde artworkversies. |
| A | `docs/art-provenance/painted-motion-gutters.json` | Definitieve kalibratie van alle achttien atlassen: hashes, bronrechthoeken, baselines en pixeldekking. |
| A | `docs/art-provenance/painted-motion-heroes-a-prompts.json` | Exacte generatieprompts en gebruikte identiteitsreferenties. |
| A | `docs/art-provenance/painted-motion-root.json` | Herkomst, exacte prompts en geselecteerde artworkversies. |
| A | `docs/art-provenance/seris-encoding.json` | Bron-, formaat-, byte- en pixelverificatie voor deze definitieve afbeelding. |
| A | `docs/art-provenance/vaelis-encoding.json` | Bron-, formaat-, byte- en pixelverificatie voor deze definitieve afbeelding. |
| A | `docs/art-provenance/veilborn-encoding.json` | Bron-, formaat-, byte- en pixelverificatie voor deze definitieve afbeelding. |
| A | `docs/art-provenance/wayfarer-encoding.json` | Bron-, formaat-, byte- en pixelverificatie voor deze definitieve afbeelding. |
| A | `docs/dialogue-scenery-prompts.json` | Exacte prompts en brongegevens van de twee locatieatlassen. |
| A | `docs/painted-motion-companions-ac.json` | Prompts en verificatie van Orren, Tessa, Varek en Korr. |
| A | `docs/painted-motion-heroes-b.json` | Prompts en verificatie van Stoneguard, Ashkin, Warden en Lightbearer. |
| A | `public/art/animation/arcanist.webp` | Nieuw lossless WebP-animatieblad: acht richtingen en zes houdingen van deze identiteit. |
| A | `public/art/animation/ashkin.webp` | Nieuw lossless WebP-animatieblad: acht richtingen en zes houdingen van deze identiteit. |
| A | `public/art/animation/brakka.webp` | Nieuw lossless WebP-animatieblad: acht richtingen en zes houdingen van deze identiteit. |
| A | `public/art/animation/ilyra.webp` | Nieuw lossless WebP-animatieblad: acht richtingen en zes houdingen van deze identiteit. |
| A | `public/art/animation/kael.webp` | Nieuw lossless WebP-animatieblad: acht richtingen en zes houdingen van deze identiteit. |
| A | `public/art/animation/knight.webp` | Nieuw lossless WebP-animatieblad: acht richtingen en zes houdingen van deze identiteit. |
| A | `public/art/animation/korr.webp` | Nieuw lossless WebP-animatieblad: acht richtingen en zes houdingen van deze identiteit. |
| A | `public/art/animation/lightbearer.webp` | Nieuw lossless WebP-animatieblad: acht richtingen en zes houdingen van deze identiteit. |
| A | `public/art/animation/nima.webp` | Nieuw lossless WebP-animatieblad: acht richtingen en zes houdingen van deze identiteit. |
| A | `public/art/animation/orren.webp` | Nieuw lossless WebP-animatieblad: acht richtingen en zes houdingen van deze identiteit. |
| A | `public/art/animation/seris.webp` | Nieuw lossless WebP-animatieblad: acht richtingen en zes houdingen van deze identiteit. |
| A | `public/art/animation/stoneguard.webp` | Nieuw lossless WebP-animatieblad: acht richtingen en zes houdingen van deze identiteit. |
| A | `public/art/animation/tessa.webp` | Nieuw lossless WebP-animatieblad: acht richtingen en zes houdingen van deze identiteit. |
| A | `public/art/animation/vaelis.webp` | Nieuw lossless WebP-animatieblad: acht richtingen en zes houdingen van deze identiteit. |
| A | `public/art/animation/varek.webp` | Nieuw lossless WebP-animatieblad: acht richtingen en zes houdingen van deze identiteit. |
| A | `public/art/animation/veilborn.webp` | Nieuw lossless WebP-animatieblad: acht richtingen en zes houdingen van deze identiteit. |
| A | `public/art/animation/warden.webp` | Nieuw lossless WebP-animatieblad: acht richtingen en zes houdingen van deze identiteit. |
| A | `public/art/animation/wayfarer.webp` | Nieuw lossless WebP-animatieblad: acht richtingen en zes houdingen van deze identiteit. |
| A | `public/art/dialogue/locations-a.webp` | Nieuw geschilderd locatieatlasbestand voor dialoogbanners. |
| A | `public/art/dialogue/locations-b.webp` | Nieuw geschilderd locatieatlasbestand voor dialoogbanners. |
| A | `public/art/directional/npcs-a.webp` | Nieuw transparant NPC-blad: vier unieke personen met elk acht aanzichten. |
| A | `public/art/directional/npcs-b.webp` | Nieuw transparant NPC-blad: vier unieke personen met elk acht aanzichten. |
| A | `public/art/directional/npcs-c.webp` | Nieuw transparant NPC-blad: vier unieke personen met elk acht aanzichten. |
| A | `src/ui/dialogueScenery.ts` | Locatie- en NPC-presentatie via bestaande map- en speaker-ID’s. |
| A | `src/ui/render/paintedAnimation.ts` | Zuivere selectie van één loop-, aanvals- of spreukhouding. |
| A | `src/ui/render/paintedAnimationAtlas.ts` | Begrensde lazy loader, gedeelde schaal en tekenen van de gekozen pose. |
| A | `src/ui/render/paintedAnimationGutters.ts` | Veilige bronrechthoeken uit bestaande transparante goten afleiden. |
| A | `tests/dialogueScenery.test.ts` | Locaties, speaker-identiteiten, fallbacks en veilige afbeeldingsregio’s controleren. |
| A | `tests/npcMiniatures.test.ts` | Twaalf unieke NPC-lichamen, aliases en behoud van companion-/speleridentiteiten. |
| A | `tests/paintedAnimation.test.ts` | Posekeuze, richtingen, voortgang en animatie-instellingen controleren. |
| A | `tests/paintedAnimationAtlas.test.ts` | Laden, cache, bronrectangles, statebehoud en foutpaden controleren. |
| A | `tests/paintedAnimationGutters.test.ts` | Gatenkalibratie, pixeldekking en afwijzen van onveilige atlasgrenzen. |
| A | `tools/dialogue-review.html` | Echte dialoogstijl met desktop- en telefoon/landscape-iframe inspecteren. |

### Verwijderd.

Geen. Er hoeft voor deze update geen bestaand bron-, artwork- of savebestand te worden verwijderd.

## Finale lokale testresultaten.

De hoofdtaak heeft de volgende gates op de definitieve lokale implementatie uitgevoerd en bevestigd:

| Command | Resultaat |
| --- | --- |
| `npm ci` | Geslaagd; 45 packages geïnstalleerd. |
| `npx tsc --noEmit` | Geslaagd, exitcode 0. |
| `npm test` | 46 testbestanden geslaagd, 373 tests geslaagd; duur 46,36 seconden. |
| `npm run build` | Geslaagd, 112 modules; Vite-build 2,74 seconden. |
| `node tools/smoke.cjs` | Geprobeerd, exitcode 1 vóór browserstart: het vereiste Chromium-headless_shell-1234-executable ontbreekt in deze lokale omgeving. Er is bij deze poging geen browser gestart en er zijn geen lokale officiële smokechecks uitgevoerd. |

De build gaf de bestaande meldingen over gemengde dynamische/statische imports van `effects.ts` en `dom.ts`. Er zijn geen nieuwe test- of buildfouten gemeld. De geblokkeerde lokale smokeaanroep wordt niet als een geslaagde browsertest geteld. De beheerde previewcontroles hierboven zijn afzonderlijke waarnemingen; de officiële CI moet de volledige smoke op de uiteindelijke remote head uitvoeren. Vereisten blijven vastgelegd in [UPDATE_RULES.md](../UPDATE_RULES.md).

## Finale CI- en browserresultaten.

Exact gecontroleerde implementatie: `eb87e4cc6978bcbea17cc64a4ee0ef6e4e12fe1d`. De remote bestandstree is byte voor byte gelijk aan de lokaal geteste implementatie. Nieuwste main is opnieuw opgehaald en bleef `b88c8be0b9790581c9f1d087c83e4e407132b204`.

| Run | Resultaat |
| --- | --- |
| [Push-CI 49407533883](https://github.com/davyschroeder/CoE/actions/runs/49407533883) | Groen: installatie, TypeScript, 46 bestanden / 373 tests, build en 67/67 browserchecks. |
| [PR-CI 49407725780](https://github.com/davyschroeder/CoE/actions/runs/49407725780) | Groen: dezelfde gates; 46 bestanden / 373 tests en 67/67 browserchecks. |

Beide logs eindigen met `All smoke checks passed`. Het [smoke-shots-artifact van de push-run](https://github.com/davyschroeder/CoE/actions/runs/49407533883/artifacts/16816497514) bevat 39 bewijsbestanden. Het gedownloade ZIP is geverifieerd met SHA-256 `0ccac2f76968e6ce9f7b856c0a2959de4dd2fcc9ee632a0c9609641e63112b3b`. GitHub bewaart dit artifact volgens de bestaande CI-instelling veertien dagen.

Visueel beoordeeld: desktopverkenning, gevechtsbord, Hollowmere-gesprek, telefoon-Ashenford met Cole en bereikbare laatste keuze, en drie strips van daadwerkelijk getekende lichaamsframes. De strips bevatten geen achtergrond, camera, licht of grondschaduw. Ze tonen een vaste voetoorsprong en dezelfde kijkrichting, waardoor alleen echt veranderde lichaamspixels het bewegingsbewijs vormen.

| Bewijs uit push-CI | Waargenomen resultaat |
| --- | --- |
| `1600x900-motion-walk-normal` | 3.560 veranderde lichaamspixels; echte bron `knight.webp`, rijen 0 én 1. |
| `1600x900-motion-combat-normal` | Vaelis cast, 3.934 veranderde lichaamspixels; rijen 4 → 5. |
| `1280x720-motion-combat-normal` | Brakka attack, 4.442 veranderde lichaamspixels; rijen 2 → 3. |
| Reduced en Subtle walking | Rustige maar zichtbare beweging: respectievelijk 2.549 en 2.470 veranderde pixels; geen onterecht geclaimde geschilderde actierijen. |
| Combat en Instant | Twee normale gevechten eindigen in victory; laatste actie en val klaar vóór overdracht. Instant eindigt zonder lopende presentatie of wachtrijen. |
| Echte telefoondialoog | Cole heeft `npc-cole`, geladen atlas en bestaand portret; correct Ashenford-decor. Scroll van 0 naar 23 px maakt de laatste keuze bereikbaar binnen het paneel. |

De behouden checks bevestigen ook autosave, Continue na herladen, vier partyportretten, bereikbare knoppen, afwezigheid van console-/netwerkfouten en de melding bij geblokkeerde opslag. Geen bestaande check of grenswaarde is verwijderd of verlaagd.

Praktische grenzen: geen fysieke telefoon, Safari of volledige handmatige Act I-playthrough getest. Zes geschilderde sleutelhoudingen per richting zijn geen volledige filmische spritecyclus. Andere bodies behouden hun bestaande rig. Ook deze uiteindelijke documentatie-/handoffcommit moet groen zijn voordat de PR klaar voor review wordt gemarkeerd; de actuele status staat in [PR #4](https://github.com/davyschroeder/CoE/pull/4) en [HANDOFF.md](../HANDOFF.md).

