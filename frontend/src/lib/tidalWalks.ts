export interface TidalWalk {
  id: string; name: string; from: string; lat: number; lon: number; each_side: number;
  distance: string; about: string; rule: string; official: string; official_label: string;
}

export const TIDAL_WALKS: TidalWalk[] = [
  { id: "st-michaels-mount", name: "St Michael's Mount", from: "Marazion, Cornwall", lat: 50.1206, lon: -5.4777, each_side: 2,
    distance: "about 400 m, 15 minutes", about: "a cobbled causeway across the sand to the castle on its rock island",
    rule: "the causeway is usually open for about 4 hours around low tide", official: "https://stmichaelsmount.co.uk/getting-here/walking/", official_label: "St Michael's Mount access times" },
  { id: "elizabeth-castle", name: "Elizabeth Castle", from: "West Park, St Helier, Jersey", lat: 49.1838, lon: -2.1236, each_side: 2,
    distance: "about 1.1 km, 15 to 20 minutes", about: "a causeway over the sands of St Aubin's Bay to the 16th-century castle",
    rule: "the causeway covers very quickly on a rising tide", official: "https://www.ports.je/jerseycoastguard/on-the-coast/elizabeth-castle-causeway/", official_label: "Ports of Jersey causeway calculator" },
  { id: "seymour-tower", name: "Seymour Tower", from: "La Rocque, Grouville, Jersey", lat: 49.1647, lon: -2.0327, each_side: 1.5,
    distance: "about 2 km over sand, rock and gullies", about: "an 18th-century tower far out on the reefs, reachable only at big low tides",
    rule: "only walk out with a licensed guide: the tide floods the gullies behind you", official: "https://www.jerseywalkadventures.co.uk", official_label: "Jersey Walk Adventures guided walks" },
  { id: "burgh-island", name: "Burgh Island", from: "Bigbury-on-Sea, Devon", lat: 50.2811, lon: -3.8923, each_side: 2,
    distance: "about 250 m of sand", about: "a sand bar to the island and its art deco hotel; the sea tractor runs at high tide",
    rule: "the sand bar covers as the tide rises", official: "https://www.burghisland.com", official_label: "Burgh Island" },
  { id: "lihou-island", name: "Lihou Island", from: "L'Erée, Guernsey", lat: 49.4516, lon: -2.6506, each_side: 1.5,
    distance: "about 500 m, allow 20 minutes", about: "a stone causeway to a tiny island with priory ruins and rock pools",
    rule: "only cross in the published opening times and leave 20 minutes before closing", official: "https://gov.gg/lihou", official_label: "States of Guernsey Lihou opening times" },
];
