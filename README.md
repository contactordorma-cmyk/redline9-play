# Redline • Summit Run

**Play in your browser: https://contactordorma-cmyk.github.io/redline9-play/**

A browser driving game: the Alpine Pass and Bay City highway runs plus a Free Roam district, nine cars, live traffic and a garage and showroom. It runs on WebGL and the Web Audio API with no install. A desktop browser with a dedicated or recent integrated GPU gives the best result. Open **Controls** (P or Escape) to pick a quality preset: Low, Medium, High or Ultra.

This repository holds only the built, playable game. GitHub Pages serves it straight from `main`, with no build step.

## Controls

| Input | Action |
| --- | --- |
| W / S | Apply throttle / brake |
| A / D | Steer. Arrows also work |
| Q / E | Downshift / upshift. Left and right Shift are alternatives |
| W + S, then release S | Launch from rest |
| Space | Handbrake (remappable in Controls; controller button configurable) |
| N | Free rev. In the garage and showroom Space still revs |
| O | Photo mode |
| H + W | Mustang line lock in first gear near a stop. Release H to launch |
| X | Toggle reverse at rest in Free Roam. W drives in the selected direction |
| Tab | Free Roam map |
| C / B | Change view (chase, cockpit, hood, bumper) / hold for rear view |
| F3 or ` | Developer HUD: telemetry, renderer, active audio stems and bus meters |
| L / Z / V | Headlights / left indicator / right indicator |
| R | Recover car with a score penalty |
| P / Escape | Pause and open settings |
| M / F / G | Sound / fullscreen / graphics fallback |

## What to check

- **Graphics:** physically based paint, wheels and drilled brake rotors that glow under repeated hard braking, PBR asphalt, HDR bloom, motion blur (High/Ultra) and ambient occlusion (Ultra).
- **Sound:** recorded engine layers for the 911 GT3 RS, Aventador SVJ and GT-R. The GT-R's turbo flutter fires on lift-off and on every gear change.
- **Cameras:** C cycles chase, cockpit, hood and bumper.
- **Developer HUD:** F3 shows the frame rate, renderer, active sound layers and audio meters.

## Credits and audio licenses

The recordings below use [Creative Commons Attribution 3.0](https://creativecommons.org/licenses/by/3.0/). The audio was excerpted, filtered, normalized, resampled for stable RPM, looped and mixed with synthesized layers. The Porsche recordings are unchanged from the previous published version.

- Supercars67 • [Porsche 911 GT3 RS engine and exhaust](https://commons.wikimedia.org/wiki/File:Porsche_911_GT3_RS_-_engine_and_exhaust_sound_(YouTube_1t2wz1iLHJ4).opus)
- FiExhaust • [Lamborghini Aventador SVJ with Fi Exhaust](https://commons.wikimedia.org/wiki/File:Lamborghini_Aventador_SVJ_with_Fi_Exhaust_-_engine_and_exhaust_sound_(YouTube_NCbywZoYDKE).opus)
- FiExhaust • [Nissan GT-R with Fi Exhaust](https://commons.wikimedia.org/wiki/File:Nissan_GT-R_with_Fi_Exhaust_-_engine_and_exhaust_sound_(YouTube_FC-YlgfD7sc).opus)
- Odonnell Chevy Buick • [Chevrolet Corvette Z06 – engine and exhaust sound](https://commons.wikimedia.org/wiki/File:Chevrolet_Corvette_Z06_-_engine_and_exhaust_sound_(YouTube_8kg9FOz-zR8).opus) (ZR1X bank, and the base for the Jesko bank)
- FiExhaust • [Lamborghini Huracán Performante with Fi Exhaust system](https://commons.wikimedia.org/wiki/File:Lamborghini_Hurac%C3%A1n_Performante_with_Fi_Exhaust_system_-_engine_and_exhaust_sound_(YouTube_p4F3h9Q5Lpo).opus) (R8 bank)

The SVJ and GT-R retain earlier licensed startup and low-frequency material, with the supplied takes as the new main banks.

**Hero stems (`assets/audio/`).** These were excerpted, pitch-flattened to a steady RPM where the take was a sweep, looped, faded and level-normalized from the recordings below. `stems.json` gives the exact source window of every file.

- FiExhaust • [Nissan GT-R with Fi Exhaust](https://commons.wikimedia.org/wiki/File:Nissan_GT-R_with_Fi_Exhaust_-_engine_and_exhaust_sound_(YouTube_FC-YlgfD7sc).opus) (CC BY 3.0): GT-R idle, pulls, coasts, blips, start and two pops
- FiExhaust • [Lamborghini Murciélago with Fi Exhaust](https://commons.wikimedia.org/wiki/File:Lamborghini_Murci%C3%A9lago_with_Fi_Exhaust_-_engine_and_exhaust_sound_(YouTube_iyWtAgi6R-s).opus) (CC BY 3.0): SVJ idle, pulls and coasts
- FiExhaust • [Lamborghini Aventador SVJ with Fi Exhaust](https://commons.wikimedia.org/wiki/File:Lamborghini_Aventador_SVJ_with_Fi_Exhaust_-_engine_and_exhaust_sound_(YouTube_NCbywZoYDKE).opus) (CC BY 3.0): SVJ pops
- Chester Ng • [Lamborghini Aventador SV](https://commons.wikimedia.org/wiki/File:Lamborghini_Aventador_SV_-_engine_and_exhaust_sound_(YouTube_rhVwG9PpGgQ).opus) (CC BY 3.0): SVJ start and blips
- CARSMANIA • [Porsche 911 GT3 (991) with Armytrix exhaust](https://commons.wikimedia.org/wiki/File:Porsche_911_GT3_(991)_with_Armytrix_exhaust_-_engine_and_exhaust_sound_(YouTube_aDPmym_3HB0).opus) (CC BY 3.0): GT3 RS idle, pulls, coasts and blips
- CARSMANIA • [Porsche 911 GT3 (992) with Fi Exhaust](https://commons.wikimedia.org/wiki/File:Porsche_911_GT3_(992)_with_Fi_Exhaust_-_engine_and_exhaust_sound_(YouTube_-ZK8A1PT-4k).opus) (CC BY 3.0): GT3 RS low-RPM bands and start
- Built For Drift • [Nissan 200SX](https://commons.wikimedia.org/wiki/File:Nissan_200SX_-_engine_and_exhaust_sound_(YouTube_rnzeQ2QDOV8).opus) (CC BY 3.0): GT-R flutter
- nick7100 • [Peugeot 406 Turbo (HKS blow-off valve)](https://commons.wikimedia.org/wiki/File:Peugeot_406_Turbo_(turbocharged,_HKS_blow-off_valve)_-_engine_and_exhaust_sound_(YouTube_kx0Tvu4_K04).opus) (CC BY 3.0): GT-R blow-off
- Hungarian Supercar Spotters • [Subaru WRX STI](https://commons.wikimedia.org/wiki/File:Subaru_WRX_STI_-_engine_and_exhaust_sound_(YouTube--bynUdphkbc).opus) (CC BY 3.0): GT-R pops
- Fabio Rojas Pichardo • [Toyota Supra (A80)](https://commons.wikimedia.org/wiki/File:Toyota_Supra_(A80)_-_engine_and_exhaust_sound_(YouTube_YlRjnMnHRO4).opus) (CC BY 3.0): GT-R pop
- joedeshon • [windy_driving](https://freesound.org/s/117094/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)): exterior wind
- CC0 (credited with thanks): EwanPenman11 • [Turbo Spooling and Blow Off](https://freesound.org/s/659544/) (GT-R flutter); audible-edge • [Nissan Maxima burnout](https://freesound.org/s/71740/) and [handbrake turn](https://freesound.org/s/71741/) (burnout, scrub); JeffPearson • [tire-squeal](https://freesound.org/s/850041/); ra_gun • [Wind-inside car](https://freesound.org/s/82267/); kyles • Corvette [exterior](https://freesound.org/s/637184/) and [interior](https://freesound.org/s/637183/) (gear clunks, cabin road roar). There is no copied game audio. The [Porsche base mesh](https://willitblender.dev/assets/631920c3-eed7-415e-a7b6-c936a14dd682) and [Poly Haven](https://polyhaven.com/) environment assets are adapted from CC0 work. Existing game photography, including the dashboard reference, and the supplied car reference designs retain their respective rights. The SVJ and GT-R were modeled in Blender. The BMW, Lexus and Ford start from the supplied stealth_sedan, overfender_coupe and blackout_fastback STL files respectively. Their finishes, fascias, wheels, lights, exhausts and interior layers were built for the game. Three.js and font licenses are in lib/. This independent fan project has no affiliation with the manufacturers.
