// Hand-placed geography for the city view: parks, industry, expressways,
// diagonal streets and landmarks. Everything is [lat, lon]; boxes are
// [south, north, west, east]. Positions are approximate, good to a block or so.

export const PARKS = [
  { box: [41.8670, 41.8845, -87.6245, -87.6000], name: "Grant Park" },
  { box: [41.8985, 41.9075, -87.7085, -87.6985], name: "Humboldt Park" },
  { box: [41.8795, 41.8875, -87.7225, -87.7130], name: "Garfield Park" },
  { box: [41.8565, 41.8655, -87.7065, -87.6960], name: "Douglass Park" },
  { box: [41.8690, 41.8790, -87.7735, -87.7625], name: "Columbus Park" },
  { box: [41.7870, 41.8030, -87.6230, -87.6085], name: "Washington Park" },
  { box: [41.7855, 41.7895, -87.6085, -87.5880], name: "Midway Plaisance" },
  { box: [41.7640, 41.7760, -87.7050, -87.6890], name: "Marquette Park" },
  { box: [41.8275, 41.8340, -87.6780, -87.6690], name: "McKinley Park" },
  { box: [41.7950, 41.8000, -87.6630, -87.6550], name: "Sherman Park" },
  { box: [41.8815, 41.8860, -87.6700, -87.6655], name: "Union Park" },
  { box: [41.9530, 41.9620, -87.6950, -87.6870], name: "Horner Park" },
  { box: [41.9600, 41.9640, -87.6880, -87.6840], name: "Welles Park" },
  { box: [41.9070, 41.9110, -87.6790, -87.6750], name: "Wicker Park" },
  { box: [41.9525, 41.9625, -87.6640, -87.6555], name: "Graceland Cemetery", cemetery: true },
  { box: [41.9830, 41.9960, -87.6855, -87.6710], name: "Rosehill Cemetery", cemetery: true },
  { box: [41.7760, 41.7860, -87.6060, -87.5950], name: "Oak Woods Cemetery", cemetery: true },
  { box: [41.9780, 41.9880, -87.7330, -87.7200], name: "Bohemian National Cemetery", cemetery: true },
  { box: [41.8620, 41.8760, -87.8270, -87.8100], name: "Forest Home Cemetery", cemetery: true },
  { box: [42.0130, 42.0200, -87.6790, -87.6700], name: "Calvary Cemetery", cemetery: true },
];

// How deep the lakefront parks run inland from the shore, in meters, by
// latitude. Lincoln Park and Jackson Park are wide; the Gold Coast and
// Rogers Park are a beach and a seawall.
export const LAKEFRONT = [
  [41.700, 70], [41.762, 70], [41.767, 850], [41.790, 850], [41.796, 320],
  [41.840, 280], [41.866, 300], [41.886, 300], [41.889, 90], [41.903, 70],
  [41.907, 330], [41.920, 560], [41.975, 560], [41.985, 240], [41.989, 50],
  [42.020, 50], [42.030, 110], [42.080, 110],
];

export const AIRPORTS = [
  {
    name: "O'Hare", box: [41.9600, 41.9960, -87.9400, -87.8850],
    runways: [
      [[41.9925, -87.9380], [41.9925, -87.8960]],
      [[41.9840, -87.9350], [41.9840, -87.8900]],
      [[41.9665, -87.9380], [41.9665, -87.8880]],
      [[41.9625, -87.9300], [41.9625, -87.8950]],
      [[41.9950, -87.9150], [41.9620, -87.8880]],
    ],
    terminals: [
      [41.9760, 41.9815, -87.9095, -87.8985],
      [41.9740, 41.9765, -87.9070, -87.9000],
      [41.9800, 41.9840, -87.9030, -87.8975],
    ],
  },
  {
    name: "Midway", box: [41.7775, 41.7945, -87.7660, -87.7400],
    runways: [
      [[41.7800, -87.7620], [41.7930, -87.7440]],
      [[41.7930, -87.7620], [41.7800, -87.7440]],
      [[41.7795, -87.7560], [41.7935, -87.7560]],
    ],
    terminals: [[41.7840, 41.7870, -87.7440, -87.7410]],
  },
];

export const INDUSTRY = [
  [41.8950, 41.9250, -87.6650, -87.6480],
  [41.8850, 41.8920, -87.7000, -87.6500],
  [41.8350, 41.8580, -87.6900, -87.6400],
  [41.8050, 41.8250, -87.6750, -87.6400],
  [41.7700, 41.8000, -87.7600, -87.7200],
  [41.8200, 41.8400, -87.7600, -87.6900],
  [41.9150, 41.9350, -87.6900, -87.6650],
  [41.9500, 42.0000, -87.8850, -87.8600],
  [41.8650, 41.8800, -87.7000, -87.6800],
];

export const RAILYARDS = [
  [41.8560, 41.8770, -87.6405, -87.6365],
  [41.8830, 41.8860, -87.6430, -87.6385],
  [41.8380, 41.8480, -87.6620, -87.6480],
];

// The Loop and the downtown neighborhoods around it.
export const LOOP = [41.8725, 41.8890, -87.6420, -87.6245];
export const CORE = [
  [41.8890, 41.9040, -87.6450, -87.6170],
  [41.8780, 41.8900, -87.6600, -87.6420],
  [41.8600, 41.8725, -87.6420, -87.6230],
  [41.9030, 41.9100, -87.6350, -87.6230],
  [42.0430, 42.0520, -87.6880, -87.6770],
  [41.8840, 41.8900, -87.6245, -87.6150],
];

export const EXPRESSWAYS = [
  // Kennedy
  [[41.8760, -87.6445], [41.8925, -87.6447], [41.9050, -87.6475], [41.9150, -87.6590], [41.9250, -87.6725],
   [41.9320, -87.6860], [41.9400, -87.7030], [41.9520, -87.7280], [41.9660, -87.7450], [41.9770, -87.7750],
   [41.9850, -87.8000], [41.9900, -87.8400], [41.9830, -87.8700], [41.9770, -87.9000]],
  // Dan Ryan
  [[41.8760, -87.6445], [41.8650, -87.6445], [41.8550, -87.6370], [41.8480, -87.6310], [41.8000, -87.6302],
   [41.7500, -87.6300], [41.7200, -87.6270]],
  // Eisenhower
  [[41.8760, -87.6445], [41.8755, -87.6600], [41.8755, -87.7000], [41.8740, -87.7400], [41.8730, -87.8000],
   [41.8720, -87.8400]],
  // Stevenson
  [[41.8560, -87.6230], [41.8550, -87.6370], [41.8470, -87.6600], [41.8350, -87.6800], [41.8150, -87.7100],
   [41.8000, -87.7400], [41.7900, -87.7800]],
  // Edens
  [[41.9660, -87.7450], [41.9800, -87.7400], [42.0000, -87.7450], [42.0300, -87.7500], [42.0600, -87.7550]],
];

export const DIAGONALS = [
  // Milwaukee
  [[41.8855, -87.6476], [41.9000, -87.6650], [41.9100, -87.6770], [41.9240, -87.6990], [41.9400, -87.7220],
   [41.9530, -87.7380], [41.9700, -87.7620], [41.9850, -87.7860]],
  // Ogden
  [[41.8930, -87.6550], [41.8800, -87.6700], [41.8660, -87.6900], [41.8520, -87.7150], [41.8400, -87.7400]],
  // Archer
  [[41.8560, -87.6320], [41.8450, -87.6500], [41.8300, -87.6750], [41.8150, -87.7000], [41.8000, -87.7300],
   [41.7900, -87.7600]],
  // Lincoln
  [[41.9120, -87.6345], [41.9300, -87.6500], [41.9450, -87.6680], [41.9600, -87.6850], [41.9750, -87.6950],
   [41.9900, -87.7080], [42.0100, -87.7300]],
  // Clark
  [[41.9000, -87.6310], [41.9140, -87.6340], [41.9320, -87.6440], [41.9500, -87.6550], [41.9700, -87.6680],
   [41.9900, -87.6700], [42.0150, -87.6760]],
  // Elston
  [[41.8930, -87.6550], [41.9150, -87.6680], [41.9350, -87.6900], [41.9550, -87.7200], [41.9700, -87.7400]],
  // Vincennes / South Chicago are left out: they'd mostly run through park.
];

// Landmarks are built from simple solids. Sizes are meters; `at` is the
// footprint centre. Each part: box (dx, dy offsets from centre, w east-west,
// d north-south, z0, h), cyl (r), wheel, spire.
export const LANDMARKS = [
  {
    name: "Willis Tower", at: [41.8789, -87.6359], foot: [70, 70],
    parts: (() => {
      const hs = [[270, 368, 368], [368, 442, 442], [205, 205, 270]];
      const out = [];
      hs.forEach((row, r) => row.forEach((h, c) => out.push({
        t: "box", dx: (c - 1) * 23, dy: (r - 1) * 23, w: 23, d: 23, h, style: "dark",
      })));
      out.push({ t: "spire", dx: 4, dy: -3, z0: 442, h: 85 }, { t: "spire", dx: 19, dy: -3, z0: 442, h: 80 });
      return out;
    })(),
  },
  {
    name: "John Hancock Center", at: [41.8988, -87.6229], foot: [56, 84],
    parts: [
      { t: "frustum", w: 50, d: 80, tw: 30, td: 48, h: 344, style: "dark", xbrace: 5 },
      { t: "spire", dx: -6, dy: 0, z0: 344, h: 105 }, { t: "spire", dx: 6, dy: 0, z0: 344, h: 95 },
    ],
  },
  {
    name: "Aon Center", at: [41.8853, -87.6216], foot: [62, 62],
    parts: [{ t: "box", w: 59, d: 59, h: 346, style: "white" }],
  },
  {
    name: "Trump Tower", at: [41.8889, -87.6264], foot: [80, 48],
    parts: [
      { t: "box", w: 75, d: 45, h: 120, style: "silver" },
      { t: "box", w: 64, d: 38, z0: 120, h: 80, style: "silver" },
      { t: "box", w: 54, d: 31, z0: 200, h: 100, style: "silver" },
      { t: "box", w: 40, d: 24, z0: 300, h: 60, style: "silver" },
      { t: "spire", z0: 360, h: 63 },
    ],
  },
  {
    name: "Marina City", at: [41.8879, -87.6286], foot: [80, 40],
    parts: [
      { t: "cyl", dx: -21, r: 16, h: 179, color: "#efeadf", scallop: 3.1 },
      { t: "cyl", dx: 21, r: 16, h: 179, color: "#efeadf", scallop: 3.1 },
    ],
  },
  {
    name: "Merchandise Mart", at: [41.8885, -87.6355], foot: [190, 95],
    parts: [
      { t: "box", w: 190, d: 95, h: 80, color: "#c7ad86", roof: "#9a958c", fh: 4.6 },
      { t: "box", w: 34, d: 34, z0: 80, h: 24, color: "#c7ad86", roof: "#8a6b4a", fh: 4.6 },
    ],
  },
  {
    name: "Lake Point Tower", at: [41.8917, -87.6146], foot: [62, 62],
    parts: [{ t: "cyl", r: 28, h: 197, color: "#4a4038", glass: true }],
  },
  {
    name: "Water Tower", at: [41.8972, -87.6244], foot: [14, 14],
    parts: [
      { t: "box", w: 14, d: 14, h: 18, color: "#e3d3a8", roof: "#cdbb8d" },
      { t: "box", w: 6, d: 6, z0: 18, h: 26, color: "#e3d3a8", roof: "#7a8a6a" },
      { t: "spire", z0: 44, h: 8, color: "#7a8a6a" },
    ],
  },
  {
    name: "Wrigley Field", at: [41.9484, -87.6553], foot: [170, 170],
    field: { w: 150, d: 150, diamond: "sw" },
    parts: [
      { t: "box", dx: -72, dy: 0, w: 26, d: 170, h: 24, color: "#8a3d2e", roof: "#2f6b45" },
      { t: "box", dx: 0, dy: 72, w: 170, d: 26, h: 18, color: "#8a3d2e", roof: "#2f6b45" },
      { t: "box", dx: 75, dy: -20, w: 20, d: 130, h: 10, color: "#7b8a5a", roof: "#3e7a4c" },
      { t: "box", dx: 10, dy: -75, w: 130, d: 20, h: 10, color: "#7b8a5a", roof: "#3e7a4c" },
      { t: "box", dx: 70, dy: -76, w: 14, d: 4, z0: 10, h: 14, color: "#2f5a3a", roof: "#e0d8c0" },
    ],
  },
  {
    name: "Soldier Field", at: [41.8623, -87.6167], foot: [190, 250],
    field: { w: 75, d: 120 },
    parts: [
      { t: "box", dx: -60, dy: 0, w: 40, d: 200, h: 32, color: "#cfc7b5", roof: "#8e9aa6" },
      { t: "box", dx: 60, dy: 0, w: 40, d: 200, h: 26, color: "#cfc7b5", roof: "#8e9aa6" },
      { t: "box", dx: 0, dy: -86, w: 80, d: 28, h: 14, color: "#cfc7b5", roof: "#8e9aa6" },
      { t: "box", dx: 0, dy: 86, w: 80, d: 28, h: 14, color: "#cfc7b5", roof: "#8e9aa6" },
    ],
  },
  {
    name: "Guaranteed Rate Field", at: [41.8300, -87.6339], foot: [200, 200],
    field: { w: 150, d: 150, diamond: "sw" },
    parts: [
      { t: "box", dx: -85, dy: 0, w: 30, d: 190, h: 30, color: "#5d6472", roof: "#3c4250" },
      { t: "box", dx: 0, dy: 85, w: 190, d: 30, h: 24, color: "#5d6472", roof: "#3c4250" },
    ],
  },
  {
    name: "United Center", at: [41.8807, -87.6742], foot: [185, 150],
    parts: [{ t: "box", w: 180, d: 145, h: 38, color: "#b9a084", roof: "#d6d3cc", fh: 6 }],
  },
  {
    name: "Field Museum", at: [41.8663, -87.6170], foot: [230, 130],
    parts: [
      { t: "box", w: 230, d: 120, h: 26, color: "#ece6d8", roof: "#c5bfb3", columns: true },
      { t: "box", w: 60, d: 50, z0: 26, h: 8, color: "#ece6d8", roof: "#7aa08c" },
    ],
  },
  {
    name: "Shedd Aquarium", at: [41.8676, -87.6140], foot: [110, 100],
    parts: [
      { t: "box", w: 100, d: 90, h: 20, color: "#ece6d8", roof: "#c5bfb3", columns: true },
      { t: "cyl", r: 14, z0: 20, h: 10, color: "#ece6d8", dome: "#7aa08c" },
    ],
  },
  {
    name: "Navy Pier", at: [41.8918, -87.6068], foot: [1000, 90], pier: true,
    parts: [
      { t: "box", dx: -380, w: 120, d: 70, h: 16, color: "#d9cfbc", roof: "#b8644a" },
      { t: "box", dx: 30, w: 600, d: 34, h: 10, color: "#e4dccb", roof: "#9aa3a8" },
      { t: "box", dx: 430, w: 90, d: 70, h: 18, color: "#d9cfbc", roof: "#b8644a" },
      { t: "wheel", dx: -150, dy: 20, r: 30, z: 36 },
    ],
  },
  {
    name: "Buckingham Fountain", at: [41.8758, -87.6189], foot: [90, 90],
    pool: 40,
    parts: [
      { t: "cyl", r: 12, h: 3, color: "#e7decb", water: true },
      { t: "cyl", r: 7, z0: 3, h: 4, color: "#e7decb", water: true },
      { t: "cyl", r: 3.5, z0: 7, h: 3, color: "#e7decb", water: true },
    ],
  },
  {
    name: "Cloud Gate", at: [41.8827, -87.6233], foot: [20, 12],
    parts: [{ t: "bean" }],
  },
];
