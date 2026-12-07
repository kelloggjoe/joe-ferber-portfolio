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

// Downtown Evanston, Northwestern's lakefront campus, and the line south of
// which Evanston's big old houses give way to Chicago's.
export const EVANSTON_CORE = [42.0440, 42.0520, -87.6870, -87.6780];
export const CAMPUS = [42.0495, 42.0680, -87.6795, -87.6700];
export const EVANSTON_SOUTH = 42.0190;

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
  // ---- More of downtown
  {
    name: "St. Regis Chicago", at: [41.8868, -87.6185], foot: [60, 36],
    parts: [
      { t: "box", w: 54, d: 30, h: 120, color: "#6faeb4", mat: "glass" },
      { t: "box", dx: 3, w: 48, d: 26, z0: 120, h: 110, color: "#6faeb4", mat: "glass" },
      { t: "box", dx: -2, w: 42, d: 22, z0: 230, h: 133, color: "#6faeb4", mat: "glass" },
    ],
  },
  {
    name: "Two Prudential Plaza", at: [41.8847, -87.6228], foot: [44, 44],
    parts: [
      { t: "box", w: 40, d: 40, h: 228, color: "#d3ccbf", mat: "concrete" },
      { t: "box", w: 30, d: 30, z0: 228, h: 22, color: "#d3ccbf", mat: "concrete", roofT: "hip", rh: 34, roof: "#cfc9bd" },
      { t: "spire", z0: 284, h: 20 },
    ],
  },
  {
    name: "One Prudential Plaza", at: [41.8837, -87.6232], foot: [62, 36],
    parts: [{ t: "box", w: 58, d: 32, h: 183, color: "#cbc3b1", mat: "concrete" }, { t: "spire", dx: 10, z0: 183, h: 50 }],
  },
  {
    name: "Aqua", at: [41.8865, -87.6197], foot: [40, 40],
    parts: [{ t: "box", w: 38, d: 38, h: 262, color: "#e9ece8", mat: "white" }],
  },
  {
    name: "Wrigley Building", at: [41.8892, -87.6245], foot: [60, 40],
    parts: [
      { t: "box", w: 55, d: 34, h: 45, color: "#f3efe4", mat: "white" },
      { t: "box", dx: -12, w: 18, d: 18, z0: 45, h: 36, color: "#f3efe4", mat: "white" },
      { t: "box", dx: -12, w: 11, d: 11, z0: 81, h: 10, color: "#f3efe4", mat: "white", roofT: "hip", rh: 9, roof: "#c2a865" },
    ],
  },
  {
    name: "Tribune Tower", at: [41.8904, -87.6234], foot: [46, 40],
    parts: [
      { t: "box", w: 44, d: 38, h: 92, color: "#d8ccad", fh: 4 },
      { t: "box", w: 28, d: 26, z0: 92, h: 30, color: "#d8ccad", fh: 4 },
      { t: "spire", dx: -12, dy: -11, z0: 122, h: 14, color: "#d8ccad" }, { t: "spire", dx: 12, dy: -11, z0: 122, h: 14, color: "#d8ccad" },
      { t: "spire", dx: -12, dy: 11, z0: 122, h: 14, color: "#d8ccad" }, { t: "spire", dx: 12, dy: 11, z0: 122, h: 14, color: "#d8ccad" },
    ],
  },
  {
    name: "Chicago Board of Trade", at: [41.8779, -87.6324], foot: [56, 46],
    parts: [
      { t: "box", w: 54, d: 44, h: 118, color: "#cfc2a0", fh: 4 },
      { t: "box", w: 34, d: 30, z0: 118, h: 26, color: "#cfc2a0", fh: 4 },
      { t: "box", w: 20, d: 18, z0: 144, h: 8, color: "#cfc2a0", roofT: "hip", rh: 24, roof: "#5f7a6a" },
      { t: "spire", z0: 176, h: 9, color: "#d8c27a" },
    ],
  },
  {
    name: "311 South Wacker", at: [41.8773, -87.6360], foot: [56, 56],
    parts: [
      { t: "box", w: 54, d: 54, h: 218, color: "#d6b9a5", mat: "concrete" },
      { t: "box", w: 40, d: 40, z0: 218, h: 44, color: "#d6b9a5", mat: "concrete" },
      { t: "cyl", r: 17, z0: 262, h: 30, color: "#e9f1f5", glass: true },
    ],
  },
  {
    name: "Franklin Center", at: [41.8806, -87.6350], foot: [52, 52],
    parts: [
      { t: "box", w: 50, d: 50, h: 200, color: "#a2705c" },
      { t: "box", w: 36, d: 36, z0: 200, h: 60, color: "#a2705c" },
      { t: "box", w: 24, d: 24, z0: 260, h: 44, color: "#a2705c" },
      { t: "spire", dx: -9, dy: -9, z0: 304, h: 12 }, { t: "spire", dx: 9, dy: -9, z0: 304, h: 12 },
      { t: "spire", dx: -9, dy: 9, z0: 304, h: 12 }, { t: "spire", dx: 9, dy: 9, z0: 304, h: 12 },
    ],
  },
  {
    name: "Chase Tower", at: [41.8814, -87.6297], foot: [62, 40],
    parts: [{ t: "box", w: 60, d: 38, h: 259, color: "#bdb6a8", mat: "concrete" }],
  },
  {
    name: "Daley Center", at: [41.8842, -87.6310], foot: [64, 42],
    parts: [{ t: "box", w: 60, d: 40, h: 198, color: "#7a4a33", mat: "dark", fh: 5.5 }],
  },
  {
    name: "CNA Center", at: [41.8770, -87.6247], foot: [52, 36],
    parts: [{ t: "box", w: 50, d: 34, h: 183, color: "#b53a2c", mat: "concrete" }],
  },
  {
    name: "Water Tower Place", at: [41.8977, -87.6224], foot: [72, 52],
    parts: [
      { t: "box", w: 70, d: 50, h: 40, color: "#e4dfd4", mat: "white" },
      { t: "box", dx: 12, w: 40, d: 38, z0: 40, h: 222, color: "#e4dfd4", mat: "white" },
    ],
  },
  {
    name: "900 North Michigan", at: [41.8996, -87.6248], foot: [56, 46],
    parts: [
      { t: "box", w: 54, d: 44, h: 262, color: "#d9cdb2", mat: "concrete" },
      ...[[-18, -14], [18, -14], [-18, 14], [18, 14]].map(([dx, dy]) => (
        { t: "box", dx, dy, w: 10, d: 10, z0: 262, h: 4, color: "#e6ddc8", roofT: "hip", rh: 12, roof: "#e6ddc8" })),
    ],
  },
  {
    name: "Art Institute of Chicago", at: [41.8796, -87.6237], foot: [120, 62],
    parts: [{ t: "box", w: 118, d: 58, h: 22, color: "#e3dbc8", roof: "#7a9a86", columns: true }],
  },
  {
    name: "Union Station", at: [41.8787, -87.6403], foot: [100, 70],
    parts: [{ t: "box", w: 98, d: 68, h: 30, color: "#d6cdb6", roof: "#9aa7a3", columns: true }],
  },
  {
    name: "NEMA Chicago", at: [41.8673, -87.6245], foot: [34, 34],
    parts: [{ t: "box", w: 32, d: 32, h: 271, color: "#e6e9ea", mat: "white" }],
  },
  {
    name: "One Museum Park", at: [41.8668, -87.6230], foot: [36, 36],
    parts: [{ t: "box", w: 34, d: 34, h: 221, color: "#a9c2d2", mat: "glass" }],
  },

  // ---- Evanston
  {
    name: "Grosse Point Lighthouse", at: [42.0638, -87.6797], foot: [30, 24],
    parts: [
      { t: "box", dx: -10, w: 14, d: 10, h: 7, color: "#e9e2d0", roofT: "gable", rh: 4, roof: "#8b4a3a" },
      { t: "cyl", dx: 6, r: 3.6, h: 30, color: "#f4f1ea" },
      { t: "cyl", dx: 6, r: 2.6, z0: 30, h: 4, color: "#3d4148", glass: true, dome: "#b33a2e" },
    ],
  },
  {
    name: "Deering Library", at: [42.0524, -87.6743], foot: [74, 30],
    parts: [
      { t: "box", w: 70, d: 24, h: 18, color: "#d9cfb3", roofT: "gable", rh: 10, roof: "#5a6470", fh: 5 },
      { t: "box", dx: 0, dy: 10, w: 13, d: 10, h: 30, color: "#d9cfb3", roofT: "hip", rh: 6, roof: "#5a6470", fh: 5 },
    ],
  },
  {
    name: "Alice Millar Chapel", at: [42.0505, -87.6772], foot: [24, 56],
    parts: [
      { t: "box", w: 18, d: 44, h: 17, color: "#cbbfa3", roofT: "gable", rh: 10, roof: "#5a6470", fh: 6 },
      { t: "box", dy: 25, w: 9, d: 9, h: 40, color: "#cbbfa3", fh: 6 },
      { t: "spire", dy: 25, z0: 40, h: 14, color: "#cbbfa3" },
    ],
  },
  {
    name: "University Hall", at: [42.0511, -87.6757], foot: [24, 38],
    parts: [
      { t: "box", w: 20, d: 34, h: 15, color: "#cdbf9a", roofT: "gable", rh: 8, roof: "#5a6470", fh: 5 },
      { t: "box", dy: 18, w: 8, d: 8, h: 30, color: "#cdbf9a", roofT: "hip", rh: 8, roof: "#5a6470", fh: 5 },
    ],
  },
  {
    name: "Ryan Field", at: [42.0656, -87.6923], foot: [150, 200],
    field: { w: 60, d: 110 },
    parts: [
      { t: "box", dx: -55, w: 34, d: 170, h: 22, color: "#5b3d82", roof: "#8b8f96" },
      { t: "box", dx: 55, w: 34, d: 170, h: 18, color: "#5b3d82", roof: "#8b8f96" },
    ],
  },
  {
    name: "Welsh-Ryan Arena", at: [42.0640, -87.6890], foot: [90, 76],
    parts: [{ t: "box", w: 86, d: 72, h: 22, color: "#a5724f", roof: "#c9c6be", fh: 6 }],
  },
];
