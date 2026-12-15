// The big cave. Legend at the top of js/world.js.
// First drafted by tools/gen_cave.py (re-running it overwrites this file!).
FC.CAVE = {
  "name": "The Forgotten Cave",
  "regions": [
    {
      "name": "The Landing",
      "x": 50,
      "y": 37,
      "r": 11
    },
    {
      "name": "Crystal Hollow",
      "x": 62,
      "y": 14,
      "r": 12
    },
    {
      "name": "Humming Gallery",
      "x": 86,
      "y": 38,
      "r": 10
    },
    {
      "name": "The Roots",
      "x": 48,
      "y": 60,
      "r": 12
    },
    {
      "name": "Old Mine Hall",
      "x": 14,
      "y": 37,
      "r": 10
    },
    {
      "name": "Glowshroom Grove",
      "x": 27,
      "y": 14,
      "r": 10
    },
    {
      "name": "Echo Lake",
      "x": 24,
      "y": 57,
      "r": 11
    },
    {
      "name": "Drip Cavern",
      "x": 82,
      "y": 14,
      "r": 9
    },
    {
      "name": "Rubble Pass",
      "x": 76,
      "y": 59,
      "r": 10
    }
  ],
  "notes": [
    {
      "x": 46,
      "y": 39,
      "page": 1
    },
    {
      "x": 27,
      "y": 11,
      "page": 2
    },
    {
      "x": 81,
      "y": 17,
      "page": 3
    },
    {
      "x": 17,
      "y": 38,
      "page": 4
    }
  ],
  "map": [
    "####################################################################################################",
    "####################################################################################################",
    "##xppddddddppxxxpppdGddddddddddpxxxxxxppdddddGppxxxppddddddGddddGppppppppxxxxxxxppddddddppxxxxdppp##",
    "##xppddddd..ppppdppddddddddddpppxxxxxxxppddddppppppppdddddddd111ddpppppppppppppppdddddGdpppxx...pp##",
    "##xpppdd....ddddddddddddppppppppxxxxxxxpppppppppppdddddddddd#...#dddddddddpGppppddddddddppppd....x##",
    "##xppppp.g..dddddmdddddpppppppxxxxxxxxxxppppppdddddddddddddd#...#ddddddddddddddddddddddddp*dd..g..##",
    "##xxpppp....dddddddddddddpxxxxxxxxxxxxxxxpppppddddddddddpppp#...#dddddddddddGdddddGdddddGdddd....x##",
    "##xxppppp...dddddddddddddpxxxxxxxxxxxxxxxxxpppdddddddddppppp#...#ddddddddddddGddddddddd*ddddd...xx##",
    "##xppppppdddddddddddddddd.xxxxxxxxxxxxxxxpppppdddddddddppppp*.....***ddddddddGdddddd*ddddddddddxxx##",
    "##ppppppppdddddddddddd.....xxx....xxxxxppGppppddddddddppp*pp..r......dddGddddddddd...**dddddddpxxx##",
    "##ppppppppddddddddddd.m..m.....m...xxxpppppppd*ddddddp*p..............Gdd*ddpp..p......dddddddppxx##",
    "##pppppppppddddddddd.......n.......xxpppdddddddddd*dp........m...r..r..ddddp.............dddpppppx##",
    "##ppppppppppdddddddd...........m...dppddddddddddddddd..........m........dddd............rdddpppppp##",
    "##ppppppppppppppddGd.m.......m......pddddddddddddddd.....................dd....b..........dppppppp##",
    "##dpppppppppppppddGd.......s...m.b..ddddddddddddddmd.....g............b..dd...........b...dppppppp##",
    "##dpppppppppppppdddd...m.....m......dddddddddddddddd...........r...b.....ddm..r..........ppppppppp##",
    "##dpppppppppppddddddd......m...m...dddddddddddddddddd..........rrr....r.dddd.......r....ppdddppppp##",
    "##dppppppppddddddddddd.m..........xdddpddddddddppppdp.........r......r..dddpp....n...rr.ppdddddppp##",
    "##ppppppppdddddddddddd......m...xxxxdxppddddddpppxxppp*................Gddddppp.........pdddddddpp##",
    "##ppppppppdddddddddddd..m.....xxxxxxxxppddddddppxxxxppddm..b.......m..dddddddddp.......ppddddddddp##",
    "##pppppppdddGddddGddddddd....xxxxxxxxxppdddddppxxxxxx*ddddd..ddd.....dddddddddddddddddxpGddddddddd##",
    "##pppppppdddddddddddddddddd.xxxxxxxxxxppGddddppxxxxxdddddddddddddddddGddddddddddddddddxppddGdddddd##",
    "##pppGpppGdddddddddddddddddpppxxxxxxxxppdddddppxxxxdddddddddddddddddddddGGddddddddddddxppddddddddd##",
    "##pppppppppdddddddddddddddppppppxxxxxxp#########xxxdddddddddddddddddddddddddddddpdddddxxppdddddddd##",
    "##ppppppppppddddddddddddddddppppppppppp#########ppdddddddppppddddddddddddddddddp*dddddxxpppppppddd##",
    "##ppppppppppppdddddddddddddddddddddpddd#########pppddddddpppGpppppdddddddddddddpdddddddxxppppppppd##",
    "##pppxxxxxppppppddddddddddddddddddddddd#########ddddmdddpppppppppppddGddddddddppddddmdxxxxxxxxpppd##",
    "##ppxxxxxxxppppppdddddddddddddddddddddd#########Gdddddddppppxxxxxppdddddddddpppppdddddxxxxxxxxxppd##",
    "##ppxxxxxxxppppppdddddddddddGdddddddddd#########dddddddpppppxxxxxppdddddddddpppppdddddxxxxxxxxxppd##",
    "##ppxxxxxxxppppppdddddddddddddddddddddd#########dddddddpppppxxxxxpppddddddddpppppdddddd*xxxxxxxppd##",
    "##ppxxxxx....ppppp.dddddddddddddddddddddppFFFpd......ddppppppppxppppddddddddddppppdd......xxxxxppd##",
    "##ppxxxx............ddddddddddddddddddGdp#...#.........pGpppppppppppppppppddddddppp..m.....xxxpppd##",
    "##pppxxx............ddpddddddddddddddddpp#...#........dddddppppppppppppppppdddddddd....m....xxpppp##",
    "##dppxxx..............dpdddddddddddddddpp#...#.........Gdddddpppppppxxxxpppddddddd..........xxpppp##",
    "##dppxxx.m.....m.r..mddddddddddddddddddddd..........r......ddddddppxxxxxxpdddddd.............ppppp##",
    "##d####*..............ddddddddddddddddddd......r............ddddddd*xxdxdddddddd..s..........ppppp##",
    "##4...................ddddddddddddddddddd...................ddddddddddddddddddd......r.......####p##",
    "##4........m........s.ddddddddddddddddddd.........S.........ddddddddddddddddddd..r.........b.....2##",
    "##4....p.........n....ddddddddddddddddddd............rC.....ddddddddddddddmdddd..................2##",
    "##d####d..s...........ddddddddddddddddddd..m..n.r...........ddddddddddddddddddd.............p....2##",
    "##ddddddd.......m...xxpdpppppppddpppppGpdp.................dppddddddddxdxddddddd....s..g....d####x##",
    "##dddddddd.........xxppppppppppppppppppppp.................xpppppdpxxxxxxxpddddp............ddppxx##",
    "##dddddddd........xxxppppppppppppppppppppp..............xxxxppppppxxxxxxxxppdddpp......r....ddpxxx##",
    "##ddddddddd........xppppGppppppppppGppppppp...........xxxxxxpppppppxxxxxxxppdddpp............dppxx##",
    "##ddddddddd....m...dpppppppppppppppppppppppppddd....pppxxxxppppppppxxxxxxpppdGdpp......rr...ddppxx##",
    "##ddddddddd......dddpppppppppppppppppppppdddddddddddppGpppppppppppppppppppppddppdd..........dpppGp##",
    "##dddddddddd.ddddddddddpppxxxxxpppppppppdddddddddddpppppppppppppppppppppppppddp*dddd..p....ppppppG##",
    "##ddddddddddddddddddddddppxxxxxxpppppppddddddddddddpppdddddpppppppppddddddddpppdddddddpppppppppdGG##",
    "##ddddddddddddddddddddddppxxxxxxxppppppGdGdddddddddppdddddddpppppppdddddddddppddddddppppppppppdddd##",
    "##ddddddddddddddddddddddppxxxxxxxppppppGdddddddddddppdddddddpppppppdddddddddpddddddpppppppppppdddd##",
    "##dddddddddddddddddddd.dpp...xxxxpGppppdddddddddddddpdddddddpppGpppdddddddddddddddpppppppppppppddd##",
    "##pdddddddddddddddd..r.d...r...xpppppppddddddddddddpppddddddppppppdddddddddddddddppppppppppppppddd##",
    "##Gpppdddddddddddd.............xpppppppppppppddddddpppddddddddddddddddddddddddddddppppppppxxpppppd##",
    "##ppppppppppppp....s............dppppppppppGdddddddpppppppddddddddddddddd....m.dddpppppppxxxxxGppp##",
    "##ppppppppppppp..........~~....s.dddppppppppdddddddppppppppdddddddddddd..........ddppppppxxxxxxxxx##",
    "##xppppppppGpxx...~~~~~~~~~~......ddddpppxxxp.......pppppppdddddddddddd......r..dddppppppxxxxxxxxx##",
    "##xxppppppppxxx...~~~~~~~~~~~.....mddddpxx..........pp.ddppdddddddddddd..........dddpppppxxxxxxxxx##",
    "##xxppppppppGxx...~~~~~~~~~~~...s.dddddd.........r.......dddddddddddd........s......pppppxxxxxxxxx##",
    "##xxxppppppppdd.r.~~~~~~~~~~~~....ddddd...................dddddddddd..............s..ppppxxxxxxxxx##",
    "##xxxxxxxppdddd...~~~~~~~~~~~.....dddd......r..............dddddddddm.......~~~~~.....pppxxxxxxpGp##",
    "##xxxxxxxddddddd...~~~~~~~~~...pppdddd.................b...ddddddddd........~~~~~~.s.dppppxxxppppp##",
    "##xxxxxxxdddddddd....~~~~~....xpppdddd.........g..s..m..s..dddddddddd.......~~~~~...ddddppdxpppppd##",
    "##xxxxx*dddddddddd....~~~.....xxppdddddd....r.............dppxxdddddd.r.r.....~.....dddddddddpppdd##",
    "##xxxxddddddddddddG..d.......xxxpGdddddddd.....r........dddppxxxxxxxdd.............ddddddddddddddd##",
    "##xxxddddddddddddddddddd.....xxxppdddddddd............dddddppxxxxxxpp.............dddddddddddddpdd##",
    "##xx.....dddddddddddddddp...xxxxppddddddddd...#.m.#ddddddddGpxxxxxxppppppppppppdddddddddddd.....dd##",
    "##pp.....dppddddddddddddppxxxxxxpppdddpppppppp#...#ddddddddpppxxxxpppppppppppppppdppddddddd.....Gp##",
    "##ppp.g..pppddddddddddddpxxxxxxxppppppppppGppp#...#pppddddppppppppppppddpppppppppppppppGpdd..g.ppp##",
    "##ddd...pppdGddddddddddppxxxxxxxpppppppppppppp#...#ppppppppppppppppppddddddpppppppppxpppppd.....pp##",
    "##dddd.ddddddpppdddddddppxxxxxxxxpppppppxxxxxxx333ppppppppppppppppppddddddddpppppppxxxpppppp.ppppp##",
    "####################################################################################################",
    "####################################################################################################"
  ]
};
