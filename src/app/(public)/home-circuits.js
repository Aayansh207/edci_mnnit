// Each layout has its own routing. The x/y coordinates mark a terminal
// on unlit traces or the brightest part of a lit trace in the still design.
const phoneTraces = [
  { path: "M-5 72H30Q38 72 46 80L113 147Q121 155 134 155H205", x: 73, y: 107, color: "cyan" },
  { path: "M-8 125H44Q53 125 63 135L113 185H142", x: 80, y: 152, color: "violet" },
  { path: "M-5 151H25Q36 151 42 157L88 203V231", x: 18, y: 151, color: "blue" },
  { path: "M74 -4V59Q74 74 86 86L109 109", x: 109, y: 109 },
  { path: "M139 0V86Q139 92 145 98L188 141", x: 161, y: 114, color: "gold" },
  { path: "M227 0V85Q227 94 220 101L204 117", x: 204, y: 117 },
  { path: "M391 7L251 147Q243 155 230 155H188", x: 306, y: 92, color: "violet" },
  { path: "M395 108H343Q334 108 324 118L268 174V190", x: 346, y: 108, color: "cyan" },
  { path: "M409 142H357Q348 142 340 150L300 190", x: 319, y: 171, color: "blue" },
  { path: "M390 167L353 204Q346 211 346 223V246", x: 346, y: 246 },
  { path: "M0 233L19 252V295", x: 19, y: 295 },
  { path: "M391 286L370 307V345", x: 370, y: 345 },
  { path: "M-10 575L37 528Q43 522 54 522H110", x: 24, y: 541, color: "violet" },
  { path: "M-10 579H72Q83 579 92 570L143 519", x: 58, y: 579, color: "blue" },
  { path: "M-22 633L55 556Q62 549 71 549H118", x: 43, y: 568, color: "cyan" },
  { path: "M29 725V647Q29 638 37 630L77 590", x: 77, y: 590 },
  { path: "M64 794V679Q64 652 92 624L151 565Q160 556 172 556H220", x: 126, y: 590, color: "blue" },
  { path: "M125 794V645Q125 637 132 630L171 591", x: 171, y: 591 },
  { path: "M222 794V624Q222 615 213 606L187 580", x: 222, y: 630, color: "cyan" },
  { path: "M412 559H321Q313 559 305 551L270 516H202", x: 297, y: 543, color: "gold" },
  { path: "M408 593H344Q335 593 324 582L283 541Q274 532 259 532H187", x: 318, y: 576, color: "violet" },
  { path: "M400 693L330 623Q319 612 319 595V577", x: 319, y: 577 },
  { path: "M332 798V661Q332 653 325 646L233 554Q227 548 218 548H172", x: 278, y: 599, color: "cyan" },
  { path: "M284 795V643Q284 634 277 627L250 600", x: 250, y: 600 },
  { path: "M175 128H148L107 87V-5", x: 131, y: 111, color: "cyan", branch: true },
  { path: "M395 215H369L325 171H298L276 149", x: 318, y: 171, color: "violet", branch: true },
  { path: "M14 421V462L59 507H123L155 539", x: 49, y: 497, color: "blue", branch: true },
  { path: "M254 579H213L175 617V800", x: 193, y: 599, color: "gold", branch: true },
  { path: "M293 551L354 612V673L395 714", x: 354, y: 635, color: "cyan", branch: true },
];

const desktopTraces = [
  { path: "M0 126H122Q138 126 149 136L344 312Q353 320 368 320H500", x: 274, y: 249, color: "cyan" },
  { path: "M273 0V84Q273 160 335 213", x: 335, y: 213 },
  { path: "M377 0V131Q377 147 387 155L516 257", x: 431, y: 190, color: "gold" },
  { path: "M0 273H188Q201 273 212 282L294 355Q304 363 317 363H481", x: 275, y: 338 },
  { path: "M0 318H241Q254 318 266 328L296 355Q304 363 317 363H504", x: 278, y: 339, color: "cyan" },
  { path: "M0 478H144Q156 478 166 469L242 401Q250 394 264 394H533", x: 394, y: 394 },
  { path: "M-4 478H195Q208 478 218 469L295 401Q303 394 315 394H512", x: 261, y: 431, color: "violet" },
  { path: "M0 528H246Q262 528 271 519L349 448Q358 439 375 439H539", x: 308, y: 486, color: "blue" },
  { path: "M108 770L339 565Q414 497 522 491", x: 254, y: 640, color: "blue" },
  { path: "M393 760V608Q393 593 405 583L532 484", x: 532, y: 484 },
  { path: "M950 0V147Q950 162 940 170L835 252", x: 840, y: 247 },
  { path: "M1231 -8L982 208Q932 251 818 271", x: 1086, y: 118, color: "violet" },
  { path: "M1350 230H1094Q1080 230 1071 239L990 311Q980 320 965 320H838", x: 1038, y: 268, color: "blue" },
  { path: "M1350 279H1148Q1133 279 1124 288L1049 355Q1040 363 1028 363H830", x: 1082, y: 326, color: "violet" },
  { path: "M1350 279H1202Q1189 279 1179 288L1104 355Q1095 363 1082 363H899", x: 967, y: 363 },
  { path: "M1350 485H1151Q1139 485 1127 474L1048 402Q1038 394 1024 394H839", x: 1066, y: 420 },
  { path: "M1350 439H1099Q1088 439 1076 428L1048 402Q1038 394 1024 394H824", x: 1067, y: 420, color: "gold" },
  { path: "M1350 631H1205Q1193 631 1183 622L991 447Q981 439 967 439H836", x: 1065, y: 515, color: "violet" },
  { path: "M1070 755V679Q1070 593 1007 548", x: 1007, y: 548 },
  { path: "M966 755V625Q966 613 956 604L821 491", x: 906, y: 562, color: "cyan" },
  { path: "M335 213H276L164 101H123L71 49H-8", x: 194, y: 131, color: "violet", branch: true },
  { path: "M-8 224H62L94 256H179L241 318", x: 112, y: 256, color: "blue", branch: true },
  { path: "M273 363H204L152 415H59L-8 482", x: 178, y: 389, color: "cyan", branch: true },
  { path: "M-8 708H64L155 617V571L198 528", x: 117, y: 655, color: "gold", branch: true },
  { path: "M393 647H334L259 722V765", x: 302, y: 679, color: "violet", branch: true },
  { path: "M1006 187V130L1052 84V-8", x: 1023, y: 113, color: "cyan", branch: true },
  { path: "M1352 63H1276L1169 170H1134", x: 1229, y: 110, color: "blue", branch: true },
  { path: "M1161 336H1264L1310 382H1350", x: 1264, y: 336, color: "violet", branch: true },
  { path: "M1350 586H1221L1175 540H1130L1029 439", x: 1161, y: 540, color: "cyan", branch: true },
  { path: "M1007 548H1046L1110 612V657L1217 764", x: 1110, y: 643, color: "blue", branch: true },
];

const palettes = {
  dark: {
    grid: "#5d7186", cyan: "#3fdefa", violet: "#7779ff", gold: "#ffb245", blue: "#58baf6",
    haze: ["#164c52", "#3f4a8c", "#1b4658", "#333a6d"],
  },
  light: {
    grid: "#7591ab", cyan: "#018eaf", violet: "#524add", gold: "#e28207", blue: "#2874c4",
    haze: ["#8de6ee", "#9faafa", "#99d4f4", "#c2baff"],
  },
};

function halo(ctx, x, y, radius, color, opacity, stretch = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, stretch);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  glow.addColorStop(0, color);
  glow.addColorStop(0.32, color + "a0");
  glow.addColorStop(1, color + "00");
  ctx.globalAlpha *= opacity;
  ctx.fillStyle = glow;
  ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
  ctx.restore();
}

function stroke(ctx, path, color, opacity, width) {
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke(new Path2D(path));
  ctx.restore();
}

// Group the actual copper by color as we draw it. The hover pass can light
// the same geometry without illuminating the background grid or labels.
function drawBranches(ctx, mobile, colors, conductors) {
  const { grid, cyan, violet, blue, gold } = colors;
  const radius = mobile ? 2.1 : 3;

  function wire(path, color, opacity, weight) {
    stroke(ctx, path, color, opacity, weight);
    conductors.get(color).addPath(new Path2D(path));
  }

  function pad(x, y, color = grid) {
    const lit = color !== grid;
    const contacts = conductors.get(color);
    contacts.moveTo(x + radius, y);
    contacts.arc(x, y, radius, 0, Math.PI * 2);
    if (lit) halo(ctx, x, y, radius * 4, color, 0.36);
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.globalAlpha = lit ? 0.92 : 0.7;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
    if (lit) {
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.46, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function branch(x, y, path, color = grid) {
    wire(`M${x} ${y}${path}`, color, color === grid ? 0.57 : 0.44, mobile ? 0.85 : 1.05);
    pad(x, y, color);
  }

  // Square contacts, etched outlines and stepped leads on all four sides.
  function chip(x, y, color) {
    const unit = mobile ? 2.2 : 4;
    for (const size of [6, 4]) {
      const r = size * unit;
      wire(`M${x-r} ${y-r}h${2*r}v${2*r}h${-2*r}Z`, size === 6 ? color : grid, 0.68, 1);
    }
    for (let pin = -3; pin <= 3; pin++) {
      const offset = pin * unit;
      const span = unit * (2 + (Math.abs(pin) % 2));
      for (const side of [-1, 1]) {
        const edge = 6 * unit * side;
        const tint = pin === 0 ? color : grid;
        wire(`M${x + edge} ${y + offset}h${side * span}`, tint, 0.76, 1.25);
        wire(`M${x + offset} ${y + edge}v${side * span}`, tint, 0.76, 1.25);
      }
    }
    halo(ctx, x, y, 5 * unit, color, 0.18);
    pad(x, y, color);
  }

  if (mobile) {
    chip(30, 189, blue);
    chip(353, 535, violet);
    branch(66, 208, "v-8l-11 -11H48", blue);
    branch(321, 508, "v13l14 14", violet);
    branch(195, 99, "V72l-28 -28V-5", cyan);
    branch(206, 85, "V48l28 -28V-5");
    branch(35, 282, "v-25l-41 -41");
    branch(363, 265, "v-31l33 -33", cyan);
    branch(40, 448, "v-27l-46 -46", violet);
    branch(341, 491, "v-35l55 -55");
    branch(196, 621, "v48l-35 35v97", blue);
    for (const n of [0, 7, 14]) {
      branch(124 + n, 607, "l-42 42v152");
      branch(294 + n, 629, "l27 27v145");
    }
    for (const n of [0, 8]) {
      branch(90 + n, 141, "l-40 -40H-5");
      branch(245 + n, 120, "l38 -38V-5");
      branch(302 + n, 202, "l45 -45h50");
      branch(108 + n, 583, "l-59 59v160");
      branch(302 + n, 600, "l-49 -49h-23");
    }
    branch(54, 197, "v-14l-17 -17H-5", blue);
    branch(158, 110, "V70L128 40V-5", gold);
    branch(225, 134, "h-32l-14 -14V84", violet);
    branch(313, 96, "l34 -34h50", cyan);
    branch(42, 226, "v-12L-5 167");
    branch(24, 385, "v-55L-5 301");
    branch(371, 431, "v-45l25 -25", blue);
    branch(377, 521, "h-26l-34 -34");
    branch(117, 538, "H61L-5 604", cyan);
    branch(39, 602, "l-44 44");
    branch(157, 643, "v-38l33 -33", violet);
    branch(267, 624, "v35l32 32v106");
    branch(369, 602, "l26 26", gold);
    pad(73, 107, cyan);
    pad(306, 92, violet);
    pad(58, 579, blue);
    pad(297, 543, gold);
    return;
  }

  chip(116, 201, cyan);
  chip(1242, 540, violet);
  branch(213, 245, "h-21l-44 -44", cyan);
  branch(105, 158, "l11 11");
  branch(163, 248, "h-32l-15 -15", blue);
  branch(1151, 512, "h31l28 28", violet);
  branch(1299, 508, "H1242", blue);
  branch(1281, 604, "v-15l-17 -17h-22");
  for (const n of [-8, 0, 8]) {
    wire(`M84 ${201 + n}h-30l-33 -33H-5`, n ? grid : cyan, 0.53, 1);
    wire(`M1274 ${540 + n}h13l38 -38h25`, n ? grid : violet, 0.53, 1);
  }

  // Bring narrow buses in from above and below, leaving the title clear.
  for (const n of [0, 10, 20]) {
    branch(519 + n, 143, "l-38 -38V-5");
    branch(806 + n, 143, "l38 -38V-5");
    branch(487 + n, 607, "l-34 34v123");
    branch(826 + n, 607, "l34 34v123");
    branch(75, 329 + n, "H42l-47 -47");
    branch(1283, 300 + n, "h22l47 -47");
  }
  branch(621, 158, "h-45l-38 -38V-5", cyan);
  branch(723, 158, "h45l38 -38V-5", violet);
  branch(595, 592, "h-53l-41 41v131", blue);
  branch(749, 592, "h53l41 41v131", gold);
  branch(197, 166, "h-31L130 130");
  branch(178, 293, "h-45l-33 -33H-5", violet);
  branch(301, 277, "h41l31 -31h43", blue);
  branch(255, 435, "h-56l-46 46");
  branch(218, 558, "h28l58 -58h27", cyan);
  branch(149, 595, "h-36l-74 74H-5");
  branch(1195, 137, "h28l55 -55h72", violet);
  branch(1014, 257, "h-59l-28 28h-61", blue);
  branch(1167, 298, "h66l36 -36h81");
  branch(989, 483, "h-32l-26 -26H860");
  branch(1175, 605, "h-34l-57 -57", cyan);
  branch(1312, 694, "h-87l-34 -34");
  for (const n of [0, 12, 24]) {
    branch(222 + n, 236, "l-93 -93h-160");
    branch(348 + n, 189, "l-40 -40V-5");
    branch(227 + n, 385, "l-70 70H-5");
    branch(353 + n, 568, "l-138 138V765");
    branch(1034 + n, 207, "l109 -109V-5");
    branch(1151 + n, 321, "l55 -55h155");
    branch(1113 + n, 510, "l64 64h180");
    branch(1140 + n, 652, "l113 113");
  }
  branch(79, 83, "h-24L-5 23", blue);
  branch(259, 164, "l-64 -64V-5", cyan);
  branch(333, 236, "h-57L166 126");
  branch(466, 179, "l-41 -41V-5", gold);
  branch(494, 165, "l-37 -37V-5");
  branch(55, 189, "H-5", violet);
  branch(202, 304, "h-92l-18 -18H-5", cyan);
  branch(161, 350, "h-86l-18 18H-5", blue);
  branch(174, 494, "h-62l-18 18H-5");
  branch(322, 476, "h-25l-34 34H124");
  branch(119, 572, "H64L-5 641", violet);
  branch(199, 588, "h53l46 -46", blue);
  branch(299, 700, "v-16l45 -45", cyan);
  branch(468, 613, "l-32 32v120");
  branch(899, 169, "l25 -25V-5", violet);
  branch(977, 161, "V-5");
  branch(1168, 88, "l53 -53h130", blue);
  branch(1190, 202, "h46l41 -41h75", cyan);
  branch(1240, 218, "l38 -38h72");
  branch(1111, 381, "h79l22 -22h51", violet);
  branch(1161, 414, "h110l21 -21h60");
  branch(1251, 463, "h-88l-24 -24", gold);
  branch(1213, 525, "l-22 -22h-58");
  branch(1275, 550, "l30 -30h45", cyan);
  branch(1007, 595, "v67l47 47v50", blue);
  branch(1168, 676, "h81l56 56h45", violet);
  branch(1286, 656, "h62");
  pad(241, 318, cyan);
  pad(335, 213, violet);
  pad(198, 528, blue);
  pad(1134, 170, cyan);
  pad(1139, 439, gold);
  pad(1007, 548, violet);
}

function drawGrid(ctx, mobile, width, height, colors) {
  const { grid, haze } = colors;
  function dot(x, y, radius, opacity, ring = false) {
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.fillStyle = ctx.strokeStyle = grid;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    if (ring) ctx.stroke();
    else ctx.fill();
    ctx.restore();
  }

  halo(ctx, width * 0.16, height * 0.245, mobile ? 143 : 332, haze[0], 0.27);
  halo(ctx, width * 0.27, height * 0.29, mobile ? 90 : 183, haze[1], 0.22);
  halo(ctx, width * 0.8, height * 0.74, mobile ? 147 : 313, haze[2], 0.3);
  halo(ctx, width * 0.73, height * 0.69, mobile ? 93 : 167, haze[3], 0.25);

  const step = mobile ? 32.5 : 42;
  for (let x = step / 2; x < width; x += step) {
    stroke(ctx, `M${x} 0V${height}`, grid, 0.105, 0.65);
    for (let y = step / 2; y < height; y += step) dot(x, y, 0.95, 0.42);
  }
  for (let y = step / 2; y < height; y += step) stroke(ctx, `M0 ${y}H${width}`, grid, 0.105, 0.65);
  for (let x = 0; x < width; x += step) stroke(ctx, `M${x} 0V${height}`, grid, 0.2, 0.8);
  for (let y = 0; y < height; y += step) stroke(ctx, `M0 ${y}H${width}`, grid, 0.2, 0.8);

  const crosses = mobile
    ? [[1, 3], [10, 4], [2, 17], [11, 19], [3, 23], [11, 7]]
    : [[2, 2], [30, 2], [8, 9], [24, 9], [2, 16], [30, 16], [14, 4], [20, 4], [14, 14], [20, 14]];
  for (const [x, y] of crosses) {
    stroke(ctx, `M${x * step - 8} ${y * step}h16m-8 -8v16`, grid, 0.9, 1.2);
  }

  const clusters = mobile ? [[69, 764]] : [[94, 611], [1189, 108]];
  const spacing = mobile ? 5 : 9;
  for (const [x, y] of clusters) {
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 5; j++) {
        if (i + j > 7 || (j === 0 && i > 2)) continue;
        dot(x + i * spacing, y + j * spacing, mobile ? 1 : 1.7, 0.25);
      }
    }
  }

  for (const [x, y] of mobile ? [[351, 467], [63, 607]] : [[199, 588], [1134, 170]]) {
    dot(x, y, 3, 0.58);
    dot(x, y, mobile ? 12 : 20, 0.41, true);
    dot(x, y, mobile ? 19 : 30, 0.24, true);
  }
  if (!mobile) {
    ctx.fillStyle = grid;
    ctx.font = "500 8px monospace";
    ctx.fillText("GRID // 01-MNNIT", 65, 405);
    ctx.fillText("E-CELL // DATA_TRACK", 1190, 355);
  }

  const conductors = new Map();
  for (const color of [grid, colors.cyan, colors.violet, colors.gold, colors.blue]) {
    conductors.set(color, new Path2D());
  }
  drawBranches(ctx, mobile, colors, conductors);
  for (const { path, x, y, color, branch } of mobile ? phoneTraces : desktopTraces) {
    const route = conductors.get(color ? colors[color] : grid);
    route.addPath(new Path2D(path));
    stroke(ctx, path, grid, 0.52, branch ? 0.95 : mobile ? 1 : 1.42);
    if (!color) {
      route.moveTo(x + 3, y);
      route.arc(x, y, 3, 0, Math.PI * 2);
      dot(x, y, 6, 0.22);
      dot(x, y, 2.8, 0.73);
    }
  }
  return conductors;
}

function drawHover(ctx, conductors, colors, x, y, radius, strength) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x - radius, y - radius, radius * 2, radius * 2);
  ctx.clip();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const [base, path] of conductors) {
    const color = base === colors.grid ? colors.cyan : base;
    const tint = ctx.createRadialGradient(x, y, 0, x, y, radius);
    tint.addColorStop(0, color);
    tint.addColorStop(0.28, color + "e6");
    tint.addColorStop(0.68, color + "66");
    tint.addColorStop(1, color + "00");
    ctx.strokeStyle = tint;
    for (const [width, opacity] of [[18, 0.06], [10, 0.12], [5, 0.24], [1.9, 0.97]]) {
      ctx.globalAlpha = strength * opacity;
      ctx.lineWidth = width;
      ctx.stroke(path);
    }
  }
  ctx.restore();
}

// Sample by arc length once per layout so the light moves at constant speed
// through bends without querying SVG geometry on every animation frame.
function sampleTrace({ path, x, y }) {
  const curve = document.createElementNS("http://www.w3.org/2000/svg", "path");
  curve.setAttribute("d", path);
  const length = curve.getTotalLength();
  const count = Math.ceil(length / 3);
  let nearest = Infinity;
  let start = 0;
  const points = Array.from({ length: count + 1 }, (_, i) => {
    const point = curve.getPointAtLength(length * i / count);
    const distance = Math.hypot(point.x - x, point.y - y);
    if (distance < nearest) {
      nearest = distance;
      start = i;
    }
    return point;
  });
  return { points, start, count, length };
}

function drawPulse(ctx, mobile, signal, time) {
  const { points, start, count, duration, color } = signal;
  const position = (start + count * time / duration) % count;
  const i = Math.floor(position);
  const a = points[i];
  const b = points[i + 1];
  const t = position - i;
  ctx.save();
  ctx.globalAlpha = Math.min(1, position / 6, (count - position) / 6);
  ctx.translate(a.x + t * (b.x - a.x), a.y + t * (b.y - a.y));
  ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
  if (signal.branch) ctx.scale(0.6, 0.7);
  halo(ctx, 0, 0, mobile ? 34 : 64, color, 0.53, 0.25);
  halo(ctx, 0, 0, mobile ? 19 : 29, color, 0.87, 0.16);
  halo(ctx, 0, 0, mobile ? 8 : 12, "#ffffff", 0.95, 0.18);
  ctx.restore();
}

// Draw the board only on resize or theme changes. The transparent foreground
// contains just the traveling lights, and can stop on any frame.
export function createCircuitBoard(board, lights, mobile, theme) {
  const width = mobile ? 390 : 1344;
  const height = mobile ? 794 : 756;
  const colors = palettes[theme];
  const ctx = board.getContext("2d");
  const overlay = lights.getContext("2d");
  if (!ctx || !overlay) return null;
  ctx.setTransform(board.width / width, 0, 0, board.height / height, 0, 0);
  overlay.setTransform(lights.width / width, 0, 0, lights.height / height, 0, 0);
  const conductors = drawGrid(ctx, mobile, width, height, colors);

  const signals = [];
  for (const trace of mobile ? phoneTraces : desktopTraces) {
    if (!trace.color) continue;
    const color = colors[trace.color];
    const gradient = ctx.createRadialGradient(trace.x, trace.y, 0, trace.x, trace.y, mobile ? 123 : 320);
    gradient.addColorStop(0, color);
    gradient.addColorStop(0.43, color + "ba");
    gradient.addColorStop(1, color + "00");
    stroke(ctx, trace.path, gradient, trace.branch ? 0.76 : 0.95, trace.branch ? 1 : mobile ? 1.23 : 1.65);
    stroke(ctx, trace.path, gradient, 0.063, mobile ? 3 : 6);
    const route = sampleTrace(trace);
    const speed = (mobile ? 21 : 48) * (1 + (signals.length % 5) * 0.09);
    signals.push({ ...route, color, branch: trace.branch, duration: route.length / speed });
  }

  return (time, hover = null) => {
    overlay.clearRect(0, 0, width, height);
    if (hover?.strength > 0.01) {
      drawHover(overlay, conductors, colors, hover.x * width, hover.y * height, mobile ? 72 : 145, hover.strength);
    }
    for (const signal of signals) drawPulse(overlay, mobile, signal, time);
  };
}
