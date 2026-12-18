# E-tervise õpikaardid

Õppimist toetav veebirakendus: **661 pööratavat kaarti**, 16 teemat ja enesekontroll. Liides ja õppematerjal on eesti keeles.

**[Ava õpikaardid ja enesekontroll](https://markoveinbergs-stack.github.io/e-tervise-opikaardid/)**

## Õpiülesanne

**Eesmärk:** oskad e-tervise mõisteid oma sõnadega selgitada ning tunned selgituse põhjal mõiste ära.

1. Vali peatükk ja mõistete õppimise suund.
2. Sõnasta vastus enne kaardi pööramist.
3. Võrdle oma vastust selgitusega ning märgi „Selge“ või „Harjutan veel“.
4. Tee valitud teemal kuni kümne küsimusega enesekontroll. Iga vastuse järel saad tagasisidet. Eesmärk on kõik vastused õigesti.
5. Ava eksitud mõisted uuesti kaartidena. Enesekontrolli võib korrata.

Enesekontroll on kujundav õppimisvahend. Tulemus ei ole ametlik hinne ega õppija isiku kontroll. Õppija saab tulemuse tekstifailina alla laadida.

## Võimalused

- Mõiste või selgitus kaardi esiküljel; kaartide segamine ja klaviatuurijuhtimine.
- Peatüki valik, otsing mõistes ja selgituses ning õpiseisu filtrid.
- Õpiseisu säilitamine samas brauseris, ilma kontota.
- Enesekontrolli valed vastused lisavad mõiste kordamise valikusse. Õige valikvastus ei märgi mõistet automaatselt selgeks.
- Õppijale viited algallika vastavale leheküljele.
- Teemade otselingid Moodlesse või õppijale jagamiseks. Vali peatükk ja vaade, seejärel „Kopeeri teema link“.
- Mobiilivaade, ekraanilugejat toetavad juhtelemendid ja vähendatud liikumise eelistuse arvestamine.

Otselingi näide: `#chapter=3&mode=quiz` avab kolmanda peatüki enesekontrolli. `#chapter=0` avab sissejuhatuse. Otsing ja õppija isiklik õpiseis jagatavasse linki ei kuulu.

## Allikas

[E-tervise aabits: inimesest innovatsioonini ja tagasi](https://www.lib.ttu.ee/e-tervis/), toimetaja Peeter Ross, versioon 1.0, 2026. Kaardid pärinevad selle põhjal koostatud mõistekogust „E-tervise mõisted ja selgitused“ (18.12.2026).

Selgitused on õppimiseks koostatud lühisõnastused. Iga kaardi allikaviide võimaldab kontrollida täpsemat konteksti. Neli †-märgiga lisamõistet aitavad eristada valideerimisandmeid, avatud mudelikaale, kahefaktorilist autentimist ja toimeainet. Õpiku PDF-id asuvad algallika veebis.

## Käivitamine ja avaldamine

Rakendus kasutab HTML-i, CSS-i ja JavaScripti ning ei vaja ehitusteenust ega andmebaasi. `index.html` sisaldab kaardiandmeid; andmete uuendamiseks muuda `cards.json` ja käivita:

```bash
python3 build.py
```

Kohalikuks eelvaateks:

```bash
python3 -m http.server 8000
```

Ava `http://localhost:8000`. Rakendus töötab ka `index.html` faili brauseris avades.

GitHub Pages: repositooriumi **Settings → Pages → Deploy from a branch → main → /(root) → Save**. [GitHubi juhend](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

## Kontrollimine

```bash
python3 build.py
node --check app.js
```

Brauseri suitsutest `tests/smoke.py` kasutab Python Playwrighti ja Chromiumi. Test kontrollib õppija teekonda, õpiseisu säilimist, filtreid, pööratud õppimissuunda, enesekontrolli ja mobiilivaadet.

Õppija märgistused salvestatakse ainult tema brauserisse võtmega `e-tervise-opikaardid-v1`. Rakenduses puuduvad jälgimiskoodid ja serverisse saadetavad vastused. Brauseri andmete kustutamisel või teises seadmes alustamisel ei ole varasem õpiseis saadaval.
