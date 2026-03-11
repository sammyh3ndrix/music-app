"""
Music Knowledge Graph — curated influence map for hip-hop, R&B, pop and crossover artists.

Provides `build_lineage_graph(artist_a, artist_b, ...)` which returns a structured
node/edge graph suitable for the Sound Lineage visualisation.
"""

from __future__ import annotations

from difflib import SequenceMatcher
from typing import Any

# ── Curated influence map ──────────────────────────────────────────────
# Each entry: influenced_by, descendants, collaborators, scene, genre_roots, era

INFLUENCE_MAP: dict[str, dict[str, Any]] = {
    "drake": {
        "influenced_by": ["lil wayne", "kanye west", "aaliyah", "sade"],
        "descendants": ["tory lanez", "bryson tiller", "6lack", "pnd"],
        "collaborators": ["future", "21 savage", "lil baby", "rick ross", "rihanna"],
        "scene": "Toronto OVO",
        "genre_roots": ["hip-hop", "r&b", "dancehall", "pop rap"],
        "era": "2010s-present",
    },
    "kendrick lamar": {
        "influenced_by": ["2pac", "jay-z", "nas", "eminem", "dr. dre"],
        "descendants": ["j.i.d", "baby keem", "cordae", "reason"],
        "collaborators": ["schoolboy q", "sza", "jay rock", "ab-soul"],
        "scene": "Compton/West Coast",
        "genre_roots": ["conscious hip-hop", "west coast rap", "jazz rap"],
        "era": "2010s-present",
    },
    "kanye west": {
        "influenced_by": ["jay-z", "j dilla", "lauryn hill", "michael jackson", "phil collins"],
        "descendants": ["kid cudi", "travis scott", "chance the rapper", "drake"],
        "collaborators": ["jay-z", "kid cudi", "pusha t", "bon iver"],
        "scene": "Chicago Hip-Hop",
        "genre_roots": ["hip-hop", "soul", "electronic", "gospel rap"],
        "era": "2000s-present",
    },
    "jay-z": {
        "influenced_by": ["notorious b.i.g.", "slick rick", "rakim", "nas"],
        "descendants": ["kanye west", "j. cole", "drake", "meek mill"],
        "collaborators": ["kanye west", "beyoncé", "pharrell", "timbaland"],
        "scene": "New York Hip-Hop",
        "genre_roots": ["hip-hop", "east coast rap", "mafioso rap"],
        "era": "1990s-present",
    },
    "travis scott": {
        "influenced_by": ["kanye west", "kid cudi", "t.i.", "chief keef"],
        "descendants": ["don toliver", "sheck wes", "sofaygo"],
        "collaborators": ["drake", "future", "young thug", "quavo"],
        "scene": "Houston/Psychedelic Trap",
        "genre_roots": ["trap", "psychedelic hip-hop", "auto-tune rap"],
        "era": "2010s-present",
    },
    "the weeknd": {
        "influenced_by": ["michael jackson", "prince", "aaliyah", "r. kelly", "sade"],
        "descendants": ["brent faiyaz", "6lack", "daniel caesar"],
        "collaborators": ["drake", "daft punk", "ariana grande", "future"],
        "scene": "Toronto Dark R&B",
        "genre_roots": ["alternative r&b", "dark r&b", "synthwave pop"],
        "era": "2010s-present",
    },
    "playboi carti": {
        "influenced_by": ["chief keef", "lil uzi vert", "a$ap rocky", "young thug"],
        "descendants": ["yeat", "ken carson", "destroy lonely", "homixide gang"],
        "collaborators": ["lil uzi vert", "young thug", "future", "kanye west"],
        "scene": "Atlanta Rage/Experimental Trap",
        "genre_roots": ["rage", "experimental trap", "plugg", "punk rap"],
        "era": "2010s-present",
    },
    "j. cole": {
        "influenced_by": ["nas", "jay-z", "2pac", "kanye west", "eminem"],
        "descendants": ["j.i.d", "earthgang", "bas", "cozz"],
        "collaborators": ["j.i.d", "bas", "21 savage", "kendrick lamar"],
        "scene": "Dreamville/North Carolina",
        "genre_roots": ["conscious hip-hop", "boom bap", "southern rap"],
        "era": "2010s-present",
    },
    "future": {
        "influenced_by": ["gucci mane", "t.i.", "lil wayne", "young jeezy"],
        "descendants": ["young thug", "lil baby", "gunna", "lil durk"],
        "collaborators": ["drake", "young thug", "metro boomin", "juice wrld"],
        "scene": "Atlanta Trap",
        "genre_roots": ["trap", "auto-tune rap", "mumble rap"],
        "era": "2010s-present",
    },
    "young thug": {
        "influenced_by": ["lil wayne", "kanye west", "gucci mane", "t-pain"],
        "descendants": ["gunna", "lil baby", "lil keed", "playboi carti"],
        "collaborators": ["future", "travis scott", "gunna", "lil baby"],
        "scene": "Atlanta Trap",
        "genre_roots": ["trap", "melodic rap", "experimental trap"],
        "era": "2010s-present",
    },
    "lil wayne": {
        "influenced_by": ["jay-z", "2pac", "notorious b.i.g.", "missy elliott", "cash money"],
        "descendants": ["drake", "nicki minaj", "young thug", "lil uzi vert"],
        "collaborators": ["drake", "nicki minaj", "birdman", "2 chainz"],
        "scene": "New Orleans/Cash Money",
        "genre_roots": ["hip-hop", "southern rap", "pop rap"],
        "era": "2000s-present",
    },
    "nicki minaj": {
        "influenced_by": ["lil wayne", "lil kim", "missy elliott", "foxy brown", "lauryn hill"],
        "descendants": ["cardi b", "megan thee stallion", "doja cat", "ice spice"],
        "collaborators": ["lil wayne", "drake", "meek mill", "ariana grande"],
        "scene": "New York/Queens",
        "genre_roots": ["hip-hop", "pop rap", "dancehall"],
        "era": "2010s-present",
    },
    "sza": {
        "influenced_by": ["lauryn hill", "erykah badu", "aaliyah", "bjork"],
        "descendants": ["summer walker", "ari lennox", "doechii"],
        "collaborators": ["kendrick lamar", "travis scott", "doja cat"],
        "scene": "TDE/Alternative R&B",
        "genre_roots": ["alternative r&b", "neo-soul", "indie r&b"],
        "era": "2010s-present",
    },
    "frank ocean": {
        "influenced_by": ["stevie wonder", "prince", "the beatles", "andre 3000"],
        "descendants": ["daniel caesar", "brent faiyaz", "steve lacy", "omar apollo"],
        "collaborators": ["tyler the creator", "jay-z", "kanye west", "pharrell"],
        "scene": "Odd Future/Alternative R&B",
        "genre_roots": ["alternative r&b", "art pop", "neo-soul"],
        "era": "2010s-present",
    },
    "tyler the creator": {
        "influenced_by": ["pharrell", "kanye west", "stevie wonder", "busta rhymes"],
        "descendants": ["steve lacy", "dominic fike", "rex orange county"],
        "collaborators": ["frank ocean", "a$ap rocky", "pharrell", "kali uchis"],
        "scene": "Odd Future/LA Alternative",
        "genre_roots": ["alternative hip-hop", "neo-soul", "jazz rap"],
        "era": "2010s-present",
    },
    "21 savage": {
        "influenced_by": ["gucci mane", "future", "jeezy", "chief keef"],
        "descendants": ["est gee", "nardo wick"],
        "collaborators": ["drake", "metro boomin", "j. cole", "young thug"],
        "scene": "Atlanta Trap",
        "genre_roots": ["trap", "gangsta rap", "drill"],
        "era": "2010s-present",
    },
    "lil baby": {
        "influenced_by": ["young thug", "future", "lil wayne", "gucci mane"],
        "descendants": ["lil tjay", "42 dugg"],
        "collaborators": ["gunna", "drake", "lil durk", "young thug"],
        "scene": "Atlanta Trap",
        "genre_roots": ["trap", "melodic rap", "street rap"],
        "era": "2010s-present",
    },
    "lil uzi vert": {
        "influenced_by": ["kanye west", "pharrell", "marilyn manson", "lil wayne"],
        "descendants": ["playboi carti", "iann dior", "24kgoldn"],
        "collaborators": ["playboi carti", "future", "nicki minaj"],
        "scene": "Philadelphia/Emo Rap",
        "genre_roots": ["emo rap", "trap", "pop rap", "rage"],
        "era": "2010s-present",
    },
    "a$ap rocky": {
        "influenced_by": ["three 6 mafia", "spaceghostpurrp", "bone thugs-n-harmony", "kanye west"],
        "descendants": ["playboi carti", "ski mask the slump god"],
        "collaborators": ["tyler the creator", "playboi carti", "skepta", "frank ocean"],
        "scene": "A$AP Mob/Harlem",
        "genre_roots": ["cloud rap", "psychedelic hip-hop", "fashion rap"],
        "era": "2010s-present",
    },
    "metro boomin": {
        "influenced_by": ["lex luger", "zaytoven", "southside", "shawty redd"],
        "descendants": ["wheezy", "tay keith"],
        "collaborators": ["future", "21 savage", "young thug", "travis scott"],
        "scene": "Atlanta Production",
        "genre_roots": ["trap", "cinematic trap"],
        "era": "2010s-present",
    },
    "chief keef": {
        "influenced_by": ["gucci mane", "soulja boy", "waka flocka flame", "lil b"],
        "descendants": ["playboi carti", "lil uzi vert", "juice wrld", "polo g"],
        "collaborators": ["lil reese", "fredo santana", "tadoe"],
        "scene": "Chicago Drill",
        "genre_roots": ["drill", "trap", "gangsta rap"],
        "era": "2010s",
    },
    "juice wrld": {
        "influenced_by": ["chief keef", "lil uzi vert", "kid cudi", "eminem"],
        "descendants": ["the kid laroi", "iann dior"],
        "collaborators": ["young thug", "future", "trippie redd"],
        "scene": "Chicago Emo Rap",
        "genre_roots": ["emo rap", "melodic rap", "pop rap"],
        "era": "2010s",
    },
    "kid cudi": {
        "influenced_by": ["kanye west", "outkast", "mgmt", "pink floyd"],
        "descendants": ["travis scott", "juice wrld", "jaden"],
        "collaborators": ["kanye west", "travis scott", "eminem"],
        "scene": "Cleveland/Psychedelic Hip-Hop",
        "genre_roots": ["psychedelic hip-hop", "alternative hip-hop", "emo rap"],
        "era": "2000s-present",
    },
    "2pac": {
        "influenced_by": ["rakim", "ice cube", "public enemy", "ice-t"],
        "descendants": ["eminem", "kendrick lamar", "j. cole", "nipsey hussle"],
        "collaborators": ["dr. dre", "snoop dogg", "outlawz"],
        "scene": "West Coast Hip-Hop",
        "genre_roots": ["gangsta rap", "west coast rap", "conscious hip-hop"],
        "era": "1990s",
    },
    "notorious b.i.g.": {
        "influenced_by": ["rakim", "big daddy kane", "heavy d"],
        "descendants": ["jay-z", "50 cent", "lil kim", "fat joe"],
        "collaborators": ["puff daddy", "lil kim", "junior m.a.f.i.a."],
        "scene": "New York/Brooklyn",
        "genre_roots": ["east coast rap", "mafioso rap", "gangsta rap"],
        "era": "1990s",
    },
    "nas": {
        "influenced_by": ["rakim", "kool g rap", "large professor", "main source"],
        "descendants": ["j. cole", "kendrick lamar", "joey bada$$"],
        "collaborators": ["dj premier", "az", "lauryn hill", "jay-z"],
        "scene": "New York/Queensbridge",
        "genre_roots": ["east coast rap", "lyrical hip-hop", "boom bap"],
        "era": "1990s-present",
    },
    "eminem": {
        "influenced_by": ["2pac", "notorious b.i.g.", "nas", "rakim", "ll cool j"],
        "descendants": ["logic", "joyner lucas", "nf", "jack harlow"],
        "collaborators": ["dr. dre", "50 cent", "royce da 5'9\""],
        "scene": "Detroit Hip-Hop",
        "genre_roots": ["hip-hop", "horrorcore", "pop rap"],
        "era": "2000s-present",
    },
    "dr. dre": {
        "influenced_by": ["parliament-funkadelic", "rick james", "grandmaster flash"],
        "descendants": ["eminem", "snoop dogg", "50 cent", "kendrick lamar", "anderson .paak"],
        "collaborators": ["snoop dogg", "eminem", "ice cube", "2pac"],
        "scene": "West Coast/G-Funk",
        "genre_roots": ["g-funk", "west coast rap", "gangsta rap"],
        "era": "1990s-present",
    },
    "snoop dogg": {
        "influenced_by": ["dr. dre", "slick rick", "too short"],
        "descendants": ["wiz khalifa", "dom kennedy"],
        "collaborators": ["dr. dre", "pharrell", "wiz khalifa", "2pac"],
        "scene": "West Coast/Long Beach",
        "genre_roots": ["g-funk", "west coast rap", "gangsta rap"],
        "era": "1990s-present",
    },
    "outkast": {
        "influenced_by": ["organized noize", "a tribe called quest", "parliament-funkadelic", "ugh"],
        "descendants": ["childish gambino", "big k.r.i.t.", "earthgang", "tyler the creator"],
        "collaborators": ["goodie mob", "sleepy brown", "killer mike"],
        "scene": "Atlanta/Dungeon Family",
        "genre_roots": ["southern hip-hop", "funk", "alternative hip-hop"],
        "era": "1990s-2000s",
    },
    "andre 3000": {
        "influenced_by": ["a tribe called quest", "parliament-funkadelic", "prince"],
        "descendants": ["childish gambino", "frank ocean", "tyler the creator"],
        "collaborators": ["big boi", "erykah badu", "frank ocean"],
        "scene": "Atlanta/Dungeon Family",
        "genre_roots": ["alternative hip-hop", "funk", "art pop"],
        "era": "1990s-2000s",
    },
    "50 cent": {
        "influenced_by": ["notorious b.i.g.", "jay-z", "2pac", "kool g rap"],
        "descendants": ["pop smoke", "fivio foreign"],
        "collaborators": ["eminem", "dr. dre", "lloyd banks"],
        "scene": "New York/Queens",
        "genre_roots": ["gangsta rap", "east coast rap", "pop rap"],
        "era": "2000s",
    },
    "gucci mane": {
        "influenced_by": ["master p", "2pac", "t.i.", "jeezy"],
        "descendants": ["young thug", "future", "migos", "chief keef", "21 savage"],
        "collaborators": ["zaytoven", "waka flocka flame", "migos"],
        "scene": "Atlanta Trap (Pioneer)",
        "genre_roots": ["trap", "southern rap", "gangsta rap"],
        "era": "2000s-present",
    },
    "migos": {
        "influenced_by": ["gucci mane", "t.i.", "hot boys", "three 6 mafia"],
        "descendants": ["lil baby", "city girls"],
        "collaborators": ["drake", "travis scott", "cardi b", "lil uzi vert"],
        "scene": "Atlanta Trap",
        "genre_roots": ["trap", "southern rap", "mumble rap"],
        "era": "2010s",
    },
    "cardi b": {
        "influenced_by": ["nicki minaj", "lil kim", "missy elliott", "ivy queen"],
        "descendants": ["glorilla", "ice spice"],
        "collaborators": ["migos", "bruno mars", "megan thee stallion"],
        "scene": "New York/Bronx",
        "genre_roots": ["hip-hop", "pop rap", "latin trap"],
        "era": "2010s-present",
    },
    "megan thee stallion": {
        "influenced_by": ["pimp c", "three 6 mafia", "nicki minaj", "lil kim"],
        "descendants": ["glorilla", "ice spice"],
        "collaborators": ["cardi b", "beyoncé", "doja cat"],
        "scene": "Houston Hip-Hop",
        "genre_roots": ["southern rap", "hip-hop", "bounce"],
        "era": "2010s-present",
    },
    "doja cat": {
        "influenced_by": ["nicki minaj", "pharrell", "erykah badu", "busta rhymes"],
        "descendants": [],
        "collaborators": ["sza", "megan thee stallion", "the weeknd"],
        "scene": "LA Pop Rap",
        "genre_roots": ["pop rap", "r&b", "afrobeats"],
        "era": "2010s-present",
    },
    "pop smoke": {
        "influenced_by": ["50 cent", "chief keef", "uk drill"],
        "descendants": ["fivio foreign", "dusty locane", "sheff g"],
        "collaborators": ["fivio foreign", "lil tjay", "travis scott"],
        "scene": "Brooklyn Drill",
        "genre_roots": ["brooklyn drill", "uk drill", "gangsta rap"],
        "era": "2010s",
    },
    "lil durk": {
        "influenced_by": ["chief keef", "lil wayne", "future", "young thug"],
        "descendants": ["king von"],
        "collaborators": ["lil baby", "drake", "future"],
        "scene": "Chicago Drill/Melodic",
        "genre_roots": ["drill", "melodic rap", "trap"],
        "era": "2010s-present",
    },
    "gunna": {
        "influenced_by": ["young thug", "future", "lil wayne"],
        "descendants": [],
        "collaborators": ["lil baby", "young thug", "travis scott"],
        "scene": "Atlanta Trap",
        "genre_roots": ["trap", "melodic rap", "drip rap"],
        "era": "2010s-present",
    },
    "yeat": {
        "influenced_by": ["playboi carti", "chief keef", "lil uzi vert", "kanye west"],
        "descendants": [],
        "collaborators": ["lil uzi vert", "young thug"],
        "scene": "Portland/Rage",
        "genre_roots": ["rage", "experimental trap", "hyperpop trap"],
        "era": "2020s",
    },
    "don toliver": {
        "influenced_by": ["travis scott", "the weeknd", "kid cudi"],
        "descendants": [],
        "collaborators": ["travis scott", "metro boomin", "future"],
        "scene": "Houston/Cactus Jack",
        "genre_roots": ["psychedelic trap", "r&b trap", "melodic rap"],
        "era": "2020s",
    },
    "beyoncé": {
        "influenced_by": ["michael jackson", "diana ross", "prince", "tina turner", "aaliyah"],
        "descendants": ["rihanna", "normani", "chloe bailey"],
        "collaborators": ["jay-z", "drake", "kendrick lamar", "megan thee stallion"],
        "scene": "Houston/Global Pop",
        "genre_roots": ["r&b", "pop", "afrobeats", "dance"],
        "era": "2000s-present",
    },
    "rihanna": {
        "influenced_by": ["beyoncé", "madonna", "bob marley", "aaliyah"],
        "descendants": ["dua lipa", "normani"],
        "collaborators": ["drake", "kanye west", "jay-z", "calvin harris"],
        "scene": "Barbados/Global Pop",
        "genre_roots": ["pop", "r&b", "dancehall", "edm"],
        "era": "2000s-present",
    },
    "ariana grande": {
        "influenced_by": ["mariah carey", "whitney houston", "madonna", "the weeknd"],
        "descendants": [],
        "collaborators": ["the weeknd", "nicki minaj", "social house"],
        "scene": "Pop/R&B Crossover",
        "genre_roots": ["pop", "r&b", "dance pop"],
        "era": "2010s-present",
    },
    "michael jackson": {
        "influenced_by": ["james brown", "jackie wilson", "stevie wonder", "diana ross"],
        "descendants": ["the weeknd", "beyoncé", "chris brown", "usher", "bruno mars"],
        "collaborators": ["quincy jones", "paul mccartney", "stevie wonder"],
        "scene": "Global Pop (King of Pop)",
        "genre_roots": ["pop", "r&b", "funk", "disco"],
        "era": "1970s-2000s",
    },
    "prince": {
        "influenced_by": ["james brown", "sly stone", "jimi hendrix", "joni mitchell"],
        "descendants": ["the weeknd", "frank ocean", "d'angelo", "janelle monáe"],
        "collaborators": ["the revolution", "sheila e."],
        "scene": "Minneapolis Sound",
        "genre_roots": ["funk", "r&b", "rock", "new wave", "pop"],
        "era": "1980s-2010s",
    },
    "aaliyah": {
        "influenced_by": ["michael jackson", "janet jackson", "marvin gaye"],
        "descendants": ["the weeknd", "drake", "sza", "jhené aiko"],
        "collaborators": ["timbaland", "missy elliott", "r. kelly"],
        "scene": "Detroit/Futuristic R&B",
        "genre_roots": ["r&b", "new jack swing", "electro r&b"],
        "era": "1990s-2000s",
    },
    "lauryn hill": {
        "influenced_by": ["nina simone", "bob marley", "stevie wonder", "roberta flack"],
        "descendants": ["j. cole", "sza", "nicki minaj", "noname"],
        "collaborators": ["wyclef jean", "nas", "mary j. blige"],
        "scene": "New Jersey/Fugees",
        "genre_roots": ["neo-soul", "hip-hop", "reggae"],
        "era": "1990s",
    },
    "erykah badu": {
        "influenced_by": ["billie holiday", "marvin gaye", "stevie wonder", "a tribe called quest"],
        "descendants": ["sza", "solange", "summer walker", "ari lennox"],
        "collaborators": ["the roots", "andre 3000", "j dilla"],
        "scene": "Dallas/Neo-Soul",
        "genre_roots": ["neo-soul", "jazz", "r&b"],
        "era": "1990s-present",
    },
    "pharrell": {
        "influenced_by": ["a tribe called quest", "michael jackson", "stevie wonder", "n.e.r.d."],
        "descendants": ["tyler the creator", "childish gambino", "doja cat"],
        "collaborators": ["jay-z", "snoop dogg", "kanye west", "daft punk"],
        "scene": "Virginia Beach/Neptunes",
        "genre_roots": ["hip-hop", "funk", "pop", "electronic"],
        "era": "2000s-present",
    },
    "timbaland": {
        "influenced_by": ["teddy riley", "dr. dre", "dj premier"],
        "descendants": ["metro boomin", "mike dean"],
        "collaborators": ["missy elliott", "aaliyah", "jay-z", "justin timberlake"],
        "scene": "Virginia Beach/Production",
        "genre_roots": ["hip-hop", "r&b", "electronic"],
        "era": "1990s-present",
    },
    "missy elliott": {
        "influenced_by": ["janet jackson", "mc lyte", "salt-n-pepa", "busta rhymes"],
        "descendants": ["nicki minaj", "cardi b", "megan thee stallion", "lizzo"],
        "collaborators": ["timbaland", "aaliyah", "pharrell"],
        "scene": "Virginia Beach/Afrofuturism",
        "genre_roots": ["hip-hop", "r&b", "electronic", "dance"],
        "era": "1990s-present",
    },
    "childish gambino": {
        "influenced_by": ["outkast", "kanye west", "prince", "radiohead"],
        "descendants": ["steve lacy"],
        "collaborators": ["chance the rapper", "jhené aiko", "ludwig göransson"],
        "scene": "Atlanta/Multidisciplinary",
        "genre_roots": ["hip-hop", "funk", "r&b", "psychedelic soul"],
        "era": "2010s-present",
    },
    "chance the rapper": {
        "influenced_by": ["kanye west", "lil wayne", "eminem", "acid rap scene"],
        "descendants": ["noname", "saba", "smino"],
        "collaborators": ["kanye west", "childish gambino", "lil wayne"],
        "scene": "Chicago Hip-Hop",
        "genre_roots": ["hip-hop", "gospel rap", "jazz rap"],
        "era": "2010s",
    },
    "a tribe called quest": {
        "influenced_by": ["de la soul", "jungle brothers", "james brown"],
        "descendants": ["pharrell", "kanye west", "j dilla", "erykah badu"],
        "collaborators": ["de la soul", "leaders of the new school", "busta rhymes"],
        "scene": "New York/Native Tongues",
        "genre_roots": ["jazz rap", "alternative hip-hop", "boom bap"],
        "era": "1990s",
    },
    "j dilla": {
        "influenced_by": ["a tribe called quest", "pete rock", "dj premier"],
        "descendants": ["kanye west", "madlib", "9th wonder", "flying lotus"],
        "collaborators": ["madlib", "common", "erykah badu", "the roots"],
        "scene": "Detroit/Beat Scene",
        "genre_roots": ["boom bap", "jazz rap", "experimental hip-hop"],
        "era": "1990s-2000s",
    },
    "dj premier": {
        "influenced_by": ["marley marl", "large professor", "mantronix"],
        "descendants": ["9th wonder", "alchemist", "harry fraud"],
        "collaborators": ["nas", "jay-z", "guru", "notorious b.i.g."],
        "scene": "New York/Gang Starr",
        "genre_roots": ["boom bap", "east coast rap", "jazz rap"],
        "era": "1990s-present",
    },
    "wu-tang clan": {
        "influenced_by": ["slick rick", "rakim", "kool g rap", "martial arts cinema"],
        "descendants": ["joey bada$$", "action bronson", "griselda"],
        "collaborators": [],
        "scene": "Staten Island/New York",
        "genre_roots": ["east coast rap", "hardcore hip-hop", "boom bap"],
        "era": "1990s",
    },
    "rakim": {
        "influenced_by": ["john coltrane", "eric b."],
        "descendants": ["nas", "jay-z", "eminem", "2pac", "notorious b.i.g."],
        "collaborators": ["eric b."],
        "scene": "New York/Golden Age",
        "genre_roots": ["hip-hop", "boom bap"],
        "era": "1980s-1990s",
    },
    "usher": {
        "influenced_by": ["michael jackson", "marvin gaye", "bobby brown"],
        "descendants": ["chris brown", "the weeknd", "trey songz"],
        "collaborators": ["lil jon", "ludacris", "pharrell"],
        "scene": "Atlanta R&B",
        "genre_roots": ["r&b", "pop", "new jack swing"],
        "era": "1990s-present",
    },
    "chris brown": {
        "influenced_by": ["michael jackson", "usher", "ginuwine"],
        "descendants": [],
        "collaborators": ["lil wayne", "drake", "tyga", "young thug"],
        "scene": "Virginia/Pop R&B",
        "genre_roots": ["r&b", "pop", "dancehall"],
        "era": "2000s-present",
    },
    "bruno mars": {
        "influenced_by": ["michael jackson", "james brown", "prince", "elvis presley"],
        "descendants": [],
        "collaborators": ["cardi b", "anderson .paak", "mark ronson"],
        "scene": "Hawaii/Global Pop",
        "genre_roots": ["pop", "r&b", "funk", "reggae"],
        "era": "2010s-present",
    },
    "anderson .paak": {
        "influenced_by": ["dr. dre", "j dilla", "erykah badu", "timbaland"],
        "descendants": [],
        "collaborators": ["bruno mars", "dr. dre", "kendrick lamar"],
        "scene": "Oxnard/West Coast",
        "genre_roots": ["r&b", "hip-hop", "funk", "soul"],
        "era": "2010s-present",
    },
    "d'angelo": {
        "influenced_by": ["prince", "marvin gaye", "jimi hendrix", "sly stone"],
        "descendants": ["frank ocean", "the weeknd", "daniel caesar"],
        "collaborators": ["questlove", "j dilla", "erykah badu"],
        "scene": "Neo-Soul",
        "genre_roots": ["neo-soul", "funk", "r&b"],
        "era": "1990s-present",
    },
    "daniel caesar": {
        "influenced_by": ["frank ocean", "stevie wonder", "the weeknd"],
        "descendants": [],
        "collaborators": ["h.e.r.", "kali uchis", "giveon"],
        "scene": "Toronto/Gospel R&B",
        "genre_roots": ["alternative r&b", "gospel", "indie r&b"],
        "era": "2010s-present",
    },
    "brent faiyaz": {
        "influenced_by": ["the weeknd", "frank ocean", "usher"],
        "descendants": [],
        "collaborators": ["drake", "tyler the creator"],
        "scene": "Maryland/Dark R&B",
        "genre_roots": ["alternative r&b", "dark r&b", "trap soul"],
        "era": "2010s-present",
    },
    "bryson tiller": {
        "influenced_by": ["drake", "the weeknd", "omarion", "trey songz"],
        "descendants": [],
        "collaborators": ["drake", "the weeknd"],
        "scene": "Louisville/Trap Soul",
        "genre_roots": ["trap soul", "r&b", "pop"],
        "era": "2010s",
    },
    "6lack": {
        "influenced_by": ["drake", "the weeknd", "kid cudi"],
        "descendants": [],
        "collaborators": ["j. cole", "khalid"],
        "scene": "Atlanta/Dark R&B",
        "genre_roots": ["alternative r&b", "dark r&b", "hip-hop"],
        "era": "2010s-present",
    },
    "summer walker": {
        "influenced_by": ["erykah badu", "usher", "aaliyah", "sza"],
        "descendants": [],
        "collaborators": ["drake", "sza", "j. cole"],
        "scene": "Atlanta R&B",
        "genre_roots": ["r&b", "neo-soul"],
        "era": "2010s-present",
    },
    "logic": {
        "influenced_by": ["j. cole", "eminem", "nas", "wu-tang clan"],
        "descendants": [],
        "collaborators": ["eminem", "childish gambino"],
        "scene": "Maryland/Lyrical Rap",
        "genre_roots": ["hip-hop", "boom bap", "pop rap"],
        "era": "2010s",
    },
    "joey bada$$": {
        "influenced_by": ["nas", "wu-tang clan", "mf doom", "a tribe called quest"],
        "descendants": [],
        "collaborators": ["pro era", "j. cole", "statik selektah"],
        "scene": "Brooklyn/Pro Era",
        "genre_roots": ["boom bap", "east coast rap", "conscious hip-hop"],
        "era": "2010s-present",
    },
    "pusha t": {
        "influenced_by": ["notorious b.i.g.", "mobb deep", "jay-z", "raekwon"],
        "descendants": [],
        "collaborators": ["kanye west", "pharrell", "no malice"],
        "scene": "Virginia/GOOD Music",
        "genre_roots": ["coke rap", "hip-hop", "east coast rap"],
        "era": "2000s-present",
    },
    "t.i.": {
        "influenced_by": ["2pac", "scarface", "pimp c", "jay-z"],
        "descendants": ["young thug", "future", "21 savage", "travis scott"],
        "collaborators": ["pharrell", "kanye west", "lil wayne"],
        "scene": "Atlanta Trap (Pioneer)",
        "genre_roots": ["trap", "southern rap", "gangsta rap"],
        "era": "2000s-present",
    },
    "wiz khalifa": {
        "influenced_by": ["snoop dogg", "kid cudi", "curren$y"],
        "descendants": [],
        "collaborators": ["snoop dogg", "juicy j", "travis scott"],
        "scene": "Pittsburgh/Stoner Rap",
        "genre_roots": ["hip-hop", "stoner rap", "pop rap"],
        "era": "2010s",
    },
    "mac miller": {
        "influenced_by": ["j dilla", "outkast", "lauryn hill", "pharrell"],
        "descendants": [],
        "collaborators": ["anderson .paak", "vince staples", "thundercat"],
        "scene": "Pittsburgh/Alternative Hip-Hop",
        "genre_roots": ["alternative hip-hop", "jazz rap", "psychedelic"],
        "era": "2010s",
    },
    "post malone": {
        "influenced_by": ["bob dylan", "johnny cash", "lil wayne", "50 cent"],
        "descendants": [],
        "collaborators": ["swae lee", "21 savage", "the weeknd"],
        "scene": "Dallas/Genre-Bending",
        "genre_roots": ["pop rap", "country", "rock", "r&b"],
        "era": "2010s-present",
    },
    "xxxtentacion": {
        "influenced_by": ["chief keef", "lil wayne", "kurt cobain", "radiohead"],
        "descendants": ["ski mask the slump god", "trippie redd"],
        "collaborators": ["ski mask the slump god", "trippie redd"],
        "scene": "South Florida/SoundCloud",
        "genre_roots": ["emo rap", "screamo rap", "lo-fi"],
        "era": "2010s",
    },
    "trippie redd": {
        "influenced_by": ["lil wayne", "xxxtentacion", "t-pain", "marilyn manson"],
        "descendants": [],
        "collaborators": ["juice wrld", "xxxtentacion", "playboi carti"],
        "scene": "Ohio/Emo Rap",
        "genre_roots": ["emo rap", "rage", "melodic rap"],
        "era": "2010s-present",
    },
    "j.i.d": {
        "influenced_by": ["kendrick lamar", "j. cole", "outkast", "lil wayne"],
        "descendants": [],
        "collaborators": ["j. cole", "earthgang", "21 savage"],
        "scene": "Atlanta/Dreamville",
        "genre_roots": ["hip-hop", "lyrical rap", "southern rap"],
        "era": "2010s-present",
    },
    "schoolboy q": {
        "influenced_by": ["50 cent", "kurupt", "jay-z", "scarface"],
        "descendants": [],
        "collaborators": ["kendrick lamar", "ab-soul", "travis scott"],
        "scene": "Compton/TDE",
        "genre_roots": ["gangsta rap", "west coast rap", "hip-hop"],
        "era": "2010s-present",
    },
    "skepta": {
        "influenced_by": ["wiley", "dizzee rascal", "nas"],
        "descendants": ["dave", "central cee", "stormzy"],
        "collaborators": ["a$ap rocky", "drake", "stormzy"],
        "scene": "London/Grime",
        "genre_roots": ["grime", "uk rap", "electronic"],
        "era": "2000s-present",
    },
    "stormzy": {
        "influenced_by": ["skepta", "wiley", "wretch 32"],
        "descendants": ["dave", "aitch"],
        "collaborators": ["ed sheeran", "headie one", "dave"],
        "scene": "London/Grime/UK Rap",
        "genre_roots": ["grime", "uk rap", "gospel"],
        "era": "2010s-present",
    },
    "central cee": {
        "influenced_by": ["skepta", "drake", "pop smoke"],
        "descendants": [],
        "collaborators": ["dave", "lil baby", "21 savage"],
        "scene": "London/UK Drill",
        "genre_roots": ["uk drill", "uk rap", "melodic rap"],
        "era": "2020s",
    },
    "wizkid": {
        "influenced_by": ["fela kuti", "bob marley", "king sunny ade"],
        "descendants": ["rema", "ckay", "fireboy dml"],
        "collaborators": ["drake", "beyoncé", "burna boy", "tems"],
        "scene": "Lagos/Afrobeats",
        "genre_roots": ["afrobeats", "afropop", "dancehall"],
        "era": "2010s-present",
    },
    "burna boy": {
        "influenced_by": ["fela kuti", "bob marley", "damian marley", "2face idibia"],
        "descendants": [],
        "collaborators": ["wizkid", "ed sheeran", "stormzy"],
        "scene": "Lagos/Afrofusion",
        "genre_roots": ["afrobeats", "afrofusion", "dancehall", "reggae"],
        "era": "2010s-present",
    },
    "rema": {
        "influenced_by": ["wizkid", "burna boy", "indian film music"],
        "descendants": [],
        "collaborators": ["selena gomez"],
        "scene": "Lagos/Afro-Rave",
        "genre_roots": ["afrobeats", "afro-rave", "trap"],
        "era": "2020s",
    },
    "steve lacy": {
        "influenced_by": ["frank ocean", "tyler the creator", "prince", "sly stone"],
        "descendants": [],
        "collaborators": ["tyler the creator", "the internet", "mac demarco"],
        "scene": "LA/Indie R&B",
        "genre_roots": ["indie r&b", "bedroom pop", "funk"],
        "era": "2020s",
    },
    "ice spice": {
        "influenced_by": ["nicki minaj", "cardi b", "pop smoke", "fivio foreign"],
        "descendants": [],
        "collaborators": ["nicki minaj", "pinkpantheress", "taylor swift"],
        "scene": "Bronx Drill",
        "genre_roots": ["bronx drill", "hip-hop"],
        "era": "2020s",
    },
    "baby keem": {
        "influenced_by": ["kendrick lamar", "kanye west", "playboi carti"],
        "descendants": [],
        "collaborators": ["kendrick lamar", "travis scott", "don toliver"],
        "scene": "Las Vegas/pgLang",
        "genre_roots": ["hip-hop", "experimental rap"],
        "era": "2020s",
    },
    "james brown": {
        "influenced_by": ["little richard", "ray charles"],
        "descendants": ["michael jackson", "prince", "public enemy", "dr. dre"],
        "collaborators": [],
        "scene": "Godfather of Soul",
        "genre_roots": ["funk", "soul", "r&b"],
        "era": "1960s-1990s",
    },
    "stevie wonder": {
        "influenced_by": ["ray charles", "sam cooke", "marvin gaye"],
        "descendants": ["pharrell", "kanye west", "frank ocean", "daniel caesar"],
        "collaborators": ["paul mccartney", "michael jackson"],
        "scene": "Motown",
        "genre_roots": ["soul", "r&b", "funk", "pop"],
        "era": "1960s-present",
    },
    "marvin gaye": {
        "influenced_by": ["sam cooke", "ray charles", "frank sinatra"],
        "descendants": ["d'angelo", "usher", "the weeknd"],
        "collaborators": ["tammi terrell", "diana ross"],
        "scene": "Motown",
        "genre_roots": ["soul", "r&b", "funk"],
        "era": "1960s-1980s",
    },
    "t-pain": {
        "influenced_by": ["teddy riley", "roger troutman", "lil wayne"],
        "descendants": ["young thug", "future", "travis scott"],
        "collaborators": ["lil wayne", "kanye west", "flo rida"],
        "scene": "Tallahassee/Auto-Tune Pioneer",
        "genre_roots": ["r&b", "hip-hop", "pop"],
        "era": "2000s-present",
    },
    "three 6 mafia": {
        "influenced_by": ["ugk", "8ball & mjg", "bone thugs-n-harmony"],
        "descendants": ["a$ap rocky", "migos", "megan thee stallion", "project pat"],
        "collaborators": ["project pat", "lil wyte"],
        "scene": "Memphis/Crunk/Phonk",
        "genre_roots": ["memphis rap", "crunk", "horrorcore", "phonk"],
        "era": "1990s-2000s",
    },
    "lil kim": {
        "influenced_by": ["notorious b.i.g.", "salt-n-pepa", "mc lyte", "foxy brown"],
        "descendants": ["nicki minaj", "cardi b", "megan thee stallion"],
        "collaborators": ["notorious b.i.g.", "missy elliott", "puff daddy"],
        "scene": "New York/Brooklyn",
        "genre_roots": ["hip-hop", "hardcore rap"],
        "era": "1990s-2000s",
    },
    "griselda": {
        "influenced_by": ["wu-tang clan", "mobb deep", "raekwon", "dj muggs"],
        "descendants": [],
        "collaborators": ["eminem", "tyler the creator"],
        "scene": "Buffalo/Boom Bap Revival",
        "genre_roots": ["boom bap", "coke rap", "hardcore hip-hop"],
        "era": "2010s-present",
    },
    "ken carson": {
        "influenced_by": ["playboi carti", "chief keef", "lil uzi vert"],
        "descendants": [],
        "collaborators": ["playboi carti", "destroy lonely"],
        "scene": "Atlanta/Opium",
        "genre_roots": ["rage", "hyperpop trap", "punk rap"],
        "era": "2020s",
    },
    "destroy lonely": {
        "influenced_by": ["playboi carti", "a$ap rocky", "chief keef"],
        "descendants": [],
        "collaborators": ["ken carson", "playboi carti"],
        "scene": "Atlanta/Opium",
        "genre_roots": ["rage", "experimental trap", "fashion rap"],
        "era": "2020s",
    },
    "pnd": {
        "influenced_by": ["drake", "the weeknd", "trey songz"],
        "descendants": [],
        "collaborators": ["drake"],
        "scene": "Toronto OVO",
        "genre_roots": ["r&b", "dark r&b", "pop"],
        "era": "2010s",
    },
    "tory lanez": {
        "influenced_by": ["drake", "lil wayne", "t-pain"],
        "descendants": [],
        "collaborators": ["drake", "meek mill"],
        "scene": "Toronto/Brampton",
        "genre_roots": ["hip-hop", "r&b", "dancehall", "pop"],
        "era": "2010s",
    },
}


# ── Utility helpers ────────────────────────────────────────────────────

def _fuzzy_lookup(name: str) -> str | None:
    """Case-insensitive fuzzy match against INFLUENCE_MAP keys."""
    name_lower = name.lower().strip()
    # Exact
    if name_lower in INFLUENCE_MAP:
        return name_lower
    # Remove "the " prefix for matching
    alt = name_lower.removeprefix("the ").strip()
    if alt in INFLUENCE_MAP:
        return alt
    # Try with "the " prefix
    if f"the {name_lower}" in INFLUENCE_MAP:
        return f"the {name_lower}"
    # Fuzzy
    best_key, best_score = None, 0.0
    for key in INFLUENCE_MAP:
        score = SequenceMatcher(None, name_lower, key).ratio()
        if score > best_score:
            best_score = score
            best_key = key
    return best_key if best_score >= 0.72 else None


def _title(name: str) -> str:
    """Title-case an artist name, handling special tokens."""
    parts = name.split()
    out = []
    for p in parts:
        if p.startswith("a$ap"):
            out.append("A$AP " + p[4:].capitalize() if len(p) > 4 else "A$AP")
        elif p == "b.i.g." or p == "b.i.g":
            out.append("B.I.G.")
        elif p == "dj":
            out.append("DJ")
        elif p == ".paak":
            out.append(".Paak")
        elif p == "j.i.d":
            out.append("J.I.D")
        elif p == "pnd":
            out.append("PND")
        elif p == "sza":
            out.append("SZA")
        elif p == "6lack":
            out.append("6LACK")
        elif p == "t.i.":
            out.append("T.I.")
        elif p == "t-pain":
            out.append("T-Pain")
        elif p == "xxxtentacion":
            out.append("XXXTentacion")
        elif p == "n.e.r.d.":
            out.append("N.E.R.D.")
        else:
            out.append(p.capitalize())
    return " ".join(out)


# ── Graph builder ──────────────────────────────────────────────────────

def _collect_ancestors(key: str, depth: int = 3, visited: set | None = None) -> list[str]:
    """Walk influence chains upward, returning unique ancestor names."""
    if visited is None:
        visited = set()
    if depth <= 0 or key in visited:
        return []
    visited.add(key)
    entry = INFLUENCE_MAP.get(key)
    if not entry:
        return []
    result: list[str] = []
    for inf in entry.get("influenced_by", []):
        inf_key = inf.lower().strip()
        if inf_key not in visited:
            result.append(inf_key)
            result.extend(_collect_ancestors(inf_key, depth - 1, visited))
    return result


SLOT_COLORS = ["#8b5cf6", "#3b82f6", "#10b981", "#f59e0b"]
SHARED_COLOR = "#22d3ee"
SCENE_COLOR = "rgba(148,163,184,0.3)"


def build_lineage_graph(
    artist_a: str,
    artist_b: str,
    spotify_related_a: list[str] | None = None,
    spotify_related_b: list[str] | None = None,
) -> dict:
    """Build a node+edge graph connecting two artists via influence chains.

    Returns dict with keys: nodes, edges, lineage_a, lineage_b,
    shared_influences, genre_lineage.
    """
    key_a = _fuzzy_lookup(artist_a)
    key_b = _fuzzy_lookup(artist_b)

    nodes: list[dict] = []
    edges: list[dict] = []
    node_ids: set[str] = set()

    def _add_node(n: dict) -> bool:
        if n["id"] in node_ids:
            return False
        node_ids.add(n["id"])
        nodes.append(n)
        return True

    def _add_edge(e: dict):
        eid = f"{e['source']}|{e['target']}|{e['type']}"
        for existing in edges:
            if f"{existing['source']}|{existing['target']}|{existing['type']}" == eid:
                return
        edges.append(e)

    entry_a = INFLUENCE_MAP.get(key_a, {}) if key_a else {}
    entry_b = INFLUENCE_MAP.get(key_b, {}) if key_b else {}

    label_a = _title(key_a) if key_a else artist_a.title()
    label_b = _title(key_b) if key_b else artist_b.title()

    # ── Primary nodes ──
    _add_node({"id": "primary_a", "label": label_a, "type": "primary", "color": SLOT_COLORS[0], "slot": 0,
               "metadata": {"scene": entry_a.get("scene", ""), "era": entry_a.get("era", ""), "genres": entry_a.get("genre_roots", [])}})
    _add_node({"id": "primary_b", "label": label_b, "type": "primary", "color": SLOT_COLORS[1], "slot": 1,
               "metadata": {"scene": entry_b.get("scene", ""), "era": entry_b.get("era", ""), "genres": entry_b.get("genre_roots", [])}})

    # Collect full ancestor chains
    ancestors_a = _collect_ancestors(key_a, depth=3) if key_a else []
    ancestors_b = _collect_ancestors(key_b, depth=3) if key_b else []
    shared_set = set(ancestors_a) & set(ancestors_b)

    # Direct influences for each
    direct_a = [x.lower().strip() for x in entry_a.get("influenced_by", [])]
    direct_b = [x.lower().strip() for x in entry_b.get("influenced_by", [])]
    direct_shared = set(direct_a) & set(direct_b)

    lineage_a_names: list[str] = []
    lineage_b_names: list[str] = []
    shared_names: list[str] = []

    # ── Shared influences (appear in both chains) ──
    all_shared = shared_set | direct_shared
    for name in all_shared:
        nid = f"shared_{name.replace(' ', '_')}"
        entry = INFLUENCE_MAP.get(name, {})
        _add_node({"id": nid, "label": _title(name), "type": "shared_influence", "color": SHARED_COLOR, "slot": -1,
                   "metadata": {"scene": entry.get("scene", ""), "era": entry.get("era", ""), "genres": entry.get("genre_roots", [])}})
        shared_names.append(_title(name))
        # Edges to both primaries
        w = 4 if name in direct_shared else 2
        _add_edge({"source": nid, "target": "primary_a", "type": "shared_dna", "weight": w, "label": "shared influence"})
        _add_edge({"source": nid, "target": "primary_b", "type": "shared_dna", "weight": w, "label": "shared influence"})

    # ── Influences unique to A ──
    for name in direct_a:
        if name in all_shared:
            continue
        nid = f"inf_a_{name.replace(' ', '_')}"
        entry = INFLUENCE_MAP.get(name, {})
        _add_node({"id": nid, "label": _title(name), "type": "influence", "color": SLOT_COLORS[0], "slot": 0,
                   "metadata": {"scene": entry.get("scene", ""), "era": entry.get("era", "")}})
        lineage_a_names.append(_title(name))
        _add_edge({"source": nid, "target": "primary_a", "type": "influenced_by", "weight": 4, "label": "influenced"})

    # ── Influences unique to B ──
    for name in direct_b:
        if name in all_shared:
            continue
        nid = f"inf_b_{name.replace(' ', '_')}"
        entry = INFLUENCE_MAP.get(name, {})
        _add_node({"id": nid, "label": _title(name), "type": "influence", "color": SLOT_COLORS[1], "slot": 1,
                   "metadata": {"scene": entry.get("scene", ""), "era": entry.get("era", "")}})
        lineage_b_names.append(_title(name))
        _add_edge({"source": nid, "target": "primary_b", "type": "influenced_by", "weight": 4, "label": "influenced"})

    # ── Deeper ancestors (indirect, unique to each) ──
    for name in ancestors_a:
        if name in all_shared or name in direct_a:
            continue
        nid = f"anc_a_{name.replace(' ', '_')}"
        entry = INFLUENCE_MAP.get(name, {})
        if not entry:
            continue
        _add_node({"id": nid, "label": _title(name), "type": "influence", "color": SLOT_COLORS[0], "slot": 0,
                   "metadata": {"scene": entry.get("scene", ""), "era": entry.get("era", "")}})
        lineage_a_names.append(_title(name))
        # Connect to the direct influence they fed into
        for d in direct_a:
            d_entry = INFLUENCE_MAP.get(d, {})
            if name in [x.lower() for x in d_entry.get("influenced_by", [])]:
                _add_edge({"source": nid, "target": f"inf_a_{d.replace(' ', '_')}", "type": "influenced_by", "weight": 2, "label": "indirect"})
                break
        else:
            _add_edge({"source": nid, "target": "primary_a", "type": "influenced_by", "weight": 1, "label": "indirect"})

    for name in ancestors_b:
        if name in all_shared or name in direct_b:
            continue
        nid = f"anc_b_{name.replace(' ', '_')}"
        entry = INFLUENCE_MAP.get(name, {})
        if not entry:
            continue
        _add_node({"id": nid, "label": _title(name), "type": "influence", "color": SLOT_COLORS[1], "slot": 1,
                   "metadata": {"scene": entry.get("scene", ""), "era": entry.get("era", "")}})
        lineage_b_names.append(_title(name))
        for d in direct_b:
            d_entry = INFLUENCE_MAP.get(d, {})
            if name in [x.lower() for x in d_entry.get("influenced_by", [])]:
                _add_edge({"source": nid, "target": f"inf_b_{d.replace(' ', '_')}", "type": "influenced_by", "weight": 2, "label": "indirect"})
                break
        else:
            _add_edge({"source": nid, "target": "primary_b", "type": "influenced_by", "weight": 1, "label": "indirect"})

    # ── Descendants ──
    for i, (entry, primary_id, slot_color, slot_idx) in enumerate([
        (entry_a, "primary_a", SLOT_COLORS[0], 0),
        (entry_b, "primary_b", SLOT_COLORS[1], 1),
    ]):
        for desc_name in entry.get("descendants", [])[:4]:
            dkey = desc_name.lower().strip()
            nid = f"desc_{i}_{dkey.replace(' ', '_')}"
            d_entry = INFLUENCE_MAP.get(dkey, {})
            _add_node({"id": nid, "label": _title(dkey), "type": "descendant", "color": slot_color, "slot": slot_idx,
                       "metadata": {"scene": d_entry.get("scene", ""), "era": d_entry.get("era", "")}})
            _add_edge({"source": primary_id, "target": nid, "type": "descendant_of", "weight": 3, "label": "influenced"})

    # ── Collaborators ──
    collab_a = set(x.lower().strip() for x in entry_a.get("collaborators", []))
    collab_b = set(x.lower().strip() for x in entry_b.get("collaborators", []))
    shared_collabs = collab_a & collab_b
    for cname in list(shared_collabs)[:3]:
        nid = f"collab_{cname.replace(' ', '_')}"
        c_entry = INFLUENCE_MAP.get(cname, {})
        _add_node({"id": nid, "label": _title(cname), "type": "shared_influence", "color": SHARED_COLOR, "slot": -1,
                   "metadata": {"scene": c_entry.get("scene", ""), "era": c_entry.get("era", "")}})
        _add_edge({"source": "primary_a", "target": nid, "type": "collaborated_with", "weight": 3, "label": "collab"})
        _add_edge({"source": "primary_b", "target": nid, "type": "collaborated_with", "weight": 3, "label": "collab"})

    # ── Scene nodes ──
    scene_a = entry_a.get("scene", "")
    scene_b = entry_b.get("scene", "")
    if scene_a:
        sid_a = f"scene_{scene_a.replace(' ', '_').replace('/', '_').lower()}"
        _add_node({"id": sid_a, "label": scene_a, "type": "scene", "color": SCENE_COLOR, "slot": 0, "metadata": {}})
        _add_edge({"source": "primary_a", "target": sid_a, "type": "same_scene", "weight": 2, "label": "scene"})
    if scene_b and scene_b != scene_a:
        sid_b = f"scene_{scene_b.replace(' ', '_').replace('/', '_').lower()}"
        _add_node({"id": sid_b, "label": scene_b, "type": "scene", "color": SCENE_COLOR, "slot": 1, "metadata": {}})
        _add_edge({"source": "primary_b", "target": sid_b, "type": "same_scene", "weight": 2, "label": "scene"})
    elif scene_b == scene_a and scene_a:
        # Same scene — link both
        sid = f"scene_{scene_a.replace(' ', '_').replace('/', '_').lower()}"
        _add_edge({"source": "primary_b", "target": sid, "type": "same_scene", "weight": 2, "label": "scene"})

    # ── Merge Spotify related artists for enrichment ──
    for slot_idx, (related, primary_id, slot_color) in enumerate([
        (spotify_related_a, "primary_a", SLOT_COLORS[0]),
        (spotify_related_b, "primary_b", SLOT_COLORS[1]),
    ]):
        if not related:
            continue
        for rname in related[:5]:
            rkey = rname.lower().strip()
            # Skip if already in the graph
            nid = f"spotify_{slot_idx}_{rkey.replace(' ', '_')}"
            if nid in node_ids or any(n["label"].lower() == rkey for n in nodes):
                continue
            _add_node({"id": nid, "label": _title(rkey), "type": "influence", "color": slot_color, "slot": slot_idx,
                       "metadata": {"source": "spotify"}})
            _add_edge({"source": nid, "target": primary_id, "type": "influenced_by", "weight": 2, "label": "related (Spotify)"})

    # ── Genre lineage summary ──
    genres_a = set(entry_a.get("genre_roots", []))
    genres_b = set(entry_b.get("genre_roots", []))
    shared_genres = genres_a & genres_b
    genre_lineage = None
    if shared_genres:
        genre_lineage = f"Both artists share roots in {', '.join(sorted(shared_genres))}."
    elif genres_a and genres_b:
        genre_lineage = f"{label_a} draws from {', '.join(sorted(genres_a))} while {label_b} draws from {', '.join(sorted(genres_b))}."

    # ── Fallback minimal graph ──
    if len(nodes) <= 2:
        _add_node({"id": "bridge", "label": "Shared Roots", "type": "shared_influence", "color": SHARED_COLOR, "slot": -1, "metadata": {}})
        _add_edge({"source": "bridge", "target": "primary_a", "type": "shared_dna", "weight": 2, "label": "shared roots"})
        _add_edge({"source": "bridge", "target": "primary_b", "type": "shared_dna", "weight": 2, "label": "shared roots"})

    return {
        "nodes": nodes,
        "edges": edges,
        "lineage_a": lineage_a_names,
        "lineage_b": lineage_b_names,
        "shared_influences": shared_names,
        "genre_lineage": genre_lineage,
    }
