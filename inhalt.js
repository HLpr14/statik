// Allgemeine Inhalte für den gebauten Plan. Nichts Persönliches.
export const PFADE = {
  "Front Lever": {
    "schwer": true,
    "braucht": "Braucht eine Klimmzugstange",
    "aktuell": 0,
    "einstieg": true,
    "stufen": [
      {
        "name": "Tuck",
        "uebung": "Tuck Front Lever",
        "aufstieg": {
          "saetze": 3,
          "sekunden": 15
        },
        "figur": "tuckLever"
      },
      {
        "name": "Advanced Tuck",
        "uebung": "Advanced Tuck Front Lever",
        "aufstieg": {
          "saetze": 3,
          "sekunden": 10
        },
        "figur": "advTuckLever",
        "klimmzuege": 8,
        "bedingung": "Tuck 3 × 15 s und 8 saubere Klimmzüge"
      },
      {
        "name": "Ein Bein",
        "uebung": "Front Lever mit einem Bein",
        "aufstieg": {
          "saetze": 3,
          "sekunden": 10
        },
        "figur": "oneLegLever"
      },
      {
        "name": "Straddle",
        "uebung": "Straddle Front Lever",
        "aufstieg": {
          "saetze": 3,
          "sekunden": 8
        },
        "figur": "straddleLever"
      },
      {
        "name": "Voller Front Lever",
        "uebung": "Voller Front Lever",
        "aufstieg": {
          "saetze": 3,
          "sekunden": 5
        },
        "figur": "fullLever"
      }
    ]
  },
  "Planche": {
    "schwer": true,
    "braucht": "Braucht Parallettes",
    "aktuell": 0,
    "einstieg": true,
    "stufen": [
      {
        "name": "Planche Lean",
        "uebung": "Planche Lean",
        "aufstieg": {
          "saetze": 3,
          "sekunden": 20
        },
        "figur": "lean",
        "anfang": {
          "wochen": 4,
          "saetze": 2
        },
        "wechseltest": {
          "ab": 8,
          "versuche": 2,
          "sonst": 15
        }
      },
      {
        "name": "Tuck",
        "uebung": "Tuck Planche",
        "aufstieg": {
          "saetze": 3,
          "sekunden": 15
        },
        "figur": "tuckPlanche"
      },
      {
        "name": "Advanced Tuck",
        "uebung": "Advanced Tuck Planche",
        "aufstieg": {
          "saetze": 3,
          "sekunden": 10
        },
        "figur": "advTuckPlanche"
      },
      {
        "name": "Straddle",
        "uebung": "Straddle Planche",
        "aufstieg": {
          "saetze": 3,
          "sekunden": 8
        },
        "figur": "straddlePlanche"
      },
      {
        "name": "Volle Planche",
        "uebung": "Volle Planche",
        "aufstieg": {
          "saetze": 3,
          "sekunden": 5
        },
        "figur": "fullPlanche"
      }
    ]
  },
  "Handstand": {
    "braucht": "Braucht nur Boden, später eine freie Wand",
    "aktuell": 0,
    "einstieg": true,
    "stufen": [
      {
        "name": "Frogstand",
        "uebung": "Frogstand",
        "aufstieg": {
          "saetze": 3,
          "sekunden": 20
        },
        "figur": "frogstand"
      },
      {
        "name": "Handstand an der Wand",
        "uebung": "Handstand an der Wand",
        "aufstieg": {
          "saetze": 3,
          "sekunden": 30
        },
        "figur": "wallHandstand"
      },
      {
        "name": "Freier Handstand 10 s",
        "uebung": "Freier Handstand 10 s",
        "aufstieg": {
          "saetze": 1,
          "sekunden": 10
        },
        "figur": "handstand"
      },
      {
        "name": "Freier Handstand 30 s",
        "uebung": "Freier Handstand 30 s",
        "aufstieg": {
          "saetze": 1,
          "sekunden": 30
        },
        "figur": "handstand"
      }
    ]
  },
  "L-Sit": {
    "braucht": "Am Boden oder auf Parallettes",
    "aktuell": 0,
    "einstieg": true,
    "stufen": [
      {
        "name": "Knie gebeugt",
        "uebung": "L-Sit mit gebeugten Knien",
        "aufstieg": {
          "saetze": 3,
          "sekunden": 15
        },
        "figur": "tuckSit"
      },
      {
        "name": "Ein Bein",
        "uebung": "L-Sit mit einem Bein",
        "aufstieg": {
          "saetze": 3,
          "sekunden": 10
        },
        "figur": "oneLegSit"
      },
      {
        "name": "L-Sit",
        "uebung": "L-Sit",
        "aufstieg": {
          "saetze": 3,
          "sekunden": 15
        },
        "figur": "lSit"
      },
      {
        "name": "V-Sit",
        "uebung": "V-Sit",
        "aufstieg": {
          "saetze": 3,
          "sekunden": 5
        },
        "figur": "vSit"
      }
    ]
  },
  "Ellenbogenhebel": {
    "braucht": "Die Ellenbogen stützen am Bauch",
    "aktuell": 0,
    "einstieg": true,
    "stufen": [
      {
        "name": "Knie gebeugt",
        "uebung": "Ellenbogenhebel mit gebeugten Knien",
        "aufstieg": {
          "saetze": 3,
          "sekunden": 10
        },
        "figur": "bentElbow"
      },
      {
        "name": "Straddle",
        "uebung": "Straddle Ellenbogenhebel",
        "aufstieg": {
          "saetze": 3,
          "sekunden": 10
        },
        "figur": "straddleElbow"
      },
      {
        "name": "Voll",
        "uebung": "Voller Ellenbogenhebel",
        "aufstieg": {
          "saetze": 3,
          "sekunden": 15
        },
        "figur": "fullElbow"
      }
    ]
  },
  "Back Lever": {
    "schwer": true,
    "braucht": "Erst, wenn Schultern und Ellenbogen schmerzfrei sind",
    "aktuell": 0,
    "einstieg": true,
    "stufen": [
      {
        "name": "German Hang",
        "uebung": "German Hang",
        "aufstieg": {
          "saetze": 3,
          "sekunden": 30
        },
        "figur": "germanHang",
        "start_hoechstens": 20
      },
      {
        "name": "Tuck",
        "uebung": "Tuck Back Lever",
        "aufstieg": {
          "saetze": 3,
          "sekunden": 15
        },
        "figur": "backTuck"
      },
      {
        "name": "Advanced Tuck",
        "uebung": "Advanced Tuck Back Lever",
        "aufstieg": {
          "saetze": 3,
          "sekunden": 10
        },
        "figur": "backAdvTuck"
      },
      {
        "name": "Straddle",
        "uebung": "Straddle Back Lever",
        "aufstieg": {
          "saetze": 3,
          "sekunden": 8
        },
        "figur": "backStraddle"
      },
      {
        "name": "Voll",
        "uebung": "Voller Back Lever",
        "aufstieg": {
          "saetze": 3,
          "sekunden": 5
        },
        "figur": "backFull"
      }
    ]
  },
  "Human Flag": {
    "schwer": true,
    "braucht": "Braucht eine feste senkrechte Stange",
    "aktuell": 0,
    "einstieg": true,
    "stufen": [
      {
        "name": "Senkrecht",
        "uebung": "Senkrechte Flag",
        "aufstieg": {
          "saetze": 3,
          "sekunden": 20
        },
        "figur": "flagVertical"
      },
      {
        "name": "Tuck",
        "uebung": "Tuck Human Flag",
        "aufstieg": {
          "saetze": 3,
          "sekunden": 10
        },
        "figur": "flagTuck"
      },
      {
        "name": "Straddle",
        "uebung": "Straddle Human Flag",
        "aufstieg": {
          "saetze": 3,
          "sekunden": 5
        },
        "figur": "flagStraddle"
      },
      {
        "name": "Voll",
        "uebung": "Volle Human Flag",
        "aufstieg": {
          "saetze": 3,
          "sekunden": 5
        },
        "figur": "flagFull"
      }
    ]
  }
};

/* So viele Skills übt man höchstens gleichzeitig. */
export const PLATZ = {schwer:2, leicht:1};

export const REGELN = {
  "abzug_sekunden": 3,
  "satzpause_sekunden": 90,
  "startwert": {
    "anteil_der_testzeit": 0.6,
    "hoechstens": 12
  },
  "steigern": {
    "alle_saetze_sauber": 1,
    "nicht_geschafft_in_folge": 3,
    "dann": -2
  },
  "aufstieg": {
    "trainings_in_folge": 2
  },
  "pause": {
    "ab_tagen": 10,
    "faktor": 0.8,
    "neuer_test_ab_wochen": 4,
    "nach_fieber_tage": 2
  },
  "schmerz": {
    "training_beenden": true,
    "naechstes_mal_stufen": -1,
    "in_folge_bis_pause": 2,
    "pause_tage": 7,
    "wieder_hoch_nach_trainings": 2,
    "wieder_hoch_faktor": 0.8,
    "ziel_ohne_test": 5
  },
  "streak": {
    "start": 0,
    "auftauen_nach_tagen": 3,
    "ruhetag_zaehlt": true,
    "schmerz_zaehlt": true
  },
  "einstieg": {
    "anteil": 0.5,
    "leichter_unter": 5,
    "leichter_bis": 10,
    "versuche": 2
  },
  "stand_frage": {
    "alle_tage": 28
  }
};

export const CHECKLISTEN = {
  "Tuck Front Lever": ["Arme durchgehend gestreckt", "Oberkörper waagerecht, Hüfte auf Schulterhöhe", "Position bis zur letzten Sekunde gehalten"],
  "Frogstand": ["Füße durchgehend in der Luft", "Blick nach vorn, Kopf berührt nichts", "Position bis zur letzten Sekunde gehalten"],
  "Handstand an der Wand": ["Arme gestreckt, Schultern hochgedrückt", "Bauch angespannt, kein Hohlkreuz", "Position bis zur letzten Sekunde gehalten"],
  "Planche Lean": ["Arme gestreckt", "Schultern deutlich vor den Händen, Hüfte nicht durchgehangen", "Position bis zur letzten Sekunde gehalten"],
  "Advanced Tuck Front Lever": ["Arme gestreckt", "Rücken gerade und waagerecht, Hüfte auf Schulterhöhe", "Position bis zur letzten Sekunde gehalten"],
  "Advanced Tuck Planche": ["Arme gestreckt", "Rücken gerade und waagerecht, Hüfte auf Schulterhöhe", "Position bis zur letzten Sekunde gehalten"],
  "Front Lever mit einem Bein": ["Arme gestreckt", "Rücken, Hüfte und gestrecktes Bein in einer waagerechten Linie", "Position bis zur letzten Sekunde gehalten"],
  "Straddle Front Lever": ["Arme gestreckt", "Hüfte ganz gestreckt und auf Schulterhöhe", "Position bis zur letzten Sekunde gehalten"],
  "Straddle Planche": ["Arme gestreckt", "Hüfte ganz gestreckt und auf Schulterhöhe", "Position bis zur letzten Sekunde gehalten"],
  "Voller Front Lever": ["Arme gestreckt", "Eine waagerechte Linie von den Schultern bis zu den Zehen", "Position bis zur letzten Sekunde gehalten"],
  "Tuck Planche": ["Arme gestreckt", "Füße in der Luft, Hüfte auf Schulterhöhe", "Position bis zur letzten Sekunde gehalten"],
  "Volle Planche": ["Arme gestreckt", "Eine waagerechte Linie von den Schultern bis zu den Zehen", "Position bis zur letzten Sekunde gehalten"],
  "Freier Handstand 10 s": ["Arme gestreckt", "Eine senkrechte Linie, kein Hohlkreuz", "Position bis zur letzten Sekunde gehalten"],
  "Freier Handstand 30 s": ["Arme gestreckt", "Eine senkrechte Linie, kein Hohlkreuz", "Position bis zur letzten Sekunde gehalten"],
  "L-Sit mit gebeugten Knien": ["Arme gestreckt, Schultern nach unten gedrückt", "Füße in der Luft, Oberschenkel mindestens waagerecht", "Position bis zur letzten Sekunde gehalten"],
  "L-Sit mit einem Bein": ["Arme gestreckt, Schultern nach unten gedrückt", "Ein Bein ganz gestreckt und waagerecht", "Position bis zur letzten Sekunde gehalten"],
  "L-Sit": ["Arme gestreckt, Schultern nach unten gedrückt", "Beide Beine gestreckt und waagerecht", "Position bis zur letzten Sekunde gehalten"],
  "V-Sit": ["Arme gestreckt, Schultern nach unten gedrückt", "Beine gestreckt und deutlich über der Waagerechten", "Position bis zur letzten Sekunde gehalten"],
  "Ellenbogenhebel mit gebeugten Knien": ["Beide Ellenbogen stützen am Bauch", "Füße in der Luft, Oberkörper waagerecht", "Position bis zur letzten Sekunde gehalten"],
  "Straddle Ellenbogenhebel": ["Beide Ellenbogen stützen am Bauch", "Beine gestreckt, Körper waagerecht", "Position bis zur letzten Sekunde gehalten"],
  "Voller Ellenbogenhebel": ["Beide Ellenbogen stützen am Bauch", "Eine waagerechte Linie von den Schultern bis zu den Zehen", "Position bis zur letzten Sekunde gehalten"],
  "German Hang": ["Arme gestreckt", "Ruhig gehangen, ohne Schwung und ohne Ziehen in der Schulter", "Position bis zur letzten Sekunde gehalten"],
  "Tuck Back Lever": ["Arme durchgehend gestreckt", "Oberkörper waagerecht, Hüfte auf Schulterhöhe", "Position bis zur letzten Sekunde gehalten"],
  "Advanced Tuck Back Lever": ["Arme gestreckt", "Rücken gerade und waagerecht, Hüfte auf Schulterhöhe", "Position bis zur letzten Sekunde gehalten"],
  "Straddle Back Lever": ["Arme gestreckt", "Hüfte ganz gestreckt und auf Schulterhöhe", "Position bis zur letzten Sekunde gehalten"],
  "Voller Back Lever": ["Arme gestreckt", "Eine waagerechte Linie von den Schultern bis zu den Zehen", "Position bis zur letzten Sekunde gehalten"],
  "Senkrechte Flag": ["Beide Arme gestreckt", "Füße in der Luft, Hüfte neben der Stange", "Position bis zur letzten Sekunde gehalten"],
  "Tuck Human Flag": ["Beide Arme gestreckt", "Oberkörper waagerecht, Hüfte nicht nach vorn gedreht", "Position bis zur letzten Sekunde gehalten"],
  "Straddle Human Flag": ["Beide Arme gestreckt", "Körper waagerecht, Hüfte nicht nach vorn gedreht", "Position bis zur letzten Sekunde gehalten"],
  "Volle Human Flag": ["Beide Arme gestreckt", "Eine waagerechte Linie von den Schultern bis zu den Zehen", "Position bis zur letzten Sekunde gehalten"],
};

export const HINWEISE = {
  "Handstand an der Wand": "Nimm eine freie Wand. An der Tür nur, wenn sie abgeschlossen ist und sich zu dir hin öffnet. Zum Rauskommen zur Seite abdrehen.",
  "Front Lever mit einem Bein": "Satz 1 und 3 mit dem schwächeren Bein: Das ist gestreckt, das andere angezogen.",
  "Planche Lean": "Markiere am Boden, wie weit deine Schultern vor den Händen sind.",
  "L-Sit mit einem Bein": "Satz 1 und 3 mit dem schwächeren Bein: Das ist gestreckt, das andere angezogen.",
  "Ellenbogenhebel mit gebeugten Knien": "Leg ein Kissen vor dich, falls du nach vorn kippst.",
  "German Hang": "Fang mit den Füßen am Boden an. Geh nur so tief, wie es in den Schultern nicht wehtut.",
  "Senkrechte Flag": "Satz 1 und 3 mit der schwächeren Seite. Nur an einer fest verankerten Stange, die sich nicht dreht.",
  "Tuck Human Flag": "Satz 1 und 3 mit der schwächeren Seite. Nur an einer fest verankerten Stange, die sich nicht dreht.",
  "Straddle Human Flag": "Satz 1 und 3 mit der schwächeren Seite. Nur an einer fest verankerten Stange, die sich nicht dreht.",
  "Volle Human Flag": "Satz 1 und 3 mit der schwächeren Seite. Nur an einer fest verankerten Stange, die sich nicht dreht.",
};

export const LEICHTER = {
  "Tuck Front Lever": "Tuck, ein Fuß leicht abgestützt",
  "Frogstand": "Frogstand, Zehen am Boden",
  "Planche Lean": "Planche Lean mit weniger Vorlage",
  "Handstand an der Wand": "Frogstand",
  "L-Sit mit gebeugten Knien": "L-Sit mit gebeugten Knien, Zehen am Boden",
  "Ellenbogenhebel mit gebeugten Knien": "Ellenbogenhebel, Zehen am Boden",
  "German Hang": "German Hang, Füße am Boden",
  "Senkrechte Flag": "Senkrechte Flag, ein Fuß am Boden",
};

export const BESCHREIBUNGEN = {
  "tuckLever": [
    ["Arme", "Obergriff, schulterbreit. Ganz gestreckt bis zum Schluss, in der Balance etwa 25\u00a0Grad schräg."],
    ["Schultern", "Schulterblätter nach hinten und unten ziehen. Drück die Stange nach unten, als wolltest du sie verbiegen."],
    ["Rücken", "Waagerecht, Hüfte auf Schulterhöhe. Leicht rund ist beim Tuck in Ordnung."],
    ["Beine", "Knie eng an die Brust, Fersen zum Po."],
    ["Stopp", "Sobald die Hüfte absinkt, die Arme einknicken oder der Ellenbogen schmerzt."],
  ],
  "advTuckLever": [
    ["Arme", "Obergriff, schulterbreit, ganz gestreckt. In der Balance etwa 35\u00a0Grad schräg."],
    ["Schultern", "Schulterblätter nach hinten und unten ziehen."],
    ["Rücken", "Gerade und waagerecht, nicht mehr rund. Hüfte auf Schulterhöhe."],
    ["Beine", "Oberschenkel senkrecht nach oben, Unterschenkel waagerecht."],
    ["Stopp", "Sobald die Hüfte absinkt, die Arme einknicken oder der Ellenbogen schmerzt."],
  ],
  "oneLegLever": [
    ["Arme", "Obergriff, schulterbreit, ganz gestreckt. In der Balance etwa 35\u00a0Grad schräg."],
    ["Schultern", "Schulterblätter nach hinten und unten ziehen."],
    ["Rücken", "Rücken, Hüfte und gestrecktes Bein bilden eine waagerechte Linie."],
    ["Beine", "Ein Bein gestreckt, das andere Knie eng an die Brust. Wechsle die Seite von Satz zu Satz."],
    ["Stopp", "Sobald die Hüfte absinkt, die Arme einknicken oder der Ellenbogen schmerzt."],
  ],
  "straddleLever": [
    ["Arme", "Obergriff, schulterbreit, ganz gestreckt. In der Balance etwa 45\u00a0Grad schräg."],
    ["Schultern", "Schulterblätter nach hinten und unten ziehen."],
    ["Hüfte", "Ganz gestreckt und auf Schulterhöhe, nicht einknicken. Bauch und Po fest."],
    ["Beine", "Gestreckt und weit gegrätscht. Je weiter, desto leichter."],
    ["Stopp", "Sobald die Hüfte absinkt, die Arme einknicken oder der Ellenbogen schmerzt."],
  ],
  "fullLever": [
    ["Arme", "Obergriff, schulterbreit, ganz gestreckt. In der Balance etwa 50\u00a0Grad schräg."],
    ["Schultern", "Schulterblätter nach hinten und unten ziehen."],
    ["Körper", "Eine waagerechte Linie von den Schultern bis zu den Zehen. Bauch und Po fest."],
    ["Beine", "Geschlossen, Knie durchgedrückt, Zehen lang."],
    ["Stopp", "Sobald die Hüfte absinkt, die Arme einknicken oder der Ellenbogen schmerzt."],
  ],
  "lean": [
    ["Griff", "Parallettes schulterbreit, Handgelenke gerade."],
    ["Arme", "Ganz gestreckt, Ellenbeugen nach vorn."],
    ["Schultern", "Schulterblätter auseinander und nach unten, weg von den Ohren. Der obere Rücken wird leicht rund."],
    ["Vorlage", "Schieb die Schultern vor die Hände. Fang mit 5\u00a0cm an und steigere langsam. Das Bild zeigt 15\u00a0Grad, das sind etwa 15\u00a0cm."],
    ["Körper", "Eine Linie von den Schultern bis zu den Zehen am Boden. Bauch und Po fest, kein Hohlkreuz."],
    ["Stopp", "Sobald die Arme einknicken oder die Hüfte hochgeht oder durchhängt. Auch, wenn Handgelenk oder Ellenbogen schmerzen."],
  ],
  "tuckPlanche": [
    ["Griff", "Parallettes schulterbreit, Handgelenke gerade."],
    ["Arme", "Ganz gestreckt, Ellenbeugen nach vorn. In der Balance etwa 25\u00a0Grad nach vorn geneigt."],
    ["Schultern", "Schulterblätter auseinander und nach unten, weg von den Ohren."],
    ["Rücken", "Leicht rund, Hüfte auf Schulterhöhe."],
    ["Beine", "Knie eng an die Brust, Füße zum Po."],
    ["Abheben", "Lehn dich vor, bis die Füße von selbst leicht werden. Nicht hochspringen."],
    ["Stopp", "Sobald die Arme einknicken oder die Hüfte absinkt. Auch, wenn Handgelenk oder Ellenbogen schmerzen."],
  ],
  "advTuckPlanche": [
    ["Griff", "Parallettes schulterbreit, Handgelenke gerade."],
    ["Arme", "Ganz gestreckt, Ellenbeugen nach vorn. In der Balance etwa 35\u00a0Grad nach vorn geneigt."],
    ["Schultern", "Schulterblätter auseinander und nach unten, weg von den Ohren."],
    ["Rücken", "Gerade und waagerecht, Hüfte auf Schulterhöhe."],
    ["Beine", "Oberschenkel senkrecht nach unten, Unterschenkel waagerecht."],
    ["Stopp", "Sobald die Arme einknicken oder die Hüfte absinkt. Auch, wenn Handgelenk oder Ellenbogen schmerzen."],
  ],
  "straddlePlanche": [
    ["Griff", "Parallettes schulterbreit, Handgelenke gerade."],
    ["Arme", "Ganz gestreckt, Ellenbeugen nach vorn. In der Balance etwa 45\u00a0Grad nach vorn geneigt."],
    ["Schultern", "Schulterblätter auseinander und nach unten, weg von den Ohren."],
    ["Hüfte", "Ganz gestreckt und auf Schulterhöhe. Bauch und Po fest, kein Hohlkreuz."],
    ["Beine", "Gestreckt und weit gegrätscht. Je weiter, desto leichter."],
    ["Stopp", "Sobald die Arme einknicken oder die Hüfte absinkt. Auch, wenn Handgelenk oder Ellenbogen schmerzen."],
  ],
  "fullPlanche": [
    ["Griff", "Parallettes schulterbreit, Handgelenke gerade."],
    ["Arme", "Ganz gestreckt, Ellenbeugen nach vorn. In der Balance etwa 50\u00a0Grad nach vorn geneigt."],
    ["Schultern", "Schulterblätter auseinander und nach unten, weg von den Ohren."],
    ["Körper", "Eine waagerechte Linie von den Schultern bis zu den Zehen. Bauch und Po fest, kein Hohlkreuz."],
    ["Beine", "Geschlossen, Knie durchgedrückt, Zehen lang."],
    ["Stopp", "Sobald die Arme einknicken oder die Hüfte absinkt. Auch, wenn Handgelenk oder Ellenbogen schmerzen."],
  ],
  "frogstand": [
    ["Hände", "Schulterbreit auf den Boden, Finger gespreizt."],
    ["Arme", "Ellenbogen beugen und die Innenseite der Knie darauf ablegen."],
    ["Vorlage", "Langsam nach vorn lehnen, bis die Schultern vor den Händen sind und die Füße von selbst abheben."],
    ["Blick", "Nach vorn auf den Boden, nicht zu den Füßen."],
    ["Balance", "Kippst du nach vorn, drück die Finger in den Boden. Leg ein Kissen vor dich."],
    ["Stopp", "Sobald ein Fuß den Boden berührt."],
  ],
  "wallHandstand": [
    ["Rein", "Aus dem Liegestütz mit den Füßen die Wand hochlaufen, Bauch zur Wand."],
    ["Hände", "Schulterbreit, Finger gespreizt, etwa 30\u00a0cm vor der Wand. Blick zwischen die Hände."],
    ["Arme", "Ganz gestreckt, Schultern hoch zu den Ohren schieben."],
    ["Körper", "Rippen einziehen, Bauch und Po fest, kein Hohlkreuz. Nur die Zehen berühren die Wand."],
    ["Stopp", "Sobald die Arme nachgeben oder du ins Hohlkreuz fällst."],
    ["Raus", "Zur Seite abdrehen wie beim Rad oder an der Wand zurücklaufen. Die Arme bleiben gestreckt."],
  ],
  "handstand": [
    ["Hände", "Schulterbreit, Finger gespreizt, Fingerspitzen greifen in den Boden. Blick zwischen die Hände."],
    ["Arme", "Ganz gestreckt, Schultern hoch zu den Ohren schieben."],
    ["Körper", "Eine senkrechte Linie. Rippen einziehen, Bauch und Po fest, kein Hohlkreuz."],
    ["Balance", "Kippst du Richtung Rücken, drück die Fingerspitzen in den Boden. Kippst du zurück, drück die Handballen."],
    ["Raus", "Zur Seite abdrehen wie beim Rad. Die Arme bleiben gestreckt."],
  ],
  "hollow": [
    ["Rücken", "Der untere Rücken bleibt die ganze Zeit fest am Boden."],
    ["Schultern", "Schulterblätter und Kopf abheben, Kinn leicht zur Brust."],
    ["Arme", "Gestreckt neben den Ohren."],
    ["Beine", "Gestreckt und geschlossen, Füße etwa 15\u00a0cm über dem Boden."],
    ["Atmung", "Ruhig weiteratmen."],
    ["Stopp", "Sobald sich der untere Rücken vom Boden löst."],
  ],
  "tuckSit": [
    ["Griff", "Parallettes schulterbreit neben der Hüfte. Am Boden geht es auch, ist aber schwerer."],
    ["Arme", "Ganz gestreckt, Ellenbogen durchgedrückt."],
    ["Schultern", "Nach unten drücken, weg von den Ohren. Brust raus."],
    ["Beine", "Knie zur Brust ziehen, Füße vom Boden lösen."],
    ["Stopp", "Sobald die Arme einknicken oder die Beine absinken. Auch, wenn Handgelenk oder Ellenbogen schmerzen."],
  ],
  "oneLegSit": [
    ["Griff", "Parallettes schulterbreit neben der Hüfte. Am Boden geht es auch, ist aber schwerer."],
    ["Arme", "Ganz gestreckt, Ellenbogen durchgedrückt."],
    ["Schultern", "Nach unten drücken, weg von den Ohren. Brust raus."],
    ["Beine", "Ein Bein gestreckt und waagerecht, das andere Knie angezogen. Wechsle die Seite von Satz zu Satz."],
    ["Stopp", "Sobald die Arme einknicken oder die Beine absinken. Auch, wenn Handgelenk oder Ellenbogen schmerzen."],
  ],
  "lSit": [
    ["Griff", "Parallettes schulterbreit neben der Hüfte. Am Boden geht es auch, ist aber schwerer."],
    ["Arme", "Ganz gestreckt, Ellenbogen durchgedrückt."],
    ["Schultern", "Nach unten drücken, weg von den Ohren. Brust raus."],
    ["Beine", "Beide gestreckt, geschlossen und waagerecht. Oberschenkel fest, Zehen lang."],
    ["Stopp", "Sobald die Arme einknicken oder die Beine absinken. Auch, wenn Handgelenk oder Ellenbogen schmerzen."],
  ],
  "vSit": [
    ["Griff", "Parallettes schulterbreit neben der Hüfte. Am Boden geht es auch, ist aber schwerer."],
    ["Arme", "Ganz gestreckt, Ellenbogen durchgedrückt."],
    ["Schultern", "Nach unten drücken und die Hüfte vor die Hände schieben. Der Oberkörper lehnt leicht zurück."],
    ["Beine", "Gestreckt und geschlossen, so weit nach oben, wie die Rückseite der Beine es zulässt."],
    ["Stopp", "Sobald die Arme einknicken oder die Beine absinken. Auch, wenn Handgelenk oder Ellenbogen schmerzen."],
  ],
  "bentElbow": [
    ["Hände", "Etwas enger als schulterbreit auf den Boden, Finger zeigen zur Seite oder leicht nach hinten."],
    ["Ellenbogen", "Beugen und auf Höhe des Bauchnabels neben die Mitte in den Bauch stützen. Der Körper liegt auf den Ellenbogen."],
    ["Beine", "Knie gebeugt, Unterschenkel nach oben. So liegt weniger Gewicht hinten."],
    ["Balance", "Langsam nach vorn lehnen, bis die Füße von selbst abheben. Blick nach vorn auf den Boden."],
    ["Stopp", "Sobald ein Fuß den Boden berührt oder Handgelenk oder Ellenbogen schmerzen."],
  ],
  "straddleElbow": [
    ["Hände", "Etwas enger als schulterbreit auf den Boden, Finger zeigen zur Seite oder leicht nach hinten."],
    ["Ellenbogen", "Beugen und auf Höhe des Bauchnabels neben die Mitte in den Bauch stützen. Der Körper liegt auf den Ellenbogen."],
    ["Beine", "Gestreckt und weit gegrätscht. Je weiter, desto leichter."],
    ["Balance", "Langsam nach vorn lehnen, bis die Füße von selbst abheben. Blick nach vorn auf den Boden."],
    ["Stopp", "Sobald ein Fuß den Boden berührt oder Handgelenk oder Ellenbogen schmerzen."],
  ],
  "fullElbow": [
    ["Hände", "Etwas enger als schulterbreit auf den Boden, Finger zeigen zur Seite oder leicht nach hinten."],
    ["Ellenbogen", "Beugen und auf Höhe des Bauchnabels neben die Mitte in den Bauch stützen. Der Körper liegt auf den Ellenbogen."],
    ["Körper", "Eine waagerechte Linie von den Schultern bis zu den Zehen. Bauch und Po fest, Beine geschlossen."],
    ["Balance", "Langsam nach vorn lehnen, bis die Füße von selbst abheben. Blick nach vorn auf den Boden."],
    ["Stopp", "Sobald ein Fuß den Boden berührt oder Handgelenk oder Ellenbogen schmerzen."],
  ],
  "germanHang": [
    ["Arme", "Schulterbreit und gestreckt, hinter dem Körper."],
    ["Rein", "Aus dem Hang mit angezogenen Knien rückwärts durch die Arme drehen und die Beine langsam sinken lassen. Am Anfang bleiben die Füße am Boden."],
    ["Schultern", "Locker dehnen lassen, nie nachfedern."],
    ["Raus", "Füße auf den Boden stellen und loslassen oder langsam zurückdrehen."],
    ["Stopp", "Sobald es in Schulter, Ellenbogen oder Bizeps sticht oder zieht."],
  ],
  "backTuck": [
    ["Arme", "Schulterbreit und ganz gestreckt, hinter dem Körper."],
    ["Rein", "Aus dem Hang mit angezogenen Knien rückwärts durch die Arme drehen, dann langsam in die Waagerechte senken."],
    ["Schultern", "Schulterblätter nach unten ziehen. Der Blick geht zum Boden."],
    ["Beine", "Knie eng an die Brust, Hüfte auf Schulterhöhe."],
    ["Stopp", "Sobald die Arme einknicken oder Schulter, Ellenbogen oder Bizeps ziehen."],
  ],
  "backAdvTuck": [
    ["Arme", "Schulterbreit und ganz gestreckt, hinter dem Körper."],
    ["Rein", "Aus dem Hang mit angezogenen Knien rückwärts durch die Arme drehen, dann langsam in die Waagerechte senken."],
    ["Schultern", "Schulterblätter nach unten ziehen. Der Blick geht zum Boden."],
    ["Rücken", "Gerade und waagerecht, Hüfte auf Schulterhöhe."],
    ["Beine", "Oberschenkel senkrecht nach unten, Unterschenkel waagerecht."],
    ["Stopp", "Sobald die Arme einknicken oder Schulter, Ellenbogen oder Bizeps ziehen."],
  ],
  "backStraddle": [
    ["Arme", "Schulterbreit und ganz gestreckt, hinter dem Körper."],
    ["Rein", "Aus dem Hang mit angezogenen Knien rückwärts durch die Arme drehen, dann langsam in die Waagerechte senken."],
    ["Schultern", "Schulterblätter nach unten ziehen. Der Blick geht zum Boden."],
    ["Hüfte", "Ganz gestreckt und auf Schulterhöhe. Bauch und Po fest, kein Hohlkreuz."],
    ["Beine", "Gestreckt und weit gegrätscht. Je weiter, desto leichter."],
    ["Stopp", "Sobald die Arme einknicken oder Schulter, Ellenbogen oder Bizeps ziehen."],
  ],
  "backFull": [
    ["Arme", "Schulterbreit und ganz gestreckt, hinter dem Körper."],
    ["Rein", "Aus dem Hang mit angezogenen Knien rückwärts durch die Arme drehen, dann langsam in die Waagerechte senken."],
    ["Schultern", "Schulterblätter nach unten ziehen. Der Blick geht zum Boden."],
    ["Körper", "Eine waagerechte Linie von den Schultern bis zu den Zehen. Bauch und Po fest, kein Hohlkreuz."],
    ["Beine", "Geschlossen, Knie durchgedrückt, Zehen lang."],
    ["Stopp", "Sobald die Arme einknicken oder Schulter, Ellenbogen oder Bizeps ziehen."],
  ],
  "flagVertical": [
    ["Obere Hand", "Greift von oben und zieht. Der Arm ist gestreckt."],
    ["Untere Hand", "Etwa eine Körperbreite tiefer, Finger zeigen nach unten. Sie drückt dich von der Stange weg, der Arm ist gestreckt."],
    ["Schultern", "Die untere Schulter hochschieben, die obere nach unten ziehen. Der Körper zeigt zur Seite, nicht zum Boden."],
    ["Körper", "Beide Füße lösen und den Körper senkrecht neben der Stange halten, Beine nach oben."],
    ["Stopp", "Sobald ein Arm einknickt, die Hüfte absinkt oder Schulter oder Ellenbogen schmerzen."],
  ],
  "flagTuck": [
    ["Obere Hand", "Greift von oben und zieht. Der Arm ist gestreckt."],
    ["Untere Hand", "Etwa eine Körperbreite tiefer, Finger zeigen nach unten. Sie drückt dich von der Stange weg, der Arm ist gestreckt."],
    ["Schultern", "Die untere Schulter hochschieben, die obere nach unten ziehen. Der Körper zeigt zur Seite, nicht zum Boden."],
    ["Beine", "Oberkörper zur Waagerechten senken, Knie eng an die Brust."],
    ["Stopp", "Sobald ein Arm einknickt, die Hüfte absinkt oder Schulter oder Ellenbogen schmerzen."],
  ],
  "flagStraddle": [
    ["Obere Hand", "Greift von oben und zieht. Der Arm ist gestreckt."],
    ["Untere Hand", "Etwa eine Körperbreite tiefer, Finger zeigen nach unten. Sie drückt dich von der Stange weg, der Arm ist gestreckt."],
    ["Schultern", "Die untere Schulter hochschieben, die obere nach unten ziehen. Der Körper zeigt zur Seite, nicht zum Boden."],
    ["Beine", "Gestreckt und weit gegrätscht, der Körper ist waagerecht."],
    ["Stopp", "Sobald ein Arm einknickt, die Hüfte absinkt oder Schulter oder Ellenbogen schmerzen."],
  ],
  "flagFull": [
    ["Obere Hand", "Greift von oben und zieht. Der Arm ist gestreckt."],
    ["Untere Hand", "Etwa eine Körperbreite tiefer, Finger zeigen nach unten. Sie drückt dich von der Stange weg, der Arm ist gestreckt."],
    ["Schultern", "Die untere Schulter hochschieben, die obere nach unten ziehen. Der Körper zeigt zur Seite, nicht zum Boden."],
    ["Körper", "Eine waagerechte Linie von den Schultern bis zu den Zehen. Bauch und Po fest, Beine geschlossen."],
    ["Stopp", "Sobald ein Arm einknickt, die Hüfte absinkt oder Schulter oder Ellenbogen schmerzen."],
  ],
};

/* Nur Dehnen und Mobilisieren, keine Kraftübungen. Statisch höchstens 30 s, ab 60 s kostet es Kraft im Satz danach.
   Je Skill drei Stufen von leicht nach weit. */
const SCHULTERZUG = "Schultern im Stehen 10× hoch- und tiefziehen";
const SEITE = "Seitlich strecken, Arm über den Kopf, 15 s pro Seite";
const KATZE = "Katzenbuckel und Hohlkreuz im Wechsel, 8×";
const UNTERARME = "Unterarme dehnen: Handflächen am Boden, Finger zu den Knien, 15 s";
const KNIESTAND = "Im Kniestand die Arme weit nach vorn legen, Brust sinken lassen, 20 s";
const PENDEL = "Beinpendel, 10× vor und zurück pro Bein";
const VORBEUGE = "Im Sitzen mit gestreckten Beinen nach vorn beugen, 20 s";
const HAENDE = "Hände hinter dem Rücken verschränken und sanft anheben, 20 s";
const GRAETSCHE = "Im Sitzen die Beine grätschen und nach vorn beugen, 20 s";
const PENDEL_SEITE = "Beinpendel, 10× zur Seite pro Bein";
const HANDTUCH = "Handtuch mit gestreckten Armen 8× über den Kopf nach hinten führen";
const BECKEN = "Im Sitzen die Hände hinter dir ablegen und das Becken nach vorn schieben, 20 s";
const HANDRUECKEN = "Handrücken auf den Boden legen und sanft belasten, 15 s";
const AUFDREHEN = "Im Vierfüßlerstand einen Arm zur Decke aufdrehen, 8× pro Seite";
const WAND = "Hände hoch an die Wand, Brust zur Wand sinken lassen, 20 s";
const BEINE_STRECKEN = "Im Stehen nach vorn beugen und die Beine 10× abwechselnd strecken";

export const AUFWAERMEN = {
  "alle": ["2 Min. locker bewegen", "Armkreisen, 10× vor und 10× zurück", "Handgelenke 10× kreisen pro Richtung, dann im Vierfüßlerstand 10× sanft vor- und zurücklehnen"],
  "Front Lever": [[SCHULTERZUG, SEITE], [PENDEL, KNIESTAND], [HANDTUCH, KNIESTAND, GRAETSCHE]],
  "Planche": [[KATZE, UNTERARME], [HANDTUCH, UNTERARME], [HANDTUCH, UNTERARME, GRAETSCHE]],
  "Handstand": [[KATZE, KNIESTAND], [KATZE, WAND], [HANDTUCH, WAND, UNTERARME]],
  "L-Sit": [[PENDEL, VORBEUGE], [BEINE_STRECKEN, VORBEUGE], [BEINE_STRECKEN, VORBEUGE, GRAETSCHE]],
  "Ellenbogenhebel": [[KATZE, UNTERARME], [PENDEL_SEITE, UNTERARME], [PENDEL_SEITE, UNTERARME, HANDRUECKEN]],
  "Back Lever": [[SCHULTERZUG, HAENDE], [HANDTUCH, HAENDE], [HANDTUCH, BECKEN, GRAETSCHE]],
  "Human Flag": [[SCHULTERZUG, SEITE], [AUFDREHEN, SEITE], [AUFDREHEN, SEITE, GRAETSCHE]],
};

/* Übersicht nach einem Update: jedes Update mit neuen Funktionen bekommt hinten einen Eintrag (nr + 1), reine Fehlerbehebungen keinen. */
export const NEUES = [
  {nr:1, punkte:[
    ["Bestenliste", "Vergleich dich mit deinen Freunden. Du findest sie unter Pfade. Mitmachen ist freiwillig und geht nur mit Code."],
    ["Bin krank", "Der Knopf steht jetzt neben der Streak. Bis du auf „Bin gesund“ tippst, sind alle Tage frei."]
  ]},
  {nr:2, punkte:[
    ["Vier neue Skills", "L-Sit, Ellenbogenhebel, Back Lever und Human Flag."],
    ["Skills auswählen", "Unter Pfade tippst du auf „Skills“: höchstens zwei schwere und ein leichter. Ein Platz wird frei, wenn du ein Ziel erreichst oder mit einem Skill aufhörst."]
  ]},
  {nr:3, punkte:[
    ["Ton am Ziel", "Er kommt, sobald du dein Ziel und 3 Sekunden Puffer geschafft hast. Dann kannst du ganz in Ruhe rauskommen. Stell dafür dein Handy laut."],
    ["Aufwärmen, das mitwächst", "Nur noch Dehnen und Mobilisieren, passend zu deiner Stufe."],
    ["Streak für deinen Platz", "In der Bestenliste siehst du jetzt, wie viele Tage du und deine Freunde schon auf eurem Platz steht."]
  ]}
];
