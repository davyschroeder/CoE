# Geschilderde gespreksscènes.

## Wat verandert.

Gesprekken hebben een compacte panoramastrook van hun huidige locatie. Negen afzonderlijk geschilderde scènes staan in twee lokale atlasbestanden. Het tekstvlak en de keuzes houden hun donkere achtergrond en de bestaande begrensde scrollcontainer. De strook is 108–146 px hoog op desktop, 92 px op telefoon en 64 px bij een kort landschapsscherm. Onbekende locaties en reizen gebruiken een rustige donkere gradient met Elyndra als neutrale aanduiding; er wordt geen toekomstige locatie geraden.

Voor twaalf nieuwe, bij naam bekende NPC-figuren verschijnt bovendien hun volledige geschilderde lichaam rechts in de strook. De spreker bepaalt dit via dezelfde expliciete identiteitstoewijzing als het speelbord. De figuur wisselt mee wanneer een gespreksnode een andere spreker krijgt. Narrator, speler, companions en andere NPC's krijgen geen willekeurige vervangende figuur. De bestaande kleine portretten blijven hetzelfde. Severin behoudt zijn doorzichtige projectievorm. Ook Cole, Greaves, Severin, Annet en Ressa, die geen eigen bordobject hebben, kunnen zo tijdens hun gesprekken een herkenbaar lichaam tonen.

De UI blijft Engels. Verhaal, dialoguebomen, sessies, typewriter, narratie, stemmen, dobbelworpen, signals, saves en RNG zijn niet veranderd. De bestaande opbouw van `dialogueView.ts` krijgt alleen het decoratieve element en de sprekerupdate toegevoegd.

## Exacte locatiekaart.

| Map-ID | Locatie | Atlas | Cel, vanaf nul |
| --- | --- | --- | --- |
| hollowmere | Hollowmere | locations-a.webp | 0 |
| inn | The Lantern & Lamb | locations-a.webp | 1 |
| cathedral | Cathedral of Saint Orlen | locations-a.webp | 2 |
| undercroft | The Undercroft of Saint Orlen | locations-a.webp | 3 |
| woods | The Whispering Woods | locations-a.webp | 4 |
| ashenford | Ashenford | locations-a.webp | 5 |
| vault | The Anchor Vault | locations-b.webp | 0 |
| valdros | The Ruins of Valdros | locations-b.webp | 1 |
| valdros_dome | The Senate Dome of Valdros | locations-b.webp | 2 |

Atlas A heeft twee kolommen en drie rijen. Atlas B heeft één kolom en drie rijen. Runtime-SVG-viewBoxen selecteren de juiste scène en behouden de verhoudingen; een inset van drie bronpixels houdt geschilderde celnaden buiten beeld. Er zijn geen apart uitgesneden of uitgerekte kopieën. Het zijn atmosferische locatiebeelden, geen kaartplattegronden of varianten voor alle veranderlijke quest- en lichttoestanden.

De NPC-laag hergebruikt de drie nieuwe transparante `directional/npcs-a.webp`, `npcs-b.webp` en `npcs-c.webp` uit de NPC-update. De volledige voorwaartse cel wordt tijdens het tekenen begrensd door een geneste SVG; letterboxing laat daardoor geen buurcel verschijnen. Er wordt geen extra personage-afbeelding bewaard.

## Herkomst en formaat.

Beide originele schilderijen zijn op 14 december 2026 gemaakt met de ingebouwde `image_gen.imagegen`, zonder referentieafbeeldingen en zonder transparante achtergrond. De volledige prompts staan in `dialogue-scenery-prompts.json`. De enige bestandsbewerking was lossless WebP-encoding met `method=6, exact=true`. Een pixelvergelijking bevestigde dat alle gedecodeerde RGBA-pixels en afmetingen gelijk zijn aan de gegenereerde PNG; geen resize, crop of overschildering.

| Asset | Afmetingen | Bytes | SHA-256 |
| --- | --- | ---: | --- |
| public/art/dialogue/locations-a.webp | 1536 × 1024 | 2.526.144 | ed6500fa2421fb96d3595a5793f922ffd8829f9eb3bacb21a7fddf6d2331c782 |
| public/art/dialogue/locations-b.webp | 1024 × 1536 | 2.112.092 | f93c43253b08e5ad45da53bcae1de643d28d41445ecc9020c987d58b0f6c2da0 |

Samen 4.638.236 bytes, ongeveer 4,42 MiB. De PNG-bronnen hebben respectievelijk SHA-256 `4383d653d42cc499dbb703cdbcfcba7505143f9eef9c4f9c2c2fc5fefd0f57b2` en `82af1a02b42a9006615753a9b96b0997965aba082fa19767520594f75c9cc309`. Hun oorspronkelijke namen zijn `exec-e457e14f-ca42-4a5a-96f4-ace516f92ee9.png` en `exec-fff3209e-31b3-43cd-aeed-66a823a87534.png`.

De browser vraagt de locatieatlas pas op wanneer het eerste bijpassende gesprek opent. Hetzelfde decoratieve element wordt binnen dat gesprek hergebruikt. Er zijn maximaal twee locatie-URL's en drie gedeelde NPC-atlas-URL's, geen eigen imagecache, timers of animatielus. Assets gebruiken `import.meta.env.BASE_URL`, zodat een publicatie onder een subpad blijft werken. Bij een mislukte afbeeldingsaanvraag blijven de rustige gradient en het locatielabel zichtbaar; keuzes en tekst werken door.

## Controle.

`npx tsc --noEmit` is na deze toevoegingen geslaagd. `npx vitest run tests/dialogueScenery.test.ts tests/visuals.test.ts` slaagde met twaalf tests in twee bestanden. De zeven nieuwe tests controleren alle actuele map-ID's en namen, unieke scènecellen, verpakte bestanden, begrensde bronrechthoeken, veilige onbekende IDs, ongewijzigde content/RNG, alle twaalf nieuwe NPC-identiteiten, Caddocs alias en Severins alpha.

`tools/dialogue-review.html` toont de echte decoratieve componenten, alle negen scènes, alle twaalf nieuwe figuren, een veilige fallback, lange tekst en keuzes, en 125%/150% tekstgrootte. De voorbeelden voeren geen gesprek, stem of dobbelworp uit en lezen geen save. Browsercontrole en volledige build/smoke gebeuren bij integratie; deze deelupdate claimt geen aparte browsercontrole. Controleer in die integratie zowel desktop als telefoon, korte landschapshoogte, de onderste keuze bij lange tekst, een wisselende spreker, foutieve image-URL en echte gesprekken met stemmen/skillchecks.
