# Nieuwe unieke NPC-figuren.

De twaalf figuren zijn gegenereerd, visueel beoordeeld, lossless geconverteerd en via vaste NPC-ID’s aangesloten. De gerichte mappingtests slagen; de volledige integratie- en browsercontrole wordt afzonderlijk door de hoofdtaak vastgelegd.

## Atlascontract.

Drie nieuwe transparante bladen, ieder met vier figuren en acht kijkrichtingen: S, SW, W, NW, N, NE, E, SE. De bestaande veertig figuren, HUD-portretten en spelerkeuzes blijven gelijk. De nieuwe tekeningen komen van de ingebouwde imagegen-tool. WebP is uitsluitend een lossless formaatconversie; er worden geen pixels bijgetekend, uitgesneden of achtergronden verwijderd.

## Gebruikte referenties.

- public/art/npc-portraits-a.webp: bestaande gezichten en kleurpaletten.
- public/art/npc-portraits-b.webp: bestaande gezichten en kleurpaletten.
- public/art/directional/civilians-b.webp: schilderstijl en atlasindeling.
- src/data/act1/ashenford.ts, src/data/act1/woods.ts en src/data/act1/valdros.ts: namen, kleding, leeftijden, bouw en rollen.

De bestaande HUD-portretten zijn deels gedeelde portretten. Waar die een globale sfeer geven en de verhaaltekst expliciet een ander lichaam beschrijft, bepaalt de canon het lichaam: onder meer Dunla’s kleine, stevige halflingbouw en Aunra’s zeer hoge leeftijd.

## Exacte generatieprompts.

De prompts blijven in de oorspronkelijke Engelse uitvoertaal staan, zodat de generatie reproduceerbaar beschreven is.

### npcs-a.

```text
Use case: stylized-concept.
Asset type: production 8-direction full-body NPC sprite atlas for the isometric dark-fantasy browser RPG Chronicles of Aether.
Create one wide 2:1 transparent RGBA image, ideally 3072x1536. EXACT regular grid of 8 equal-width columns and 4 equal-height rows, 32 isolated full-body figures total, one person per row shown from eight different directions. No labels or visible grid. Every cell is a square. All figures fit fully inside their own cell with clear transparent padding on every edge; no weapons, hair, cloth or props cross a cell boundary. Feet share a level baseline at 90% of cell height. Each adult occupies about 76% of cell height, centrally placed. Preserve consistent scale and exact identity across all eight views of each row. Same neutral standing pose, same outfit and objects, one coherent physical person rotated, not eight different people.
Camera is fixed slightly elevated isometric game camera, looking down about 25 degrees. The eight columns, from left to right, are EXACTLY: 1 SOUTH/front facing viewer; 2 SOUTHWEST/front-left three-quarter facing lower-left screen; 3 WEST/left profile; 4 NORTHWEST/back-left three-quarter; 5 NORTH/back facing away; 6 NORTHEAST/back-right three-quarter; 7 EAST/right profile; 8 SOUTHEAST/front-right three-quarter. Back views must visibly show the back of the head and clothing, never a face. Left/right profiles must really face in opposite directions. Do not mirror held objects onto the wrong hand.
Style: elegant premium hand-painted fantasy game miniatures, realistic human anatomy and readable expressive faces, fine fabric/leather/metal materials, restrained warm highlights and dark cool shadows, coherent with the reference board art. Full bodies with clearly connected limbs and natural feet; compact equipment and calm grounded stance, no action trails. Clear silhouettes read well at small game size.
References: the two portrait images supply ONLY face, hair and palette cues, not their UI frames, scenery or bust crops. The directional civilians sheet supplies ONLY miniature rendering style and the eight-view layout. New standalone bodies must follow the named-row descriptions below. Render no text.
Transparency constraints: genuine alpha=0 empty background. NO colored background, black background, white background, checkerboard, circles, token discs, round bases, pedestals, ground patches, cast shadows beneath feet, halos, vignettes or ambient particles. No border and no scenery. Only the bodies, worn clothes and held equipment.

Sheet npcs-a. The four rows are:
ROW 1, Sergeant Mabry Cole: a weathered adult woman with dark brown hair tied low and a stern watchful face, matching the dark-haired outrider in the TOP row FOURTH portrait of reference image 2. A practical slate-blue/iron-grey long garrison coat over brown leather, muted burgundy scarf, sturdy dark trousers and boots, no helmet. North Gate toll sergeant: holds a small dark writing slate against her torso with one hand and a piece of white chalk in the other, leather belt pouch. Controlled practical silhouette, not a knight or mage.
ROW 2, Oswin Greaves: a polite middle-aged man with wavy dark brown hair, a short neat moustache and goatee, matching the TOP row THIRD portrait of reference image 1. Restrained tailored charcoal-grey coat over a muted burgundy vest, narrow gold trim, cream shirt, dark trousers and polished ankle boots. His character-defining object is a large closed brown leather ledger held vertically against his ribs with both arms. Slender upright official, no crown, sword, fur cape or grand royal robes.
ROW 3, Ottoline Brisk: a quick, clever adult woman with curly copper-red hair in a loose pinned-up style, freckles, expressive smile, small brass goggles resting on her head, matching the BOTTOM row FOURTH portrait of reference image 2. Fitted teal blouse, short worn brown leather work apron, dark green practical trousers and boots. A diagonal bandolier of a dozen tiny corked purple and green glass tincture bottles, compact belt satchel. One small bottle held close to chest in the right hand, other hand at waist. Normal adult human-like stature with fine pointed ears from the portrait. No glowing clouds.
ROW 4, Matron Dilys Harrow: a sturdy, kindly middle-aged woman with softly curled brown hair and a burgundy kerchief, matching the TOP row SECOND portrait of reference image 1. Rolled cream blouse sleeves, brown fitted bodice, a full muted rust-brown ankle-length skirt and a large flour-dusted linen apron. Flour on forearms and elbows, practical low boots. Holds a folded kitchen cloth in both hands near her waist. Warm authoritative inn-matron face, broad grounded build. No tankard, crown, weapon or magical ornament.
```

### npcs-b.

```text
Use case: stylized-concept.
Asset type: production 8-direction full-body NPC sprite atlas for the isometric dark-fantasy browser RPG Chronicles of Aether.
Create one wide 2:1 transparent RGBA image, ideally 3072x1536. EXACT regular grid of 8 equal-width columns and 4 equal-height rows, 32 isolated full-body figures total, one person per row shown from eight different directions. No labels or visible grid. Every cell is a square. All figures fit fully inside their own cell with clear transparent padding on every edge; no weapons, hair, cloth or props cross a cell boundary. Feet share a level baseline at 90% of cell height. Each adult occupies about 76% of cell height, centrally placed. Preserve consistent scale and exact identity across all eight views of each row. Same neutral standing pose, same outfit and objects, one coherent physical person rotated, not eight different people.
Camera is fixed slightly elevated isometric game camera, looking down about 25 degrees. The eight columns, from left to right, are EXACTLY: 1 SOUTH/front facing viewer; 2 SOUTHWEST/front-left three-quarter facing lower-left screen; 3 WEST/left profile; 4 NORTHWEST/back-left three-quarter; 5 NORTH/back facing away; 6 NORTHEAST/back-right three-quarter; 7 EAST/right profile; 8 SOUTHEAST/front-right three-quarter. Back views must visibly show the back of the head and clothing, never a face. Left/right profiles must really face in opposite directions. Do not mirror held objects onto the wrong hand.
Style: elegant premium hand-painted fantasy game miniatures, realistic human anatomy and readable expressive faces, fine fabric/leather/metal materials, restrained warm highlights and dark cool shadows, coherent with the reference board art. Full bodies with clearly connected limbs and natural feet; compact equipment and calm grounded stance, no action trails. Clear silhouettes read well at small game size.
References: the two portrait images supply ONLY face, hair and palette cues, not their UI frames, scenery or bust crops. The directional civilians sheet supplies ONLY miniature rendering style and the eight-view layout. New standalone bodies must follow the named-row descriptions below. Render no text.
Transparency constraints: genuine alpha=0 empty background. NO colored background, black background, white background, checkerboard, circles, token discs, round bases, pedestals, ground patches, cast shadows beneath feet, halos, vignettes or ambient particles. No border and no scenery. Only the bodies, worn clothes and held equipment.

Sheet npcs-b. The four rows are:
ROW 1, Aunra Vell: an ancient female elf, long silver-white hair, pointed ears, deeply lined bark-grain skin and calm green-gold eyes. Preserve the recognizable pale face, white hair, leafy greens and twig crown of the TOP row FIFTH portrait of reference image 2, but visibly ancient. Layered dark green leaf-woven shawl and long moss-green skirt, a small living fern growing out of the shawl, fine branch-and-leaf crown close to the head, old leather boots barely below the hem. One plain slender rowan walking staff in the right hand, entirely within the cell. Patient, upright elderly posture, no floating particles.
ROW 2, Caddoc Briar: a once-big older man now lean and sinewy like a winter oak, a long grey-white beard braided with blackthorn and long pale hair. Use the aged bearded face and woodland green palette of the BOTTOM row THIRD portrait of reference image 1; keep human-sized ears. A living crown of compact thorny bramble rooted close around his scalp, coarse dark olive and bark-brown layered woodland robes, bound leather forearm wraps, a narrow vine belt and tough dark boots. Hands visible at his sides, no giant staff or spreading branches. Grave, fierce expression. Connected realistic arms and legs, not a tree creature.
ROW 3, Dunla Reedwhistle: a stout, short adult halfling quartermaster, round cheeks, curly copper-red hair in a bun, freckles, brass goggles on her head and the warm smile of the BOTTOM row FOURTH portrait of reference image 2. Short broad proportions with a visibly round belly and short legs; she occupies about 60% of the cell height while sharing the same foot baseline as the adults. Leaf-green apron over a cream blouse and a moss-brown knee-length skirt, sturdy low boots. Two compact herb bundles and a small seed pouch at her belt, a small wooden tray of sorted dried herbs held at waist height. No magical bottles or glow: emphasize her practical herb-sorting work and halfling build.
ROW 4, Agna Fell: an older broad, barrel-built human woman, grey hair in a firm low bun, wire spectacles and a stern caring weathered face matching the BOTTOM row SECOND portrait of reference image 2. Forewoman's practical charcoal-green wool coat, tan work shirt, dark earth-brown skirt split for walking, heavy leather boots. A vivid length of red wool cord wound tightly around her left hand, compact coil of matching red cord hanging from belt, work gloves tucked into belt. Her coat sleeves rolled to reveal powerful forearms. No royal jewelry or ornate scholar robe.
```

### npcs-c.

```text
Use case: stylized-concept.
Asset type: production 8-direction full-body NPC sprite atlas for the isometric dark-fantasy browser RPG Chronicles of Aether.
Create one wide 2:1 transparent RGBA image, ideally 3072x1536. EXACT regular grid of 8 equal-width columns and 4 equal-height rows, 32 isolated full-body figures total, one person per row shown from eight different directions. No labels or visible grid. Every cell is a square. All figures fit fully inside their own cell with clear transparent padding on every edge; no weapons, hair, cloth or props cross a cell boundary. Feet share a level baseline at 90% of cell height. Each adult occupies about 76% of cell height, centrally placed. Preserve consistent scale and exact identity across all eight views of each row. Same neutral standing pose, same outfit and objects, one coherent physical person rotated, not eight different people.
Camera is fixed slightly elevated isometric game camera, looking down about 25 degrees. The eight columns, from left to right, are EXACTLY: 1 SOUTH/front facing viewer; 2 SOUTHWEST/front-left three-quarter facing lower-left screen; 3 WEST/left profile; 4 NORTHWEST/back-left three-quarter; 5 NORTH/back facing away; 6 NORTHEAST/back-right three-quarter; 7 EAST/right profile; 8 SOUTHEAST/front-right three-quarter. Back views must visibly show the back of the head and clothing, never a face. Left/right profiles must really face in opposite directions. Do not mirror held objects onto the wrong hand.
Style: elegant premium hand-painted fantasy game miniatures, realistic human anatomy and readable expressive faces, fine fabric/leather/metal materials, restrained warm highlights and dark cool shadows, coherent with the reference board art. Full bodies with clearly connected limbs and natural feet; compact equipment and calm grounded stance, no action trails. Clear silhouettes read well at small game size.
References: the two portrait images supply ONLY face, hair and palette cues, not their UI frames, scenery or bust crops. The directional civilians sheet supplies ONLY miniature rendering style and the eight-view layout. New standalone bodies must follow the named-row descriptions below. Render no text.
Transparency constraints: genuine alpha=0 empty background. NO colored background, black background, white background, checkerboard, circles, token discs, round bases, pedestals, ground patches, cast shadows beneath feet, halos, vignettes or ambient particles. No border and no scenery. Only the bodies, worn clothes and held equipment.

Sheet npcs-c. The four rows are:
ROW 1, Archon Severin Cael: a lean mature human man with silver-templed swept-back hair, an elegant neatly trimmed silver beard, tired clear eyes and a calm unreadable expression. Preserve the pale silver-haired, purple-and-gold identity of the TOP row FIRST portrait of reference image 1, translated into a restrained statesman's bearing. Long tailored dark plum and charcoal Conclave robe-coat with fine antique gold line trim, high collar, slim belt, dark boots. A small simple silver-purple lodestone held quietly in his right hand at waist, left hand resting behind his back. No tall staff, oversized beard, hat, crown, particle halo or projection platform.
ROW 2, High Seeker Dorran Vex: a big broad calm middle-aged human man, square face and cropped greying dark hair, severe but composed. Charcoal-grey plate armor under a heavy grey long robe open at the front; dark articulated gauntlets and metal boots, a compact angular grey metal collar and a lowered/open dark visor so his calm face is visible. Retain the dark grey/purple armored silhouette of the BOTTOM row THIRD portrait of reference image 2, but no crystal spikes. One small lodestone grasped in each fist beside his hips, each with a restrained faint violet center, no light rays or effects. Massive disciplined enforcer, not a skeleton, monster or hooded cultist.
ROW 3, Widow Annet Corran: an older working human woman with grey hair tightly pinned back, weathered face, red chapped hands and the quiet grey-haired dignity of the BOTTOM row SECOND portrait of reference image 2. Worn warm-grey wool shawl crossed over a faded blue-grey homespun dress, a patched brown apron and mud-worn leather boots. Both red hands hold a small tightly tied cloth bundle at the waist, the remaining possessions of a refugee. Upright, resolute, finished with fear. No glasses, jewels, magic or noble finery.
ROW 4, Warden-Captain Ressa Hollin: a hard-faced adult human woman with dark hair in a tight braid, a visible old scar through one eyebrow, matching the dark-haired scarred outrider in the TOP row FOURTH portrait of reference image 2. Practical Conclave cavalry breastplate and leather bracers under a short desaturated midnight-blue riding cloak, muted wine scarf, split grey riding coat, fitted dark trousers and high sturdy riding boots. One compact sheathed cavalry sword at left hip, a small silver-purple lodestone tethered to a leather belt loop. Standing on foot, reins folded in right hand, alert experienced officer. No horse, no shield or spear, no helmet hiding her face.
```


## Definitieve koppelingen.

| Blad | Rij vanaf nul | NPC | ID | Lichaam-ID |
| --- | ---: | --- | --- | --- |
| npcs-a | 0 | Sergeant Mabry Cole | a1a_cole | npc-cole |
| npcs-a | 1 | Oswin Greaves | a1a_greaves | npc-greaves |
| npcs-a | 2 | Ottoline Brisk | a1a_brisk | npc-brisk |
| npcs-a | 3 | Matron Dilys Harrow | a1a_harrow | npc-harrow |
| npcs-b | 0 | Aunra Vell | a1w_aunra | npc-aunra |
| npcs-b | 1 | Caddoc Briar | a1w_caddoc | npc-caddoc |
| npcs-b | 2 | Dunla Reedwhistle | a1w_dunla | npc-dunla |
| npcs-b | 3 | Agna Fell | a1w_agna | npc-agna |
| npcs-c | 0 | Archon Severin Cael | a1v_severin | npc-severin |
| npcs-c | 1 | High Seeker Dorran Vex | a1v_vex | npc-vex |
| npcs-c | 2 | Widow Annet Corran | a1v_refugee | npc-annet |
| npcs-c | 3 | Warden-Captain Ressa Hollin | a1v_rider | npc-ressa |

Caddoc at the Stone, ID a1w_breaking, gebruikt dezelfde Caddoc. De vijandtemplates a1w_caddoc_foe en a1v_high_seeker behouden respectievelijk Caddoc en Vex. Severin verschijnt als de canonieke projectie via een presentatievariant met hover en alpha 0,65; zijn opgeslagen basisafbeelding is ongewijzigd. Bestaande echo’s, companions en alle zestien spelerportretkeuzes behouden hun eigen identiteit.

## Gebruik en bereik.

De drie pagina’s staan achter de oorspronkelijke tien pagina’s. De eerste veertig lichamen veranderen niet van pagina of rij. Het manifest telt nu 52 lichamen op dertien bladen. Iedere nieuwe atlas heeft acht echte getekende aanzichten van vier personen; dit zijn neutrale houdingen, geen losse loop- of aanvalsframes.

Zes geselecteerde personen hebben bestaande NPC-bordplaatsingen: Harrow, Brisk, Aunra, Caddoc, Dunla en Agna. Caddoc en Vex hebben tevens vijandtemplates. Cole, Greaves, Severin, Annet en Ressa zijn momenteel uitsluitend verhaalsprekers zonder een eigen vaste NPC-plaatsing. Hun nieuwe figuren worden daarom ook via de nieuwe dialoogpresentatie ontsloten. Deze wijziging voegt geen kaartobjecten, quests, botsing of spelregels toe.

## Bestanden en pixelverificatie.

Alle drie de bestanden zijn 1774×887 pixels, RGBA met echte transparantie. Een cel meet exact 221,75×221,75 pixels; de bestaande renderer ondersteunt deze fractionele bronafmetingen. Iedere cel bevat één figuur. De bladen tonen vooraanzicht, profielen, achteraanzicht en de vier diagonale richtingen.

De omzetting gebruikte Pillow WebP met lossless=True, exact=True en method=6. Na decoderen zijn afmetingen en iedere RGBA-byte vergeleken met de oorspronkelijke PNG. Er zijn geen pixels getekend, verplaatst, geschaald, uitgeknipt of weggepoetst. De PNG-bronnen blijven buiten de gamebundel zodat er geen dubbele download ontstaat.

| Bestand onder public/art/directional | PNG-bronbytes | WebP-bytes | RGBA exact gelijk |
| --- | ---: | ---: | --- |
| npcs-a.webp | 1845904 | 1112808 | Ja |
| npcs-b.webp | 2184473 | 1414464 | Ja |
| npcs-c.webp | 1691069 | 1102458 | Ja |

Totaal WebP: 3629730 bytes.

De generatie bevat enkele zeer zwak zichtbare kleurresten buiten de figuren. De opvallende rode/gele weergave in de bestandsviewer is geen ondoorzichtige achtergrond: gecontroleerde voorbeelden hebben alpha 1/255, en npcs-a bevat geen rode pixels met alpha boven 20/255. De oorspronkelijke alpha is behouden. Alle cellen blijven bij alpha boven 20 binnen hun cel; vier Greaves-aanzichten hebben bovenaan één pixel marge. De daadwerkelijke renderer gebruikt een halve pixel inset.

### Herkomst en hashes.

- npcs-a.webp. Bron: /workspace/scratch/86df857ea250/generated_images/exec-6403bf98-0059-4858-a074-45a829ae8548.png. Lokale bronkopie: /workspace/scratch/86df857ea250/living_characters_npc_sources/npcs-a.png. PNG-SHA256: ad7c6cefb898c0699aaea85b185e7e67b0cf364e79db063a5022c25dc665dcb2. WebP-SHA256: 622c989af4b2383ac94b7940ea0b046ddd8b3ae750381ab154d49b178725fbea. Gedecodeerde RGBA-SHA256: 3c3e432106ea7cf3d31c00c0c27c210ef0858ee389ca8f933a72167ab2c8fa76.
- npcs-b.webp. Bron: /workspace/scratch/86df857ea250/generated_images/exec-e8ceb1dc-0499-432a-bf7e-56d9eea268f5.png. Lokale bronkopie: /workspace/scratch/86df857ea250/living_characters_npc_sources/npcs-b.png. PNG-SHA256: 5fb8b100ac6cb794ac7409d86de9d16dc26fcf6ccfdf484d2cdef14e314b60c9. WebP-SHA256: b40473868904493767b5d0d5d257fb333a4ab32041839dbf62a829531a6b5c22. Gedecodeerde RGBA-SHA256: fe85d229cf85d99eaf72ea3cf78f7378d613a397f869f134d41df7bd03653b1d.
- npcs-c.webp. Bron: /workspace/scratch/86df857ea250/generated_images/exec-7c7e5ccb-6fbf-4cd4-98da-8d5aed0b7349.png. Lokale bronkopie: /workspace/scratch/86df857ea250/living_characters_npc_sources/npcs-c.png. PNG-SHA256: c0741f87724997c5e658864d66a6b0c94bdb5f26c2b8dc40132bb32ab43346f8. WebP-SHA256: a0e4da364c8229b3fb6728349143361ce6aae80782b362982baafb23c93ed9d6. Gedecodeerde RGBA-SHA256: 26a6117eac3e12555abe7ee2d9e6991d7239621a658ba912e9155ab345590038.

## Gerichte controles.

Uitgevoerd: npx vitest run tests/miniatureAppearance.test.ts tests/npcMiniatures.test.ts. Resultaat: twee testbestanden, 27 tests geslaagd. De nieuwe tests controleren twaalf onderling unieke named bodies, geen hergebruik van companion- of speleridentiteiten, de drie volledige verpakte pagina’s, behoud van de eerste tien pagina’s, Caddocs tweede plaatsing, beide named vijandvormen, Dunla’s kleine presentatieformaat en Severins transparante projectie. De bestaande uitgebreide ID-/save-/RNG-tests blijven aanwezig. Alleen de verwachte manifestomvang en de eerder generieke Caddoc-alias zijn aan de nieuwe werkelijke assets aangepast.
