# StemLab Studio — PWA de Séparation Audio & Filtrage Instrument

Application web progressive (PWA) professionnelle dédiée à la séparation audio, à l'isolement choral 4 voix et au filtrage paramétrique de qualité studio. Fonctionne entièrement dans le navigateur (Web Audio API) sans serveur externe ni emoji, avec icônes SVG vectorielles.

## Structure du projet

```text
stemlab-studio/
├── index.html                 # Point d'entrée principal
├── manifest.json              # Manifeste PWA (installation Android Chrome)
├── sw.js                      # Service Worker (cache & mode hors ligne)
├── README.md                  # Documentation d'installation et d'utilisation
├── css/
│   └── styles.css             # Thème dark studio responsive
├── js/
│   ├── icons.js               # Bibliothèque d'icônes SVG vectorielles
│   ├── audio-engine.js        # Moteur DSP Web Audio API + Export WAV 16-bit
│   ├── eq-visualizer.js       # Analyseur de spectre FFT & courbe EQ Canvas
│   ├── pwa.js                 # Gestion du Service Worker et beforeinstallprompt
│   └── app.js                 # Contrôleur de l'interface utilisateur
├── icons/
│   ├── icon-192.png           # Icône PWA 192x192
│   ├── icon-512.png           # Icône PWA 512x512
│   ├── icon-maskable-512.png  # Icône adaptative Android maskable 512x512
│   └── favicon.svg            # Favicon vectoriel
└── assets/
    └── presets.json           # Préréglages de filtrage d'instruments et de voix
```

## Fonctionnalités

1. **Séparation Voix & Instruments (Stems)** : Extraction stéréo Mid/Side combinée à des filtres croisés multibandes pour isoler Voix Lead, Instruments, Batterie & Percussions et Basse, avec Solo (S), Mute (M), Volume, Panoramique et export WAV individuel.
2. **Séparation Chorale 4 Voix** : Pupitres dédiés pour **Basse**, **3ème Voix (Ténor)**, **2ème Voix (Alto)** et **1ère Voix (Soprano)** avec filtres en cascade (24 dB/oct), réglage de la sélectivité (Q) et bornes fréquentielles ajustables en temps réel.
3. **Console de Filtrage Instrument & EQ Paramétrique** : Passe-Haut (HPF), Passe-Bas (LPF), Shelf Grave/Aigu, Médium Paramétrique (fréquence, gain, Q), Coupe-Bande (Notch), saturation harmonique et 11 préréglages d'instruments réels.
4. **Démo polyphonique intégrée** : Testez immédiatement tous les modes grâce au générateur 4 voix + instruments intégré.
5. **Export WAV 16-bit hors ligne** : Exportez le mix complet ou chaque piste/voix isolée via `OfflineAudioContext`.

## Déploiement & Installation sur Android (Chrome)

Pour que Chrome propose l'installation PWA native sur Android, servez ce dossier via **HTTPS** (ou `localhost` en test local) :

### Test local rapide
```bash
python3 -m http.server 8080
```
Puis ouvrez `http://localhost:8080`.

### Déploiement gratuit HTTPS
Déposez simplement le contenu du dossier `stemlab-studio/` sur :
- **Netlify Drop** (`app.netlify.com/drop`)
- **GitHub Pages**
- **Vercel**

Une fois ouvert dans **Chrome sur Android**, appuyez sur le bouton **Installer App** (ou via le menu `⋮` -> **Installer l'application**).
