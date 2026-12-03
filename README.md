# Ring-Anprobe AR 💍

Ringe virtuell am eigenen Finger anprobieren, auf dem Handy oder Tablet und direkt im Browser. Man braucht keine App-Installation und keinen Server, und das Kamerabild verlässt das Gerät nicht.

**Phase 1 – Prototyp:** Handerkennung, 3D-Ring am Finger, Metallwechsel, Fingerauswahl und Foto zum Teilen.

| Handy | Tablet |
|---|---|
| ![Handy](docs/screenshot-handy.png) | ![Tablet](docs/screenshot-tablet.png) |

*(Screenshots im Demo-Modus mit simulierter Hand)*

---

## Funktionen

- **Live-Anprobe** über die Kamera (Rück- oder Frontkamera, umschaltbar)
- **3 Ringe:** „Martin 1“ (CAD-Modell aus Rhino) sowie zwei im Code erzeugte Demo-Ringe (Solitär, Ehering)
- **Metalle:** Gelbgold, Weißgold, Roségold, Platin
- **Fingerauswahl:** Zeige-, Mittel-, Ring- oder kleiner Finger
- **Passform-Regler** zur Feinjustierung der Größe
- **Foto** mit Schriftzug des Juweliers, speichern oder teilen
- **Realistische Darstellung:** Spiegelungen per Umgebungslicht, Diamant-Facetten mit Farbspiel, die Ringrückseite wird vom Finger verdeckt, die Belichtung passt sich an das Kamerabild an
- **Einklappbares Bedienfeld** für ein großes Kamerabild und **Home-Button** zurück zur Startseite
- **Automatischer Wechsel auf CPU-Erkennung**, wenn die GPU-Erkennung fehlschlägt oder nach 8 s noch keine Hand gefunden hat. Eine Statuszeile im Hinweis zeigt Erkennungsart, Bildrate und Kameraauflösung.
- **Demo-Modus ohne Kamera** zum Vorführen am PC

## Schnellstart: auf GitHub Pages veröffentlichen

1. Auf GitHub ein neues Repository anlegen, hier `juwelierFrank_AR`.
2. Den Inhalt dieses Ordners hochladen (per Web-Upload „Add file → Upload files“ oder mit git):
   ```bash
   git init
   git add .
   git commit -m "Phase 1: AR-Ring-Anprobe Prototyp"
   git branch -M main
   git remote add origin https://github.com/mitterer3d-ui/juwelierFrank_AR.git
   git push -u origin main
   ```
3. Im Repository unter **Settings → Pages** bei *Source* „Deploy from a branch“ wählen, dann Branch `main` und Ordner `/ (root)` einstellen und speichern.
4. Nach ca. 1 Minute läuft die App unter `https://mitterer3d-ui.github.io/juwelierFrank_AR/`.

Die Adresse am Handy öffnen (oder als QR-Code ins Schaufenster stellen) und auf **„Anprobe starten“** tippen. Der Kamerazugriff funktioniert nur über **HTTPS**, und GitHub Pages erfüllt das automatisch.

## Lokal testen

```bash
python3 -m http.server 8000
# dann im Browser: http://localhost:8000
```

Am PC funktioniert die Webcam auf `localhost`. Zum Testen am Handy im WLAN braucht man HTTPS, deshalb am einfachsten direkt über GitHub Pages.

**URL-Parameter:**

| Parameter | Wirkung |
|---|---|
| `?mock` | Startet direkt den Demo-Modus mit animierter Hand (ohne Kamera) |
| `?debug` | Zeigt die erkannten Handpunkte, links/rechts und den Innenradius des Rings |
| `?cpu` | Handerkennung auf der CPU statt GPU (falls die GPU-Variante auf einem Gerät nicht funktioniert) |

## Tipps für die Anprobe

- Handy ca. 30–40 cm über der Hand halten, sodass die **ganze Hand inklusive Handgelenk** im Bild ist. Ist nur ein Teil der Hand zu sehen, findet die Erkennung sie nicht.
- Gleichmäßiges Licht und ein ruhiger, kontrastreicher Hintergrund helfen.
- Finger leicht gespreizt halten.

## Projektstruktur

```
index.html              Oberfläche, lädt three.js und MediaPipe vom CDN (kein Build nötig)
css/style.css           Design (dunkel/gold, Handy und Tablet)
js/main.js              Ablauf: Kamera, Hauptschleife, Bedienung, Foto
js/handTracker.js       MediaPipe Hand Landmarker (21 Handpunkte)
js/oneEuro.js           Glättung der Handpunkte (One-Euro-Filter)
js/pose.js              Berechnet Lage, Ausrichtung und Größe des Rings am Finger
js/ringScene.js         3D-Szene, Materialien, Verdeckung, Vorschaubilder
js/proceduralRings.js   Demo-Ringe aus Code
js/mockHand.js          Simulierte Hand für den Demo-Modus
js/catalog.js           Ringkatalog
js/config.js            Einstellungen (Name des Juweliers, Feinabstimmung)
models/martin1.glb      Ringmodell „Martin 1“
tools/obj2glb.py        Wandelt OBJ-Exporte aus Rhino in GLB um
```

## So funktioniert's

1. **Handerkennung:** MediaPipe liefert pro Kamerabild 21 Punkte der Hand (inklusive Tiefe) sowie die Information, ob es die linke oder rechte Hand ist.
2. **Glättung:** Ein One-Euro-Filter beruhigt das Zittern, ohne schnelle Bewegungen zu verzögern.
3. **Ringlage** (`pose.js`):
   - *Position:* 42 % zwischen Fingerknöchel und Mittelgelenk
   - *Achse:* entlang des Fingerglieds
   - *Drehung:* Der Ringkopf zeigt zum Handrücken (aus der Handflächen-Normale und links/rechts)
   - *Größe:* Fingerdurchmesser, geschätzt aus der Länge des Fingerglieds und dem Abstand der Knöchel
4. **Darstellung:** Three.js zeichnet den Ring mit orthografischer Kamera exakt über das Videobild. Ein unsichtbarer Zylinder in Fingerdicke verdeckt den hinteren Teil des Rings.

## Eigene Ringe hinzufügen

Die Modelle des Juweliers (z. B. aus Rhino oder MatrixGold) lassen sich direkt übernehmen:

1. **In Rhino ausrichten:** Einheit **mm**, Ringmitte im Ursprung, **Ringachse = Y**, Ringkopf/Steine zeigen nach **+Z**. Steine in Ebenen oder Gruppen mit „Diamond“, „Stone“ oder „Stein“ im Namen legen.
2. **Als OBJ exportieren** (mit Normalen).
3. **Umwandeln** (braucht Python mit numpy):
   ```bash
   python3 tools/obj2glb.py MeinRing.obj models/meinring.glb
   ```
   Das Skript gibt den gemessenen Innenradius aus. Bei „Martin 1“ sind das 9,58 mm, was etwa Ringgröße 60 entspricht. Aus 4,9 MB OBJ werden 0,9 MB GLB.
4. **In `js/catalog.js` eintragen:**
   ```js
   { id: 'meinring', name: 'Mein Ring', meta: 'Weißgold, 0,3 ct', price: '', type: 'glb',
     url: 'models/meinring.glb', defaultMetal: 'weissgold' },
   ```
   Ist ein Modell anders ausgerichtet, hilft `rotationDeg: [x, y, z]`.

Die Größe am Finger wird automatisch an den Innenradius angepasst. Metallfarbe und Diamant-Material vergibt die App selbst, Materialien aus dem CAD werden ignoriert.

## Anpassen

In `js/config.js`:
- `brandName`: Name des Juweliers (Startseite, Kopfzeile, Fotos)
- `ringPosition`: wo der Ring am Finger sitzt
- `handednessInverted`: auf `true` setzen, falls die Steine auf der Handflächenseite erscheinen
- `smoothing`: ruhiger bzw. direkter
- `fingerWidth`: Faktoren für die Größenschätzung

## Bekannte Grenzen (Prototyp)

- **Größe:** Die Fingerbreite wird geschätzt. Für eine Ringgrößen-Messung braucht es eine Referenz (Phase 3), sonst gilt das Ringmaß im Geschäft.
- **Verdeckung:** Nur der eigene Finger verdeckt den Ring, nicht benachbarte Finger.
- **Diamanten** sind eine Echtzeit-Näherung (Spiegelung und Farbspiel), keine physikalisch korrekte Lichtbrechung.
- **Erster Start** lädt rund 20 MB (MediaPipe-Laufzeit, Handmodell, three.js), danach ist alles im Browser-Cache. Für den Einsatz im Geschäft also WLAN anbieten.
- Ziel-Browser: aktueller Chrome (Android/Desktop) und Safari (iOS/iPadOS 15+). Der Demo-Modus wurde in Chrome getestet, die Live-Kamera muss noch auf echten Geräten erprobt werden.

## Datenschutz

Die gesamte Bildverarbeitung läuft lokal im Browser. Es werden keine Kamerabilder, Fotos oder Handdaten an einen Server übertragen. Fotos werden nur gespeichert oder geteilt, wenn der Nutzer das selbst auslöst.

## Fahrplan

| Phase | Inhalt |
|---|---|
| **1 – Prototyp** ✅ | WebAR mit MediaPipe und Three.js, 3 Ringe, Metallwechsel, Foto |
| 2 – MVP | Vollständiger Katalog (JSON), Filter, QR-Code fürs Geschäft, PWA/offline, Tablet-Kioskmodus |
| 3 – Ausbau | Ringgröße per Referenzkarte, Gravur-Vorschau, Konfigurator (Stein/Fassung), Merkliste und Terminbuchung |
| 4 – optional | Native App (iOS/Android), falls der Browser nicht ausreicht |

## Technik

- [three.js](https://threejs.org/) 0.187: 3D-Darstellung
- [MediaPipe Tasks Vision](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) 1.2.3: Hand Landmarker

## Lizenz

Code: MIT (siehe `LICENSE`). Die Ringmodelle in `models/` sind von der Lizenz ausgenommen.
