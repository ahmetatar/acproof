// typed-markdown with its project layer. Bundled third-party licenses: LICENSES.md
var __defProp = Object.defineProperty;
var __export = (target2, all2) => {
  for (var name in all2)
    __defProp(target2, name, { get: all2[name], enumerable: true });
};

// src/source.js
var BOM = 65279;
var REPLACEMENT = 65533;
function isSuspicious(cp) {
  return cp === 160 || // no-break space
  cp === 173 || // soft hyphen
  cp === 6158 || // Mongolian vowel separator
  cp >= 8192 && cp <= 8207 || // typographic spaces, zero-width, LRM/RLM
  cp >= 8232 && cp <= 8239 || // line/paragraph separators, bidi embeddings, narrow NBSP
  cp >= 8287 && cp <= 8303 || // medium math space, word joiner, invisible operators, bidi isolates
  cp === 12288 || // ideographic space
  cp === BOM || // only reaches here when it is not the first character
  cp < 32 && cp !== 9 && cp !== 10 && cp !== 13 || // C0 controls other than tab and line endings
  cp >= 127 && cp <= 159;
}
function decode(input) {
  let text5 = typeof input === "string" ? input : new TextDecoder("utf-8", { ignoreBOM: true }).decode(input);
  const bom = text5.charCodeAt(0) === BOM;
  if (bom) text5 = text5.slice(1);
  const suspicious = [];
  const issues = [];
  let lf = 0;
  let crlf = 0;
  let cr = 0;
  for (let i = 0; i < text5.length; i++) {
    const c = text5.charCodeAt(i);
    if (c === 10) {
      lf++;
    } else if (c === 13) {
      if (text5.charCodeAt(i + 1) === 10) {
        crlf++;
        i++;
      } else {
        cr++;
      }
    } else if (c === REPLACEMENT) {
      issues.push({ code: "invalid-utf8", offset: i });
    } else if (isSuspicious(c)) {
      suspicious.push({ offset: i, codePoint: c });
    }
  }
  let eol = "\n";
  if (crlf > lf && crlf >= cr) eol = "\r\n";
  else if (cr > lf && cr > crlf) eol = "\r";
  return { text: text5, bom, eol, lineStarts: lineStartsOf(text5), suspicious, issues };
}
function lineStartsOf(text5) {
  const starts = [0];
  for (let i = 0; i < text5.length; i++) {
    const c = text5.charCodeAt(i);
    if (c === 13 && text5.charCodeAt(i + 1) === 10) i++;
    if (c === 10 || c === 13) starts.push(i + 1);
  }
  return starts;
}
function pointAt(source, offset) {
  const o = Math.max(0, Math.min(offset, source.text.length));
  const starts = source.lineStarts;
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = lo + hi + 1 >> 1;
    if (starts[mid] <= o) lo = mid;
    else hi = mid - 1;
  }
  return { line: lo + 1, column: o - starts[lo] + 1, offset: o };
}
function encode(source, text5 = source.text) {
  return source.bom ? "\uFEFF" + text5 : text5;
}

// src/vendor/mdast.js
var __defProp2 = Object.defineProperty;
var __export2 = (target2, all2) => {
  for (var name in all2)
    __defProp2(target2, name, { get: all2[name], enumerable: true });
};
var emptyOptions = {};
function toString(value, options) {
  const settings = options || emptyOptions;
  const includeImageAlt = typeof settings.includeImageAlt === "boolean" ? settings.includeImageAlt : true;
  const includeHtml = typeof settings.includeHtml === "boolean" ? settings.includeHtml : true;
  return one(value, includeImageAlt, includeHtml);
}
function one(value, includeImageAlt, includeHtml) {
  if (node(value)) {
    if ("value" in value) {
      return value.type === "html" && !includeHtml ? "" : value.value;
    }
    if (includeImageAlt && "alt" in value && value.alt) {
      return value.alt;
    }
    if ("children" in value) {
      return all(value.children, includeImageAlt, includeHtml);
    }
  }
  if (Array.isArray(value)) {
    return all(value, includeImageAlt, includeHtml);
  }
  return "";
}
function all(values, includeImageAlt, includeHtml) {
  const result = [];
  let index2 = -1;
  while (++index2 < values.length) {
    result[index2] = one(values[index2], includeImageAlt, includeHtml);
  }
  return result.join("");
}
function node(value) {
  return Boolean(value && typeof value === "object");
}
var characterEntities = {
  AElig: "\xC6",
  AMP: "&",
  Aacute: "\xC1",
  Abreve: "\u0102",
  Acirc: "\xC2",
  Acy: "\u0410",
  Afr: "\u{1D504}",
  Agrave: "\xC0",
  Alpha: "\u0391",
  Amacr: "\u0100",
  And: "\u2A53",
  Aogon: "\u0104",
  Aopf: "\u{1D538}",
  ApplyFunction: "\u2061",
  Aring: "\xC5",
  Ascr: "\u{1D49C}",
  Assign: "\u2254",
  Atilde: "\xC3",
  Auml: "\xC4",
  Backslash: "\u2216",
  Barv: "\u2AE7",
  Barwed: "\u2306",
  Bcy: "\u0411",
  Because: "\u2235",
  Bernoullis: "\u212C",
  Beta: "\u0392",
  Bfr: "\u{1D505}",
  Bopf: "\u{1D539}",
  Breve: "\u02D8",
  Bscr: "\u212C",
  Bumpeq: "\u224E",
  CHcy: "\u0427",
  COPY: "\xA9",
  Cacute: "\u0106",
  Cap: "\u22D2",
  CapitalDifferentialD: "\u2145",
  Cayleys: "\u212D",
  Ccaron: "\u010C",
  Ccedil: "\xC7",
  Ccirc: "\u0108",
  Cconint: "\u2230",
  Cdot: "\u010A",
  Cedilla: "\xB8",
  CenterDot: "\xB7",
  Cfr: "\u212D",
  Chi: "\u03A7",
  CircleDot: "\u2299",
  CircleMinus: "\u2296",
  CirclePlus: "\u2295",
  CircleTimes: "\u2297",
  ClockwiseContourIntegral: "\u2232",
  CloseCurlyDoubleQuote: "\u201D",
  CloseCurlyQuote: "\u2019",
  Colon: "\u2237",
  Colone: "\u2A74",
  Congruent: "\u2261",
  Conint: "\u222F",
  ContourIntegral: "\u222E",
  Copf: "\u2102",
  Coproduct: "\u2210",
  CounterClockwiseContourIntegral: "\u2233",
  Cross: "\u2A2F",
  Cscr: "\u{1D49E}",
  Cup: "\u22D3",
  CupCap: "\u224D",
  DD: "\u2145",
  DDotrahd: "\u2911",
  DJcy: "\u0402",
  DScy: "\u0405",
  DZcy: "\u040F",
  Dagger: "\u2021",
  Darr: "\u21A1",
  Dashv: "\u2AE4",
  Dcaron: "\u010E",
  Dcy: "\u0414",
  Del: "\u2207",
  Delta: "\u0394",
  Dfr: "\u{1D507}",
  DiacriticalAcute: "\xB4",
  DiacriticalDot: "\u02D9",
  DiacriticalDoubleAcute: "\u02DD",
  DiacriticalGrave: "`",
  DiacriticalTilde: "\u02DC",
  Diamond: "\u22C4",
  DifferentialD: "\u2146",
  Dopf: "\u{1D53B}",
  Dot: "\xA8",
  DotDot: "\u20DC",
  DotEqual: "\u2250",
  DoubleContourIntegral: "\u222F",
  DoubleDot: "\xA8",
  DoubleDownArrow: "\u21D3",
  DoubleLeftArrow: "\u21D0",
  DoubleLeftRightArrow: "\u21D4",
  DoubleLeftTee: "\u2AE4",
  DoubleLongLeftArrow: "\u27F8",
  DoubleLongLeftRightArrow: "\u27FA",
  DoubleLongRightArrow: "\u27F9",
  DoubleRightArrow: "\u21D2",
  DoubleRightTee: "\u22A8",
  DoubleUpArrow: "\u21D1",
  DoubleUpDownArrow: "\u21D5",
  DoubleVerticalBar: "\u2225",
  DownArrow: "\u2193",
  DownArrowBar: "\u2913",
  DownArrowUpArrow: "\u21F5",
  DownBreve: "\u0311",
  DownLeftRightVector: "\u2950",
  DownLeftTeeVector: "\u295E",
  DownLeftVector: "\u21BD",
  DownLeftVectorBar: "\u2956",
  DownRightTeeVector: "\u295F",
  DownRightVector: "\u21C1",
  DownRightVectorBar: "\u2957",
  DownTee: "\u22A4",
  DownTeeArrow: "\u21A7",
  Downarrow: "\u21D3",
  Dscr: "\u{1D49F}",
  Dstrok: "\u0110",
  ENG: "\u014A",
  ETH: "\xD0",
  Eacute: "\xC9",
  Ecaron: "\u011A",
  Ecirc: "\xCA",
  Ecy: "\u042D",
  Edot: "\u0116",
  Efr: "\u{1D508}",
  Egrave: "\xC8",
  Element: "\u2208",
  Emacr: "\u0112",
  EmptySmallSquare: "\u25FB",
  EmptyVerySmallSquare: "\u25AB",
  Eogon: "\u0118",
  Eopf: "\u{1D53C}",
  Epsilon: "\u0395",
  Equal: "\u2A75",
  EqualTilde: "\u2242",
  Equilibrium: "\u21CC",
  Escr: "\u2130",
  Esim: "\u2A73",
  Eta: "\u0397",
  Euml: "\xCB",
  Exists: "\u2203",
  ExponentialE: "\u2147",
  Fcy: "\u0424",
  Ffr: "\u{1D509}",
  FilledSmallSquare: "\u25FC",
  FilledVerySmallSquare: "\u25AA",
  Fopf: "\u{1D53D}",
  ForAll: "\u2200",
  Fouriertrf: "\u2131",
  Fscr: "\u2131",
  GJcy: "\u0403",
  GT: ">",
  Gamma: "\u0393",
  Gammad: "\u03DC",
  Gbreve: "\u011E",
  Gcedil: "\u0122",
  Gcirc: "\u011C",
  Gcy: "\u0413",
  Gdot: "\u0120",
  Gfr: "\u{1D50A}",
  Gg: "\u22D9",
  Gopf: "\u{1D53E}",
  GreaterEqual: "\u2265",
  GreaterEqualLess: "\u22DB",
  GreaterFullEqual: "\u2267",
  GreaterGreater: "\u2AA2",
  GreaterLess: "\u2277",
  GreaterSlantEqual: "\u2A7E",
  GreaterTilde: "\u2273",
  Gscr: "\u{1D4A2}",
  Gt: "\u226B",
  HARDcy: "\u042A",
  Hacek: "\u02C7",
  Hat: "^",
  Hcirc: "\u0124",
  Hfr: "\u210C",
  HilbertSpace: "\u210B",
  Hopf: "\u210D",
  HorizontalLine: "\u2500",
  Hscr: "\u210B",
  Hstrok: "\u0126",
  HumpDownHump: "\u224E",
  HumpEqual: "\u224F",
  IEcy: "\u0415",
  IJlig: "\u0132",
  IOcy: "\u0401",
  Iacute: "\xCD",
  Icirc: "\xCE",
  Icy: "\u0418",
  Idot: "\u0130",
  Ifr: "\u2111",
  Igrave: "\xCC",
  Im: "\u2111",
  Imacr: "\u012A",
  ImaginaryI: "\u2148",
  Implies: "\u21D2",
  Int: "\u222C",
  Integral: "\u222B",
  Intersection: "\u22C2",
  InvisibleComma: "\u2063",
  InvisibleTimes: "\u2062",
  Iogon: "\u012E",
  Iopf: "\u{1D540}",
  Iota: "\u0399",
  Iscr: "\u2110",
  Itilde: "\u0128",
  Iukcy: "\u0406",
  Iuml: "\xCF",
  Jcirc: "\u0134",
  Jcy: "\u0419",
  Jfr: "\u{1D50D}",
  Jopf: "\u{1D541}",
  Jscr: "\u{1D4A5}",
  Jsercy: "\u0408",
  Jukcy: "\u0404",
  KHcy: "\u0425",
  KJcy: "\u040C",
  Kappa: "\u039A",
  Kcedil: "\u0136",
  Kcy: "\u041A",
  Kfr: "\u{1D50E}",
  Kopf: "\u{1D542}",
  Kscr: "\u{1D4A6}",
  LJcy: "\u0409",
  LT: "<",
  Lacute: "\u0139",
  Lambda: "\u039B",
  Lang: "\u27EA",
  Laplacetrf: "\u2112",
  Larr: "\u219E",
  Lcaron: "\u013D",
  Lcedil: "\u013B",
  Lcy: "\u041B",
  LeftAngleBracket: "\u27E8",
  LeftArrow: "\u2190",
  LeftArrowBar: "\u21E4",
  LeftArrowRightArrow: "\u21C6",
  LeftCeiling: "\u2308",
  LeftDoubleBracket: "\u27E6",
  LeftDownTeeVector: "\u2961",
  LeftDownVector: "\u21C3",
  LeftDownVectorBar: "\u2959",
  LeftFloor: "\u230A",
  LeftRightArrow: "\u2194",
  LeftRightVector: "\u294E",
  LeftTee: "\u22A3",
  LeftTeeArrow: "\u21A4",
  LeftTeeVector: "\u295A",
  LeftTriangle: "\u22B2",
  LeftTriangleBar: "\u29CF",
  LeftTriangleEqual: "\u22B4",
  LeftUpDownVector: "\u2951",
  LeftUpTeeVector: "\u2960",
  LeftUpVector: "\u21BF",
  LeftUpVectorBar: "\u2958",
  LeftVector: "\u21BC",
  LeftVectorBar: "\u2952",
  Leftarrow: "\u21D0",
  Leftrightarrow: "\u21D4",
  LessEqualGreater: "\u22DA",
  LessFullEqual: "\u2266",
  LessGreater: "\u2276",
  LessLess: "\u2AA1",
  LessSlantEqual: "\u2A7D",
  LessTilde: "\u2272",
  Lfr: "\u{1D50F}",
  Ll: "\u22D8",
  Lleftarrow: "\u21DA",
  Lmidot: "\u013F",
  LongLeftArrow: "\u27F5",
  LongLeftRightArrow: "\u27F7",
  LongRightArrow: "\u27F6",
  Longleftarrow: "\u27F8",
  Longleftrightarrow: "\u27FA",
  Longrightarrow: "\u27F9",
  Lopf: "\u{1D543}",
  LowerLeftArrow: "\u2199",
  LowerRightArrow: "\u2198",
  Lscr: "\u2112",
  Lsh: "\u21B0",
  Lstrok: "\u0141",
  Lt: "\u226A",
  Map: "\u2905",
  Mcy: "\u041C",
  MediumSpace: "\u205F",
  Mellintrf: "\u2133",
  Mfr: "\u{1D510}",
  MinusPlus: "\u2213",
  Mopf: "\u{1D544}",
  Mscr: "\u2133",
  Mu: "\u039C",
  NJcy: "\u040A",
  Nacute: "\u0143",
  Ncaron: "\u0147",
  Ncedil: "\u0145",
  Ncy: "\u041D",
  NegativeMediumSpace: "\u200B",
  NegativeThickSpace: "\u200B",
  NegativeThinSpace: "\u200B",
  NegativeVeryThinSpace: "\u200B",
  NestedGreaterGreater: "\u226B",
  NestedLessLess: "\u226A",
  NewLine: "\n",
  Nfr: "\u{1D511}",
  NoBreak: "\u2060",
  NonBreakingSpace: "\xA0",
  Nopf: "\u2115",
  Not: "\u2AEC",
  NotCongruent: "\u2262",
  NotCupCap: "\u226D",
  NotDoubleVerticalBar: "\u2226",
  NotElement: "\u2209",
  NotEqual: "\u2260",
  NotEqualTilde: "\u2242\u0338",
  NotExists: "\u2204",
  NotGreater: "\u226F",
  NotGreaterEqual: "\u2271",
  NotGreaterFullEqual: "\u2267\u0338",
  NotGreaterGreater: "\u226B\u0338",
  NotGreaterLess: "\u2279",
  NotGreaterSlantEqual: "\u2A7E\u0338",
  NotGreaterTilde: "\u2275",
  NotHumpDownHump: "\u224E\u0338",
  NotHumpEqual: "\u224F\u0338",
  NotLeftTriangle: "\u22EA",
  NotLeftTriangleBar: "\u29CF\u0338",
  NotLeftTriangleEqual: "\u22EC",
  NotLess: "\u226E",
  NotLessEqual: "\u2270",
  NotLessGreater: "\u2278",
  NotLessLess: "\u226A\u0338",
  NotLessSlantEqual: "\u2A7D\u0338",
  NotLessTilde: "\u2274",
  NotNestedGreaterGreater: "\u2AA2\u0338",
  NotNestedLessLess: "\u2AA1\u0338",
  NotPrecedes: "\u2280",
  NotPrecedesEqual: "\u2AAF\u0338",
  NotPrecedesSlantEqual: "\u22E0",
  NotReverseElement: "\u220C",
  NotRightTriangle: "\u22EB",
  NotRightTriangleBar: "\u29D0\u0338",
  NotRightTriangleEqual: "\u22ED",
  NotSquareSubset: "\u228F\u0338",
  NotSquareSubsetEqual: "\u22E2",
  NotSquareSuperset: "\u2290\u0338",
  NotSquareSupersetEqual: "\u22E3",
  NotSubset: "\u2282\u20D2",
  NotSubsetEqual: "\u2288",
  NotSucceeds: "\u2281",
  NotSucceedsEqual: "\u2AB0\u0338",
  NotSucceedsSlantEqual: "\u22E1",
  NotSucceedsTilde: "\u227F\u0338",
  NotSuperset: "\u2283\u20D2",
  NotSupersetEqual: "\u2289",
  NotTilde: "\u2241",
  NotTildeEqual: "\u2244",
  NotTildeFullEqual: "\u2247",
  NotTildeTilde: "\u2249",
  NotVerticalBar: "\u2224",
  Nscr: "\u{1D4A9}",
  Ntilde: "\xD1",
  Nu: "\u039D",
  OElig: "\u0152",
  Oacute: "\xD3",
  Ocirc: "\xD4",
  Ocy: "\u041E",
  Odblac: "\u0150",
  Ofr: "\u{1D512}",
  Ograve: "\xD2",
  Omacr: "\u014C",
  Omega: "\u03A9",
  Omicron: "\u039F",
  Oopf: "\u{1D546}",
  OpenCurlyDoubleQuote: "\u201C",
  OpenCurlyQuote: "\u2018",
  Or: "\u2A54",
  Oscr: "\u{1D4AA}",
  Oslash: "\xD8",
  Otilde: "\xD5",
  Otimes: "\u2A37",
  Ouml: "\xD6",
  OverBar: "\u203E",
  OverBrace: "\u23DE",
  OverBracket: "\u23B4",
  OverParenthesis: "\u23DC",
  PartialD: "\u2202",
  Pcy: "\u041F",
  Pfr: "\u{1D513}",
  Phi: "\u03A6",
  Pi: "\u03A0",
  PlusMinus: "\xB1",
  Poincareplane: "\u210C",
  Popf: "\u2119",
  Pr: "\u2ABB",
  Precedes: "\u227A",
  PrecedesEqual: "\u2AAF",
  PrecedesSlantEqual: "\u227C",
  PrecedesTilde: "\u227E",
  Prime: "\u2033",
  Product: "\u220F",
  Proportion: "\u2237",
  Proportional: "\u221D",
  Pscr: "\u{1D4AB}",
  Psi: "\u03A8",
  QUOT: '"',
  Qfr: "\u{1D514}",
  Qopf: "\u211A",
  Qscr: "\u{1D4AC}",
  RBarr: "\u2910",
  REG: "\xAE",
  Racute: "\u0154",
  Rang: "\u27EB",
  Rarr: "\u21A0",
  Rarrtl: "\u2916",
  Rcaron: "\u0158",
  Rcedil: "\u0156",
  Rcy: "\u0420",
  Re: "\u211C",
  ReverseElement: "\u220B",
  ReverseEquilibrium: "\u21CB",
  ReverseUpEquilibrium: "\u296F",
  Rfr: "\u211C",
  Rho: "\u03A1",
  RightAngleBracket: "\u27E9",
  RightArrow: "\u2192",
  RightArrowBar: "\u21E5",
  RightArrowLeftArrow: "\u21C4",
  RightCeiling: "\u2309",
  RightDoubleBracket: "\u27E7",
  RightDownTeeVector: "\u295D",
  RightDownVector: "\u21C2",
  RightDownVectorBar: "\u2955",
  RightFloor: "\u230B",
  RightTee: "\u22A2",
  RightTeeArrow: "\u21A6",
  RightTeeVector: "\u295B",
  RightTriangle: "\u22B3",
  RightTriangleBar: "\u29D0",
  RightTriangleEqual: "\u22B5",
  RightUpDownVector: "\u294F",
  RightUpTeeVector: "\u295C",
  RightUpVector: "\u21BE",
  RightUpVectorBar: "\u2954",
  RightVector: "\u21C0",
  RightVectorBar: "\u2953",
  Rightarrow: "\u21D2",
  Ropf: "\u211D",
  RoundImplies: "\u2970",
  Rrightarrow: "\u21DB",
  Rscr: "\u211B",
  Rsh: "\u21B1",
  RuleDelayed: "\u29F4",
  SHCHcy: "\u0429",
  SHcy: "\u0428",
  SOFTcy: "\u042C",
  Sacute: "\u015A",
  Sc: "\u2ABC",
  Scaron: "\u0160",
  Scedil: "\u015E",
  Scirc: "\u015C",
  Scy: "\u0421",
  Sfr: "\u{1D516}",
  ShortDownArrow: "\u2193",
  ShortLeftArrow: "\u2190",
  ShortRightArrow: "\u2192",
  ShortUpArrow: "\u2191",
  Sigma: "\u03A3",
  SmallCircle: "\u2218",
  Sopf: "\u{1D54A}",
  Sqrt: "\u221A",
  Square: "\u25A1",
  SquareIntersection: "\u2293",
  SquareSubset: "\u228F",
  SquareSubsetEqual: "\u2291",
  SquareSuperset: "\u2290",
  SquareSupersetEqual: "\u2292",
  SquareUnion: "\u2294",
  Sscr: "\u{1D4AE}",
  Star: "\u22C6",
  Sub: "\u22D0",
  Subset: "\u22D0",
  SubsetEqual: "\u2286",
  Succeeds: "\u227B",
  SucceedsEqual: "\u2AB0",
  SucceedsSlantEqual: "\u227D",
  SucceedsTilde: "\u227F",
  SuchThat: "\u220B",
  Sum: "\u2211",
  Sup: "\u22D1",
  Superset: "\u2283",
  SupersetEqual: "\u2287",
  Supset: "\u22D1",
  THORN: "\xDE",
  TRADE: "\u2122",
  TSHcy: "\u040B",
  TScy: "\u0426",
  Tab: "	",
  Tau: "\u03A4",
  Tcaron: "\u0164",
  Tcedil: "\u0162",
  Tcy: "\u0422",
  Tfr: "\u{1D517}",
  Therefore: "\u2234",
  Theta: "\u0398",
  ThickSpace: "\u205F\u200A",
  ThinSpace: "\u2009",
  Tilde: "\u223C",
  TildeEqual: "\u2243",
  TildeFullEqual: "\u2245",
  TildeTilde: "\u2248",
  Topf: "\u{1D54B}",
  TripleDot: "\u20DB",
  Tscr: "\u{1D4AF}",
  Tstrok: "\u0166",
  Uacute: "\xDA",
  Uarr: "\u219F",
  Uarrocir: "\u2949",
  Ubrcy: "\u040E",
  Ubreve: "\u016C",
  Ucirc: "\xDB",
  Ucy: "\u0423",
  Udblac: "\u0170",
  Ufr: "\u{1D518}",
  Ugrave: "\xD9",
  Umacr: "\u016A",
  UnderBar: "_",
  UnderBrace: "\u23DF",
  UnderBracket: "\u23B5",
  UnderParenthesis: "\u23DD",
  Union: "\u22C3",
  UnionPlus: "\u228E",
  Uogon: "\u0172",
  Uopf: "\u{1D54C}",
  UpArrow: "\u2191",
  UpArrowBar: "\u2912",
  UpArrowDownArrow: "\u21C5",
  UpDownArrow: "\u2195",
  UpEquilibrium: "\u296E",
  UpTee: "\u22A5",
  UpTeeArrow: "\u21A5",
  Uparrow: "\u21D1",
  Updownarrow: "\u21D5",
  UpperLeftArrow: "\u2196",
  UpperRightArrow: "\u2197",
  Upsi: "\u03D2",
  Upsilon: "\u03A5",
  Uring: "\u016E",
  Uscr: "\u{1D4B0}",
  Utilde: "\u0168",
  Uuml: "\xDC",
  VDash: "\u22AB",
  Vbar: "\u2AEB",
  Vcy: "\u0412",
  Vdash: "\u22A9",
  Vdashl: "\u2AE6",
  Vee: "\u22C1",
  Verbar: "\u2016",
  Vert: "\u2016",
  VerticalBar: "\u2223",
  VerticalLine: "|",
  VerticalSeparator: "\u2758",
  VerticalTilde: "\u2240",
  VeryThinSpace: "\u200A",
  Vfr: "\u{1D519}",
  Vopf: "\u{1D54D}",
  Vscr: "\u{1D4B1}",
  Vvdash: "\u22AA",
  Wcirc: "\u0174",
  Wedge: "\u22C0",
  Wfr: "\u{1D51A}",
  Wopf: "\u{1D54E}",
  Wscr: "\u{1D4B2}",
  Xfr: "\u{1D51B}",
  Xi: "\u039E",
  Xopf: "\u{1D54F}",
  Xscr: "\u{1D4B3}",
  YAcy: "\u042F",
  YIcy: "\u0407",
  YUcy: "\u042E",
  Yacute: "\xDD",
  Ycirc: "\u0176",
  Ycy: "\u042B",
  Yfr: "\u{1D51C}",
  Yopf: "\u{1D550}",
  Yscr: "\u{1D4B4}",
  Yuml: "\u0178",
  ZHcy: "\u0416",
  Zacute: "\u0179",
  Zcaron: "\u017D",
  Zcy: "\u0417",
  Zdot: "\u017B",
  ZeroWidthSpace: "\u200B",
  Zeta: "\u0396",
  Zfr: "\u2128",
  Zopf: "\u2124",
  Zscr: "\u{1D4B5}",
  aacute: "\xE1",
  abreve: "\u0103",
  ac: "\u223E",
  acE: "\u223E\u0333",
  acd: "\u223F",
  acirc: "\xE2",
  acute: "\xB4",
  acy: "\u0430",
  aelig: "\xE6",
  af: "\u2061",
  afr: "\u{1D51E}",
  agrave: "\xE0",
  alefsym: "\u2135",
  aleph: "\u2135",
  alpha: "\u03B1",
  amacr: "\u0101",
  amalg: "\u2A3F",
  amp: "&",
  and: "\u2227",
  andand: "\u2A55",
  andd: "\u2A5C",
  andslope: "\u2A58",
  andv: "\u2A5A",
  ang: "\u2220",
  ange: "\u29A4",
  angle: "\u2220",
  angmsd: "\u2221",
  angmsdaa: "\u29A8",
  angmsdab: "\u29A9",
  angmsdac: "\u29AA",
  angmsdad: "\u29AB",
  angmsdae: "\u29AC",
  angmsdaf: "\u29AD",
  angmsdag: "\u29AE",
  angmsdah: "\u29AF",
  angrt: "\u221F",
  angrtvb: "\u22BE",
  angrtvbd: "\u299D",
  angsph: "\u2222",
  angst: "\xC5",
  angzarr: "\u237C",
  aogon: "\u0105",
  aopf: "\u{1D552}",
  ap: "\u2248",
  apE: "\u2A70",
  apacir: "\u2A6F",
  ape: "\u224A",
  apid: "\u224B",
  apos: "'",
  approx: "\u2248",
  approxeq: "\u224A",
  aring: "\xE5",
  ascr: "\u{1D4B6}",
  ast: "*",
  asymp: "\u2248",
  asympeq: "\u224D",
  atilde: "\xE3",
  auml: "\xE4",
  awconint: "\u2233",
  awint: "\u2A11",
  bNot: "\u2AED",
  backcong: "\u224C",
  backepsilon: "\u03F6",
  backprime: "\u2035",
  backsim: "\u223D",
  backsimeq: "\u22CD",
  barvee: "\u22BD",
  barwed: "\u2305",
  barwedge: "\u2305",
  bbrk: "\u23B5",
  bbrktbrk: "\u23B6",
  bcong: "\u224C",
  bcy: "\u0431",
  bdquo: "\u201E",
  becaus: "\u2235",
  because: "\u2235",
  bemptyv: "\u29B0",
  bepsi: "\u03F6",
  bernou: "\u212C",
  beta: "\u03B2",
  beth: "\u2136",
  between: "\u226C",
  bfr: "\u{1D51F}",
  bigcap: "\u22C2",
  bigcirc: "\u25EF",
  bigcup: "\u22C3",
  bigodot: "\u2A00",
  bigoplus: "\u2A01",
  bigotimes: "\u2A02",
  bigsqcup: "\u2A06",
  bigstar: "\u2605",
  bigtriangledown: "\u25BD",
  bigtriangleup: "\u25B3",
  biguplus: "\u2A04",
  bigvee: "\u22C1",
  bigwedge: "\u22C0",
  bkarow: "\u290D",
  blacklozenge: "\u29EB",
  blacksquare: "\u25AA",
  blacktriangle: "\u25B4",
  blacktriangledown: "\u25BE",
  blacktriangleleft: "\u25C2",
  blacktriangleright: "\u25B8",
  blank: "\u2423",
  blk12: "\u2592",
  blk14: "\u2591",
  blk34: "\u2593",
  block: "\u2588",
  bne: "=\u20E5",
  bnequiv: "\u2261\u20E5",
  bnot: "\u2310",
  bopf: "\u{1D553}",
  bot: "\u22A5",
  bottom: "\u22A5",
  bowtie: "\u22C8",
  boxDL: "\u2557",
  boxDR: "\u2554",
  boxDl: "\u2556",
  boxDr: "\u2553",
  boxH: "\u2550",
  boxHD: "\u2566",
  boxHU: "\u2569",
  boxHd: "\u2564",
  boxHu: "\u2567",
  boxUL: "\u255D",
  boxUR: "\u255A",
  boxUl: "\u255C",
  boxUr: "\u2559",
  boxV: "\u2551",
  boxVH: "\u256C",
  boxVL: "\u2563",
  boxVR: "\u2560",
  boxVh: "\u256B",
  boxVl: "\u2562",
  boxVr: "\u255F",
  boxbox: "\u29C9",
  boxdL: "\u2555",
  boxdR: "\u2552",
  boxdl: "\u2510",
  boxdr: "\u250C",
  boxh: "\u2500",
  boxhD: "\u2565",
  boxhU: "\u2568",
  boxhd: "\u252C",
  boxhu: "\u2534",
  boxminus: "\u229F",
  boxplus: "\u229E",
  boxtimes: "\u22A0",
  boxuL: "\u255B",
  boxuR: "\u2558",
  boxul: "\u2518",
  boxur: "\u2514",
  boxv: "\u2502",
  boxvH: "\u256A",
  boxvL: "\u2561",
  boxvR: "\u255E",
  boxvh: "\u253C",
  boxvl: "\u2524",
  boxvr: "\u251C",
  bprime: "\u2035",
  breve: "\u02D8",
  brvbar: "\xA6",
  bscr: "\u{1D4B7}",
  bsemi: "\u204F",
  bsim: "\u223D",
  bsime: "\u22CD",
  bsol: "\\",
  bsolb: "\u29C5",
  bsolhsub: "\u27C8",
  bull: "\u2022",
  bullet: "\u2022",
  bump: "\u224E",
  bumpE: "\u2AAE",
  bumpe: "\u224F",
  bumpeq: "\u224F",
  cacute: "\u0107",
  cap: "\u2229",
  capand: "\u2A44",
  capbrcup: "\u2A49",
  capcap: "\u2A4B",
  capcup: "\u2A47",
  capdot: "\u2A40",
  caps: "\u2229\uFE00",
  caret: "\u2041",
  caron: "\u02C7",
  ccaps: "\u2A4D",
  ccaron: "\u010D",
  ccedil: "\xE7",
  ccirc: "\u0109",
  ccups: "\u2A4C",
  ccupssm: "\u2A50",
  cdot: "\u010B",
  cedil: "\xB8",
  cemptyv: "\u29B2",
  cent: "\xA2",
  centerdot: "\xB7",
  cfr: "\u{1D520}",
  chcy: "\u0447",
  check: "\u2713",
  checkmark: "\u2713",
  chi: "\u03C7",
  cir: "\u25CB",
  cirE: "\u29C3",
  circ: "\u02C6",
  circeq: "\u2257",
  circlearrowleft: "\u21BA",
  circlearrowright: "\u21BB",
  circledR: "\xAE",
  circledS: "\u24C8",
  circledast: "\u229B",
  circledcirc: "\u229A",
  circleddash: "\u229D",
  cire: "\u2257",
  cirfnint: "\u2A10",
  cirmid: "\u2AEF",
  cirscir: "\u29C2",
  clubs: "\u2663",
  clubsuit: "\u2663",
  colon: ":",
  colone: "\u2254",
  coloneq: "\u2254",
  comma: ",",
  commat: "@",
  comp: "\u2201",
  compfn: "\u2218",
  complement: "\u2201",
  complexes: "\u2102",
  cong: "\u2245",
  congdot: "\u2A6D",
  conint: "\u222E",
  copf: "\u{1D554}",
  coprod: "\u2210",
  copy: "\xA9",
  copysr: "\u2117",
  crarr: "\u21B5",
  cross: "\u2717",
  cscr: "\u{1D4B8}",
  csub: "\u2ACF",
  csube: "\u2AD1",
  csup: "\u2AD0",
  csupe: "\u2AD2",
  ctdot: "\u22EF",
  cudarrl: "\u2938",
  cudarrr: "\u2935",
  cuepr: "\u22DE",
  cuesc: "\u22DF",
  cularr: "\u21B6",
  cularrp: "\u293D",
  cup: "\u222A",
  cupbrcap: "\u2A48",
  cupcap: "\u2A46",
  cupcup: "\u2A4A",
  cupdot: "\u228D",
  cupor: "\u2A45",
  cups: "\u222A\uFE00",
  curarr: "\u21B7",
  curarrm: "\u293C",
  curlyeqprec: "\u22DE",
  curlyeqsucc: "\u22DF",
  curlyvee: "\u22CE",
  curlywedge: "\u22CF",
  curren: "\xA4",
  curvearrowleft: "\u21B6",
  curvearrowright: "\u21B7",
  cuvee: "\u22CE",
  cuwed: "\u22CF",
  cwconint: "\u2232",
  cwint: "\u2231",
  cylcty: "\u232D",
  dArr: "\u21D3",
  dHar: "\u2965",
  dagger: "\u2020",
  daleth: "\u2138",
  darr: "\u2193",
  dash: "\u2010",
  dashv: "\u22A3",
  dbkarow: "\u290F",
  dblac: "\u02DD",
  dcaron: "\u010F",
  dcy: "\u0434",
  dd: "\u2146",
  ddagger: "\u2021",
  ddarr: "\u21CA",
  ddotseq: "\u2A77",
  deg: "\xB0",
  delta: "\u03B4",
  demptyv: "\u29B1",
  dfisht: "\u297F",
  dfr: "\u{1D521}",
  dharl: "\u21C3",
  dharr: "\u21C2",
  diam: "\u22C4",
  diamond: "\u22C4",
  diamondsuit: "\u2666",
  diams: "\u2666",
  die: "\xA8",
  digamma: "\u03DD",
  disin: "\u22F2",
  div: "\xF7",
  divide: "\xF7",
  divideontimes: "\u22C7",
  divonx: "\u22C7",
  djcy: "\u0452",
  dlcorn: "\u231E",
  dlcrop: "\u230D",
  dollar: "$",
  dopf: "\u{1D555}",
  dot: "\u02D9",
  doteq: "\u2250",
  doteqdot: "\u2251",
  dotminus: "\u2238",
  dotplus: "\u2214",
  dotsquare: "\u22A1",
  doublebarwedge: "\u2306",
  downarrow: "\u2193",
  downdownarrows: "\u21CA",
  downharpoonleft: "\u21C3",
  downharpoonright: "\u21C2",
  drbkarow: "\u2910",
  drcorn: "\u231F",
  drcrop: "\u230C",
  dscr: "\u{1D4B9}",
  dscy: "\u0455",
  dsol: "\u29F6",
  dstrok: "\u0111",
  dtdot: "\u22F1",
  dtri: "\u25BF",
  dtrif: "\u25BE",
  duarr: "\u21F5",
  duhar: "\u296F",
  dwangle: "\u29A6",
  dzcy: "\u045F",
  dzigrarr: "\u27FF",
  eDDot: "\u2A77",
  eDot: "\u2251",
  eacute: "\xE9",
  easter: "\u2A6E",
  ecaron: "\u011B",
  ecir: "\u2256",
  ecirc: "\xEA",
  ecolon: "\u2255",
  ecy: "\u044D",
  edot: "\u0117",
  ee: "\u2147",
  efDot: "\u2252",
  efr: "\u{1D522}",
  eg: "\u2A9A",
  egrave: "\xE8",
  egs: "\u2A96",
  egsdot: "\u2A98",
  el: "\u2A99",
  elinters: "\u23E7",
  ell: "\u2113",
  els: "\u2A95",
  elsdot: "\u2A97",
  emacr: "\u0113",
  empty: "\u2205",
  emptyset: "\u2205",
  emptyv: "\u2205",
  emsp13: "\u2004",
  emsp14: "\u2005",
  emsp: "\u2003",
  eng: "\u014B",
  ensp: "\u2002",
  eogon: "\u0119",
  eopf: "\u{1D556}",
  epar: "\u22D5",
  eparsl: "\u29E3",
  eplus: "\u2A71",
  epsi: "\u03B5",
  epsilon: "\u03B5",
  epsiv: "\u03F5",
  eqcirc: "\u2256",
  eqcolon: "\u2255",
  eqsim: "\u2242",
  eqslantgtr: "\u2A96",
  eqslantless: "\u2A95",
  equals: "=",
  equest: "\u225F",
  equiv: "\u2261",
  equivDD: "\u2A78",
  eqvparsl: "\u29E5",
  erDot: "\u2253",
  erarr: "\u2971",
  escr: "\u212F",
  esdot: "\u2250",
  esim: "\u2242",
  eta: "\u03B7",
  eth: "\xF0",
  euml: "\xEB",
  euro: "\u20AC",
  excl: "!",
  exist: "\u2203",
  expectation: "\u2130",
  exponentiale: "\u2147",
  fallingdotseq: "\u2252",
  fcy: "\u0444",
  female: "\u2640",
  ffilig: "\uFB03",
  fflig: "\uFB00",
  ffllig: "\uFB04",
  ffr: "\u{1D523}",
  filig: "\uFB01",
  fjlig: "fj",
  flat: "\u266D",
  fllig: "\uFB02",
  fltns: "\u25B1",
  fnof: "\u0192",
  fopf: "\u{1D557}",
  forall: "\u2200",
  fork: "\u22D4",
  forkv: "\u2AD9",
  fpartint: "\u2A0D",
  frac12: "\xBD",
  frac13: "\u2153",
  frac14: "\xBC",
  frac15: "\u2155",
  frac16: "\u2159",
  frac18: "\u215B",
  frac23: "\u2154",
  frac25: "\u2156",
  frac34: "\xBE",
  frac35: "\u2157",
  frac38: "\u215C",
  frac45: "\u2158",
  frac56: "\u215A",
  frac58: "\u215D",
  frac78: "\u215E",
  frasl: "\u2044",
  frown: "\u2322",
  fscr: "\u{1D4BB}",
  gE: "\u2267",
  gEl: "\u2A8C",
  gacute: "\u01F5",
  gamma: "\u03B3",
  gammad: "\u03DD",
  gap: "\u2A86",
  gbreve: "\u011F",
  gcirc: "\u011D",
  gcy: "\u0433",
  gdot: "\u0121",
  ge: "\u2265",
  gel: "\u22DB",
  geq: "\u2265",
  geqq: "\u2267",
  geqslant: "\u2A7E",
  ges: "\u2A7E",
  gescc: "\u2AA9",
  gesdot: "\u2A80",
  gesdoto: "\u2A82",
  gesdotol: "\u2A84",
  gesl: "\u22DB\uFE00",
  gesles: "\u2A94",
  gfr: "\u{1D524}",
  gg: "\u226B",
  ggg: "\u22D9",
  gimel: "\u2137",
  gjcy: "\u0453",
  gl: "\u2277",
  glE: "\u2A92",
  gla: "\u2AA5",
  glj: "\u2AA4",
  gnE: "\u2269",
  gnap: "\u2A8A",
  gnapprox: "\u2A8A",
  gne: "\u2A88",
  gneq: "\u2A88",
  gneqq: "\u2269",
  gnsim: "\u22E7",
  gopf: "\u{1D558}",
  grave: "`",
  gscr: "\u210A",
  gsim: "\u2273",
  gsime: "\u2A8E",
  gsiml: "\u2A90",
  gt: ">",
  gtcc: "\u2AA7",
  gtcir: "\u2A7A",
  gtdot: "\u22D7",
  gtlPar: "\u2995",
  gtquest: "\u2A7C",
  gtrapprox: "\u2A86",
  gtrarr: "\u2978",
  gtrdot: "\u22D7",
  gtreqless: "\u22DB",
  gtreqqless: "\u2A8C",
  gtrless: "\u2277",
  gtrsim: "\u2273",
  gvertneqq: "\u2269\uFE00",
  gvnE: "\u2269\uFE00",
  hArr: "\u21D4",
  hairsp: "\u200A",
  half: "\xBD",
  hamilt: "\u210B",
  hardcy: "\u044A",
  harr: "\u2194",
  harrcir: "\u2948",
  harrw: "\u21AD",
  hbar: "\u210F",
  hcirc: "\u0125",
  hearts: "\u2665",
  heartsuit: "\u2665",
  hellip: "\u2026",
  hercon: "\u22B9",
  hfr: "\u{1D525}",
  hksearow: "\u2925",
  hkswarow: "\u2926",
  hoarr: "\u21FF",
  homtht: "\u223B",
  hookleftarrow: "\u21A9",
  hookrightarrow: "\u21AA",
  hopf: "\u{1D559}",
  horbar: "\u2015",
  hscr: "\u{1D4BD}",
  hslash: "\u210F",
  hstrok: "\u0127",
  hybull: "\u2043",
  hyphen: "\u2010",
  iacute: "\xED",
  ic: "\u2063",
  icirc: "\xEE",
  icy: "\u0438",
  iecy: "\u0435",
  iexcl: "\xA1",
  iff: "\u21D4",
  ifr: "\u{1D526}",
  igrave: "\xEC",
  ii: "\u2148",
  iiiint: "\u2A0C",
  iiint: "\u222D",
  iinfin: "\u29DC",
  iiota: "\u2129",
  ijlig: "\u0133",
  imacr: "\u012B",
  image: "\u2111",
  imagline: "\u2110",
  imagpart: "\u2111",
  imath: "\u0131",
  imof: "\u22B7",
  imped: "\u01B5",
  in: "\u2208",
  incare: "\u2105",
  infin: "\u221E",
  infintie: "\u29DD",
  inodot: "\u0131",
  int: "\u222B",
  intcal: "\u22BA",
  integers: "\u2124",
  intercal: "\u22BA",
  intlarhk: "\u2A17",
  intprod: "\u2A3C",
  iocy: "\u0451",
  iogon: "\u012F",
  iopf: "\u{1D55A}",
  iota: "\u03B9",
  iprod: "\u2A3C",
  iquest: "\xBF",
  iscr: "\u{1D4BE}",
  isin: "\u2208",
  isinE: "\u22F9",
  isindot: "\u22F5",
  isins: "\u22F4",
  isinsv: "\u22F3",
  isinv: "\u2208",
  it: "\u2062",
  itilde: "\u0129",
  iukcy: "\u0456",
  iuml: "\xEF",
  jcirc: "\u0135",
  jcy: "\u0439",
  jfr: "\u{1D527}",
  jmath: "\u0237",
  jopf: "\u{1D55B}",
  jscr: "\u{1D4BF}",
  jsercy: "\u0458",
  jukcy: "\u0454",
  kappa: "\u03BA",
  kappav: "\u03F0",
  kcedil: "\u0137",
  kcy: "\u043A",
  kfr: "\u{1D528}",
  kgreen: "\u0138",
  khcy: "\u0445",
  kjcy: "\u045C",
  kopf: "\u{1D55C}",
  kscr: "\u{1D4C0}",
  lAarr: "\u21DA",
  lArr: "\u21D0",
  lAtail: "\u291B",
  lBarr: "\u290E",
  lE: "\u2266",
  lEg: "\u2A8B",
  lHar: "\u2962",
  lacute: "\u013A",
  laemptyv: "\u29B4",
  lagran: "\u2112",
  lambda: "\u03BB",
  lang: "\u27E8",
  langd: "\u2991",
  langle: "\u27E8",
  lap: "\u2A85",
  laquo: "\xAB",
  larr: "\u2190",
  larrb: "\u21E4",
  larrbfs: "\u291F",
  larrfs: "\u291D",
  larrhk: "\u21A9",
  larrlp: "\u21AB",
  larrpl: "\u2939",
  larrsim: "\u2973",
  larrtl: "\u21A2",
  lat: "\u2AAB",
  latail: "\u2919",
  late: "\u2AAD",
  lates: "\u2AAD\uFE00",
  lbarr: "\u290C",
  lbbrk: "\u2772",
  lbrace: "{",
  lbrack: "[",
  lbrke: "\u298B",
  lbrksld: "\u298F",
  lbrkslu: "\u298D",
  lcaron: "\u013E",
  lcedil: "\u013C",
  lceil: "\u2308",
  lcub: "{",
  lcy: "\u043B",
  ldca: "\u2936",
  ldquo: "\u201C",
  ldquor: "\u201E",
  ldrdhar: "\u2967",
  ldrushar: "\u294B",
  ldsh: "\u21B2",
  le: "\u2264",
  leftarrow: "\u2190",
  leftarrowtail: "\u21A2",
  leftharpoondown: "\u21BD",
  leftharpoonup: "\u21BC",
  leftleftarrows: "\u21C7",
  leftrightarrow: "\u2194",
  leftrightarrows: "\u21C6",
  leftrightharpoons: "\u21CB",
  leftrightsquigarrow: "\u21AD",
  leftthreetimes: "\u22CB",
  leg: "\u22DA",
  leq: "\u2264",
  leqq: "\u2266",
  leqslant: "\u2A7D",
  les: "\u2A7D",
  lescc: "\u2AA8",
  lesdot: "\u2A7F",
  lesdoto: "\u2A81",
  lesdotor: "\u2A83",
  lesg: "\u22DA\uFE00",
  lesges: "\u2A93",
  lessapprox: "\u2A85",
  lessdot: "\u22D6",
  lesseqgtr: "\u22DA",
  lesseqqgtr: "\u2A8B",
  lessgtr: "\u2276",
  lesssim: "\u2272",
  lfisht: "\u297C",
  lfloor: "\u230A",
  lfr: "\u{1D529}",
  lg: "\u2276",
  lgE: "\u2A91",
  lhard: "\u21BD",
  lharu: "\u21BC",
  lharul: "\u296A",
  lhblk: "\u2584",
  ljcy: "\u0459",
  ll: "\u226A",
  llarr: "\u21C7",
  llcorner: "\u231E",
  llhard: "\u296B",
  lltri: "\u25FA",
  lmidot: "\u0140",
  lmoust: "\u23B0",
  lmoustache: "\u23B0",
  lnE: "\u2268",
  lnap: "\u2A89",
  lnapprox: "\u2A89",
  lne: "\u2A87",
  lneq: "\u2A87",
  lneqq: "\u2268",
  lnsim: "\u22E6",
  loang: "\u27EC",
  loarr: "\u21FD",
  lobrk: "\u27E6",
  longleftarrow: "\u27F5",
  longleftrightarrow: "\u27F7",
  longmapsto: "\u27FC",
  longrightarrow: "\u27F6",
  looparrowleft: "\u21AB",
  looparrowright: "\u21AC",
  lopar: "\u2985",
  lopf: "\u{1D55D}",
  loplus: "\u2A2D",
  lotimes: "\u2A34",
  lowast: "\u2217",
  lowbar: "_",
  loz: "\u25CA",
  lozenge: "\u25CA",
  lozf: "\u29EB",
  lpar: "(",
  lparlt: "\u2993",
  lrarr: "\u21C6",
  lrcorner: "\u231F",
  lrhar: "\u21CB",
  lrhard: "\u296D",
  lrm: "\u200E",
  lrtri: "\u22BF",
  lsaquo: "\u2039",
  lscr: "\u{1D4C1}",
  lsh: "\u21B0",
  lsim: "\u2272",
  lsime: "\u2A8D",
  lsimg: "\u2A8F",
  lsqb: "[",
  lsquo: "\u2018",
  lsquor: "\u201A",
  lstrok: "\u0142",
  lt: "<",
  ltcc: "\u2AA6",
  ltcir: "\u2A79",
  ltdot: "\u22D6",
  lthree: "\u22CB",
  ltimes: "\u22C9",
  ltlarr: "\u2976",
  ltquest: "\u2A7B",
  ltrPar: "\u2996",
  ltri: "\u25C3",
  ltrie: "\u22B4",
  ltrif: "\u25C2",
  lurdshar: "\u294A",
  luruhar: "\u2966",
  lvertneqq: "\u2268\uFE00",
  lvnE: "\u2268\uFE00",
  mDDot: "\u223A",
  macr: "\xAF",
  male: "\u2642",
  malt: "\u2720",
  maltese: "\u2720",
  map: "\u21A6",
  mapsto: "\u21A6",
  mapstodown: "\u21A7",
  mapstoleft: "\u21A4",
  mapstoup: "\u21A5",
  marker: "\u25AE",
  mcomma: "\u2A29",
  mcy: "\u043C",
  mdash: "\u2014",
  measuredangle: "\u2221",
  mfr: "\u{1D52A}",
  mho: "\u2127",
  micro: "\xB5",
  mid: "\u2223",
  midast: "*",
  midcir: "\u2AF0",
  middot: "\xB7",
  minus: "\u2212",
  minusb: "\u229F",
  minusd: "\u2238",
  minusdu: "\u2A2A",
  mlcp: "\u2ADB",
  mldr: "\u2026",
  mnplus: "\u2213",
  models: "\u22A7",
  mopf: "\u{1D55E}",
  mp: "\u2213",
  mscr: "\u{1D4C2}",
  mstpos: "\u223E",
  mu: "\u03BC",
  multimap: "\u22B8",
  mumap: "\u22B8",
  nGg: "\u22D9\u0338",
  nGt: "\u226B\u20D2",
  nGtv: "\u226B\u0338",
  nLeftarrow: "\u21CD",
  nLeftrightarrow: "\u21CE",
  nLl: "\u22D8\u0338",
  nLt: "\u226A\u20D2",
  nLtv: "\u226A\u0338",
  nRightarrow: "\u21CF",
  nVDash: "\u22AF",
  nVdash: "\u22AE",
  nabla: "\u2207",
  nacute: "\u0144",
  nang: "\u2220\u20D2",
  nap: "\u2249",
  napE: "\u2A70\u0338",
  napid: "\u224B\u0338",
  napos: "\u0149",
  napprox: "\u2249",
  natur: "\u266E",
  natural: "\u266E",
  naturals: "\u2115",
  nbsp: "\xA0",
  nbump: "\u224E\u0338",
  nbumpe: "\u224F\u0338",
  ncap: "\u2A43",
  ncaron: "\u0148",
  ncedil: "\u0146",
  ncong: "\u2247",
  ncongdot: "\u2A6D\u0338",
  ncup: "\u2A42",
  ncy: "\u043D",
  ndash: "\u2013",
  ne: "\u2260",
  neArr: "\u21D7",
  nearhk: "\u2924",
  nearr: "\u2197",
  nearrow: "\u2197",
  nedot: "\u2250\u0338",
  nequiv: "\u2262",
  nesear: "\u2928",
  nesim: "\u2242\u0338",
  nexist: "\u2204",
  nexists: "\u2204",
  nfr: "\u{1D52B}",
  ngE: "\u2267\u0338",
  nge: "\u2271",
  ngeq: "\u2271",
  ngeqq: "\u2267\u0338",
  ngeqslant: "\u2A7E\u0338",
  nges: "\u2A7E\u0338",
  ngsim: "\u2275",
  ngt: "\u226F",
  ngtr: "\u226F",
  nhArr: "\u21CE",
  nharr: "\u21AE",
  nhpar: "\u2AF2",
  ni: "\u220B",
  nis: "\u22FC",
  nisd: "\u22FA",
  niv: "\u220B",
  njcy: "\u045A",
  nlArr: "\u21CD",
  nlE: "\u2266\u0338",
  nlarr: "\u219A",
  nldr: "\u2025",
  nle: "\u2270",
  nleftarrow: "\u219A",
  nleftrightarrow: "\u21AE",
  nleq: "\u2270",
  nleqq: "\u2266\u0338",
  nleqslant: "\u2A7D\u0338",
  nles: "\u2A7D\u0338",
  nless: "\u226E",
  nlsim: "\u2274",
  nlt: "\u226E",
  nltri: "\u22EA",
  nltrie: "\u22EC",
  nmid: "\u2224",
  nopf: "\u{1D55F}",
  not: "\xAC",
  notin: "\u2209",
  notinE: "\u22F9\u0338",
  notindot: "\u22F5\u0338",
  notinva: "\u2209",
  notinvb: "\u22F7",
  notinvc: "\u22F6",
  notni: "\u220C",
  notniva: "\u220C",
  notnivb: "\u22FE",
  notnivc: "\u22FD",
  npar: "\u2226",
  nparallel: "\u2226",
  nparsl: "\u2AFD\u20E5",
  npart: "\u2202\u0338",
  npolint: "\u2A14",
  npr: "\u2280",
  nprcue: "\u22E0",
  npre: "\u2AAF\u0338",
  nprec: "\u2280",
  npreceq: "\u2AAF\u0338",
  nrArr: "\u21CF",
  nrarr: "\u219B",
  nrarrc: "\u2933\u0338",
  nrarrw: "\u219D\u0338",
  nrightarrow: "\u219B",
  nrtri: "\u22EB",
  nrtrie: "\u22ED",
  nsc: "\u2281",
  nsccue: "\u22E1",
  nsce: "\u2AB0\u0338",
  nscr: "\u{1D4C3}",
  nshortmid: "\u2224",
  nshortparallel: "\u2226",
  nsim: "\u2241",
  nsime: "\u2244",
  nsimeq: "\u2244",
  nsmid: "\u2224",
  nspar: "\u2226",
  nsqsube: "\u22E2",
  nsqsupe: "\u22E3",
  nsub: "\u2284",
  nsubE: "\u2AC5\u0338",
  nsube: "\u2288",
  nsubset: "\u2282\u20D2",
  nsubseteq: "\u2288",
  nsubseteqq: "\u2AC5\u0338",
  nsucc: "\u2281",
  nsucceq: "\u2AB0\u0338",
  nsup: "\u2285",
  nsupE: "\u2AC6\u0338",
  nsupe: "\u2289",
  nsupset: "\u2283\u20D2",
  nsupseteq: "\u2289",
  nsupseteqq: "\u2AC6\u0338",
  ntgl: "\u2279",
  ntilde: "\xF1",
  ntlg: "\u2278",
  ntriangleleft: "\u22EA",
  ntrianglelefteq: "\u22EC",
  ntriangleright: "\u22EB",
  ntrianglerighteq: "\u22ED",
  nu: "\u03BD",
  num: "#",
  numero: "\u2116",
  numsp: "\u2007",
  nvDash: "\u22AD",
  nvHarr: "\u2904",
  nvap: "\u224D\u20D2",
  nvdash: "\u22AC",
  nvge: "\u2265\u20D2",
  nvgt: ">\u20D2",
  nvinfin: "\u29DE",
  nvlArr: "\u2902",
  nvle: "\u2264\u20D2",
  nvlt: "<\u20D2",
  nvltrie: "\u22B4\u20D2",
  nvrArr: "\u2903",
  nvrtrie: "\u22B5\u20D2",
  nvsim: "\u223C\u20D2",
  nwArr: "\u21D6",
  nwarhk: "\u2923",
  nwarr: "\u2196",
  nwarrow: "\u2196",
  nwnear: "\u2927",
  oS: "\u24C8",
  oacute: "\xF3",
  oast: "\u229B",
  ocir: "\u229A",
  ocirc: "\xF4",
  ocy: "\u043E",
  odash: "\u229D",
  odblac: "\u0151",
  odiv: "\u2A38",
  odot: "\u2299",
  odsold: "\u29BC",
  oelig: "\u0153",
  ofcir: "\u29BF",
  ofr: "\u{1D52C}",
  ogon: "\u02DB",
  ograve: "\xF2",
  ogt: "\u29C1",
  ohbar: "\u29B5",
  ohm: "\u03A9",
  oint: "\u222E",
  olarr: "\u21BA",
  olcir: "\u29BE",
  olcross: "\u29BB",
  oline: "\u203E",
  olt: "\u29C0",
  omacr: "\u014D",
  omega: "\u03C9",
  omicron: "\u03BF",
  omid: "\u29B6",
  ominus: "\u2296",
  oopf: "\u{1D560}",
  opar: "\u29B7",
  operp: "\u29B9",
  oplus: "\u2295",
  or: "\u2228",
  orarr: "\u21BB",
  ord: "\u2A5D",
  order: "\u2134",
  orderof: "\u2134",
  ordf: "\xAA",
  ordm: "\xBA",
  origof: "\u22B6",
  oror: "\u2A56",
  orslope: "\u2A57",
  orv: "\u2A5B",
  oscr: "\u2134",
  oslash: "\xF8",
  osol: "\u2298",
  otilde: "\xF5",
  otimes: "\u2297",
  otimesas: "\u2A36",
  ouml: "\xF6",
  ovbar: "\u233D",
  par: "\u2225",
  para: "\xB6",
  parallel: "\u2225",
  parsim: "\u2AF3",
  parsl: "\u2AFD",
  part: "\u2202",
  pcy: "\u043F",
  percnt: "%",
  period: ".",
  permil: "\u2030",
  perp: "\u22A5",
  pertenk: "\u2031",
  pfr: "\u{1D52D}",
  phi: "\u03C6",
  phiv: "\u03D5",
  phmmat: "\u2133",
  phone: "\u260E",
  pi: "\u03C0",
  pitchfork: "\u22D4",
  piv: "\u03D6",
  planck: "\u210F",
  planckh: "\u210E",
  plankv: "\u210F",
  plus: "+",
  plusacir: "\u2A23",
  plusb: "\u229E",
  pluscir: "\u2A22",
  plusdo: "\u2214",
  plusdu: "\u2A25",
  pluse: "\u2A72",
  plusmn: "\xB1",
  plussim: "\u2A26",
  plustwo: "\u2A27",
  pm: "\xB1",
  pointint: "\u2A15",
  popf: "\u{1D561}",
  pound: "\xA3",
  pr: "\u227A",
  prE: "\u2AB3",
  prap: "\u2AB7",
  prcue: "\u227C",
  pre: "\u2AAF",
  prec: "\u227A",
  precapprox: "\u2AB7",
  preccurlyeq: "\u227C",
  preceq: "\u2AAF",
  precnapprox: "\u2AB9",
  precneqq: "\u2AB5",
  precnsim: "\u22E8",
  precsim: "\u227E",
  prime: "\u2032",
  primes: "\u2119",
  prnE: "\u2AB5",
  prnap: "\u2AB9",
  prnsim: "\u22E8",
  prod: "\u220F",
  profalar: "\u232E",
  profline: "\u2312",
  profsurf: "\u2313",
  prop: "\u221D",
  propto: "\u221D",
  prsim: "\u227E",
  prurel: "\u22B0",
  pscr: "\u{1D4C5}",
  psi: "\u03C8",
  puncsp: "\u2008",
  qfr: "\u{1D52E}",
  qint: "\u2A0C",
  qopf: "\u{1D562}",
  qprime: "\u2057",
  qscr: "\u{1D4C6}",
  quaternions: "\u210D",
  quatint: "\u2A16",
  quest: "?",
  questeq: "\u225F",
  quot: '"',
  rAarr: "\u21DB",
  rArr: "\u21D2",
  rAtail: "\u291C",
  rBarr: "\u290F",
  rHar: "\u2964",
  race: "\u223D\u0331",
  racute: "\u0155",
  radic: "\u221A",
  raemptyv: "\u29B3",
  rang: "\u27E9",
  rangd: "\u2992",
  range: "\u29A5",
  rangle: "\u27E9",
  raquo: "\xBB",
  rarr: "\u2192",
  rarrap: "\u2975",
  rarrb: "\u21E5",
  rarrbfs: "\u2920",
  rarrc: "\u2933",
  rarrfs: "\u291E",
  rarrhk: "\u21AA",
  rarrlp: "\u21AC",
  rarrpl: "\u2945",
  rarrsim: "\u2974",
  rarrtl: "\u21A3",
  rarrw: "\u219D",
  ratail: "\u291A",
  ratio: "\u2236",
  rationals: "\u211A",
  rbarr: "\u290D",
  rbbrk: "\u2773",
  rbrace: "}",
  rbrack: "]",
  rbrke: "\u298C",
  rbrksld: "\u298E",
  rbrkslu: "\u2990",
  rcaron: "\u0159",
  rcedil: "\u0157",
  rceil: "\u2309",
  rcub: "}",
  rcy: "\u0440",
  rdca: "\u2937",
  rdldhar: "\u2969",
  rdquo: "\u201D",
  rdquor: "\u201D",
  rdsh: "\u21B3",
  real: "\u211C",
  realine: "\u211B",
  realpart: "\u211C",
  reals: "\u211D",
  rect: "\u25AD",
  reg: "\xAE",
  rfisht: "\u297D",
  rfloor: "\u230B",
  rfr: "\u{1D52F}",
  rhard: "\u21C1",
  rharu: "\u21C0",
  rharul: "\u296C",
  rho: "\u03C1",
  rhov: "\u03F1",
  rightarrow: "\u2192",
  rightarrowtail: "\u21A3",
  rightharpoondown: "\u21C1",
  rightharpoonup: "\u21C0",
  rightleftarrows: "\u21C4",
  rightleftharpoons: "\u21CC",
  rightrightarrows: "\u21C9",
  rightsquigarrow: "\u219D",
  rightthreetimes: "\u22CC",
  ring: "\u02DA",
  risingdotseq: "\u2253",
  rlarr: "\u21C4",
  rlhar: "\u21CC",
  rlm: "\u200F",
  rmoust: "\u23B1",
  rmoustache: "\u23B1",
  rnmid: "\u2AEE",
  roang: "\u27ED",
  roarr: "\u21FE",
  robrk: "\u27E7",
  ropar: "\u2986",
  ropf: "\u{1D563}",
  roplus: "\u2A2E",
  rotimes: "\u2A35",
  rpar: ")",
  rpargt: "\u2994",
  rppolint: "\u2A12",
  rrarr: "\u21C9",
  rsaquo: "\u203A",
  rscr: "\u{1D4C7}",
  rsh: "\u21B1",
  rsqb: "]",
  rsquo: "\u2019",
  rsquor: "\u2019",
  rthree: "\u22CC",
  rtimes: "\u22CA",
  rtri: "\u25B9",
  rtrie: "\u22B5",
  rtrif: "\u25B8",
  rtriltri: "\u29CE",
  ruluhar: "\u2968",
  rx: "\u211E",
  sacute: "\u015B",
  sbquo: "\u201A",
  sc: "\u227B",
  scE: "\u2AB4",
  scap: "\u2AB8",
  scaron: "\u0161",
  sccue: "\u227D",
  sce: "\u2AB0",
  scedil: "\u015F",
  scirc: "\u015D",
  scnE: "\u2AB6",
  scnap: "\u2ABA",
  scnsim: "\u22E9",
  scpolint: "\u2A13",
  scsim: "\u227F",
  scy: "\u0441",
  sdot: "\u22C5",
  sdotb: "\u22A1",
  sdote: "\u2A66",
  seArr: "\u21D8",
  searhk: "\u2925",
  searr: "\u2198",
  searrow: "\u2198",
  sect: "\xA7",
  semi: ";",
  seswar: "\u2929",
  setminus: "\u2216",
  setmn: "\u2216",
  sext: "\u2736",
  sfr: "\u{1D530}",
  sfrown: "\u2322",
  sharp: "\u266F",
  shchcy: "\u0449",
  shcy: "\u0448",
  shortmid: "\u2223",
  shortparallel: "\u2225",
  shy: "\xAD",
  sigma: "\u03C3",
  sigmaf: "\u03C2",
  sigmav: "\u03C2",
  sim: "\u223C",
  simdot: "\u2A6A",
  sime: "\u2243",
  simeq: "\u2243",
  simg: "\u2A9E",
  simgE: "\u2AA0",
  siml: "\u2A9D",
  simlE: "\u2A9F",
  simne: "\u2246",
  simplus: "\u2A24",
  simrarr: "\u2972",
  slarr: "\u2190",
  smallsetminus: "\u2216",
  smashp: "\u2A33",
  smeparsl: "\u29E4",
  smid: "\u2223",
  smile: "\u2323",
  smt: "\u2AAA",
  smte: "\u2AAC",
  smtes: "\u2AAC\uFE00",
  softcy: "\u044C",
  sol: "/",
  solb: "\u29C4",
  solbar: "\u233F",
  sopf: "\u{1D564}",
  spades: "\u2660",
  spadesuit: "\u2660",
  spar: "\u2225",
  sqcap: "\u2293",
  sqcaps: "\u2293\uFE00",
  sqcup: "\u2294",
  sqcups: "\u2294\uFE00",
  sqsub: "\u228F",
  sqsube: "\u2291",
  sqsubset: "\u228F",
  sqsubseteq: "\u2291",
  sqsup: "\u2290",
  sqsupe: "\u2292",
  sqsupset: "\u2290",
  sqsupseteq: "\u2292",
  squ: "\u25A1",
  square: "\u25A1",
  squarf: "\u25AA",
  squf: "\u25AA",
  srarr: "\u2192",
  sscr: "\u{1D4C8}",
  ssetmn: "\u2216",
  ssmile: "\u2323",
  sstarf: "\u22C6",
  star: "\u2606",
  starf: "\u2605",
  straightepsilon: "\u03F5",
  straightphi: "\u03D5",
  strns: "\xAF",
  sub: "\u2282",
  subE: "\u2AC5",
  subdot: "\u2ABD",
  sube: "\u2286",
  subedot: "\u2AC3",
  submult: "\u2AC1",
  subnE: "\u2ACB",
  subne: "\u228A",
  subplus: "\u2ABF",
  subrarr: "\u2979",
  subset: "\u2282",
  subseteq: "\u2286",
  subseteqq: "\u2AC5",
  subsetneq: "\u228A",
  subsetneqq: "\u2ACB",
  subsim: "\u2AC7",
  subsub: "\u2AD5",
  subsup: "\u2AD3",
  succ: "\u227B",
  succapprox: "\u2AB8",
  succcurlyeq: "\u227D",
  succeq: "\u2AB0",
  succnapprox: "\u2ABA",
  succneqq: "\u2AB6",
  succnsim: "\u22E9",
  succsim: "\u227F",
  sum: "\u2211",
  sung: "\u266A",
  sup1: "\xB9",
  sup2: "\xB2",
  sup3: "\xB3",
  sup: "\u2283",
  supE: "\u2AC6",
  supdot: "\u2ABE",
  supdsub: "\u2AD8",
  supe: "\u2287",
  supedot: "\u2AC4",
  suphsol: "\u27C9",
  suphsub: "\u2AD7",
  suplarr: "\u297B",
  supmult: "\u2AC2",
  supnE: "\u2ACC",
  supne: "\u228B",
  supplus: "\u2AC0",
  supset: "\u2283",
  supseteq: "\u2287",
  supseteqq: "\u2AC6",
  supsetneq: "\u228B",
  supsetneqq: "\u2ACC",
  supsim: "\u2AC8",
  supsub: "\u2AD4",
  supsup: "\u2AD6",
  swArr: "\u21D9",
  swarhk: "\u2926",
  swarr: "\u2199",
  swarrow: "\u2199",
  swnwar: "\u292A",
  szlig: "\xDF",
  target: "\u2316",
  tau: "\u03C4",
  tbrk: "\u23B4",
  tcaron: "\u0165",
  tcedil: "\u0163",
  tcy: "\u0442",
  tdot: "\u20DB",
  telrec: "\u2315",
  tfr: "\u{1D531}",
  there4: "\u2234",
  therefore: "\u2234",
  theta: "\u03B8",
  thetasym: "\u03D1",
  thetav: "\u03D1",
  thickapprox: "\u2248",
  thicksim: "\u223C",
  thinsp: "\u2009",
  thkap: "\u2248",
  thksim: "\u223C",
  thorn: "\xFE",
  tilde: "\u02DC",
  times: "\xD7",
  timesb: "\u22A0",
  timesbar: "\u2A31",
  timesd: "\u2A30",
  tint: "\u222D",
  toea: "\u2928",
  top: "\u22A4",
  topbot: "\u2336",
  topcir: "\u2AF1",
  topf: "\u{1D565}",
  topfork: "\u2ADA",
  tosa: "\u2929",
  tprime: "\u2034",
  trade: "\u2122",
  triangle: "\u25B5",
  triangledown: "\u25BF",
  triangleleft: "\u25C3",
  trianglelefteq: "\u22B4",
  triangleq: "\u225C",
  triangleright: "\u25B9",
  trianglerighteq: "\u22B5",
  tridot: "\u25EC",
  trie: "\u225C",
  triminus: "\u2A3A",
  triplus: "\u2A39",
  trisb: "\u29CD",
  tritime: "\u2A3B",
  trpezium: "\u23E2",
  tscr: "\u{1D4C9}",
  tscy: "\u0446",
  tshcy: "\u045B",
  tstrok: "\u0167",
  twixt: "\u226C",
  twoheadleftarrow: "\u219E",
  twoheadrightarrow: "\u21A0",
  uArr: "\u21D1",
  uHar: "\u2963",
  uacute: "\xFA",
  uarr: "\u2191",
  ubrcy: "\u045E",
  ubreve: "\u016D",
  ucirc: "\xFB",
  ucy: "\u0443",
  udarr: "\u21C5",
  udblac: "\u0171",
  udhar: "\u296E",
  ufisht: "\u297E",
  ufr: "\u{1D532}",
  ugrave: "\xF9",
  uharl: "\u21BF",
  uharr: "\u21BE",
  uhblk: "\u2580",
  ulcorn: "\u231C",
  ulcorner: "\u231C",
  ulcrop: "\u230F",
  ultri: "\u25F8",
  umacr: "\u016B",
  uml: "\xA8",
  uogon: "\u0173",
  uopf: "\u{1D566}",
  uparrow: "\u2191",
  updownarrow: "\u2195",
  upharpoonleft: "\u21BF",
  upharpoonright: "\u21BE",
  uplus: "\u228E",
  upsi: "\u03C5",
  upsih: "\u03D2",
  upsilon: "\u03C5",
  upuparrows: "\u21C8",
  urcorn: "\u231D",
  urcorner: "\u231D",
  urcrop: "\u230E",
  uring: "\u016F",
  urtri: "\u25F9",
  uscr: "\u{1D4CA}",
  utdot: "\u22F0",
  utilde: "\u0169",
  utri: "\u25B5",
  utrif: "\u25B4",
  uuarr: "\u21C8",
  uuml: "\xFC",
  uwangle: "\u29A7",
  vArr: "\u21D5",
  vBar: "\u2AE8",
  vBarv: "\u2AE9",
  vDash: "\u22A8",
  vangrt: "\u299C",
  varepsilon: "\u03F5",
  varkappa: "\u03F0",
  varnothing: "\u2205",
  varphi: "\u03D5",
  varpi: "\u03D6",
  varpropto: "\u221D",
  varr: "\u2195",
  varrho: "\u03F1",
  varsigma: "\u03C2",
  varsubsetneq: "\u228A\uFE00",
  varsubsetneqq: "\u2ACB\uFE00",
  varsupsetneq: "\u228B\uFE00",
  varsupsetneqq: "\u2ACC\uFE00",
  vartheta: "\u03D1",
  vartriangleleft: "\u22B2",
  vartriangleright: "\u22B3",
  vcy: "\u0432",
  vdash: "\u22A2",
  vee: "\u2228",
  veebar: "\u22BB",
  veeeq: "\u225A",
  vellip: "\u22EE",
  verbar: "|",
  vert: "|",
  vfr: "\u{1D533}",
  vltri: "\u22B2",
  vnsub: "\u2282\u20D2",
  vnsup: "\u2283\u20D2",
  vopf: "\u{1D567}",
  vprop: "\u221D",
  vrtri: "\u22B3",
  vscr: "\u{1D4CB}",
  vsubnE: "\u2ACB\uFE00",
  vsubne: "\u228A\uFE00",
  vsupnE: "\u2ACC\uFE00",
  vsupne: "\u228B\uFE00",
  vzigzag: "\u299A",
  wcirc: "\u0175",
  wedbar: "\u2A5F",
  wedge: "\u2227",
  wedgeq: "\u2259",
  weierp: "\u2118",
  wfr: "\u{1D534}",
  wopf: "\u{1D568}",
  wp: "\u2118",
  wr: "\u2240",
  wreath: "\u2240",
  wscr: "\u{1D4CC}",
  xcap: "\u22C2",
  xcirc: "\u25EF",
  xcup: "\u22C3",
  xdtri: "\u25BD",
  xfr: "\u{1D535}",
  xhArr: "\u27FA",
  xharr: "\u27F7",
  xi: "\u03BE",
  xlArr: "\u27F8",
  xlarr: "\u27F5",
  xmap: "\u27FC",
  xnis: "\u22FB",
  xodot: "\u2A00",
  xopf: "\u{1D569}",
  xoplus: "\u2A01",
  xotime: "\u2A02",
  xrArr: "\u27F9",
  xrarr: "\u27F6",
  xscr: "\u{1D4CD}",
  xsqcup: "\u2A06",
  xuplus: "\u2A04",
  xutri: "\u25B3",
  xvee: "\u22C1",
  xwedge: "\u22C0",
  yacute: "\xFD",
  yacy: "\u044F",
  ycirc: "\u0177",
  ycy: "\u044B",
  yen: "\xA5",
  yfr: "\u{1D536}",
  yicy: "\u0457",
  yopf: "\u{1D56A}",
  yscr: "\u{1D4CE}",
  yucy: "\u044E",
  yuml: "\xFF",
  zacute: "\u017A",
  zcaron: "\u017E",
  zcy: "\u0437",
  zdot: "\u017C",
  zeetrf: "\u2128",
  zeta: "\u03B6",
  zfr: "\u{1D537}",
  zhcy: "\u0436",
  zigrarr: "\u21DD",
  zopf: "\u{1D56B}",
  zscr: "\u{1D4CF}",
  zwj: "\u200D",
  zwnj: "\u200C"
};
var own = {}.hasOwnProperty;
function decodeNamedCharacterReference(value) {
  return own.call(characterEntities, value) ? characterEntities[value] : false;
}
function splice(list22, start, remove, items) {
  const end = list22.length;
  let chunkStart = 0;
  let parameters;
  if (start < 0) {
    start = -start > end ? 0 : end + start;
  } else {
    start = start > end ? end : start;
  }
  remove = remove > 0 ? remove : 0;
  if (items.length < 1e4) {
    parameters = Array.from(items);
    parameters.unshift(start, remove);
    list22.splice(...parameters);
  } else {
    if (remove) list22.splice(start, remove);
    while (chunkStart < items.length) {
      parameters = items.slice(chunkStart, chunkStart + 1e4);
      parameters.unshift(start, 0);
      list22.splice(...parameters);
      chunkStart += 1e4;
      start += 1e4;
    }
  }
}
function push(list22, items) {
  if (list22.length > 0) {
    splice(list22, list22.length, 0, items);
    return list22;
  }
  return items;
}
var hasOwnProperty = {}.hasOwnProperty;
function combineExtensions(extensions) {
  const all2 = {};
  let index2 = -1;
  while (++index2 < extensions.length) {
    syntaxExtension(all2, extensions[index2]);
  }
  return all2;
}
function syntaxExtension(all2, extension2) {
  let hook;
  for (hook in extension2) {
    const maybe = hasOwnProperty.call(all2, hook) ? all2[hook] : void 0;
    const left = maybe || (all2[hook] = {});
    const right = extension2[hook];
    let code22;
    if (right) {
      for (code22 in right) {
        if (!hasOwnProperty.call(left, code22)) left[code22] = [];
        const value = right[code22];
        constructs(
          // @ts-expect-error Looks like a list.
          left[code22],
          Array.isArray(value) ? value : value ? [value] : []
        );
      }
    }
  }
}
function constructs(existing, list22) {
  let index2 = -1;
  const before = [];
  while (++index2 < list22.length) {
    ;
    (list22[index2].add === "after" ? existing : before).push(list22[index2]);
  }
  splice(existing, 0, 0, before);
}
function decodeNumericCharacterReference(value, base) {
  const code22 = Number.parseInt(value, base);
  if (
    // C0 except for HT, LF, FF, CR, space.
    code22 < 9 || code22 === 11 || code22 > 13 && code22 < 32 || // Control character (DEL) of C0, and C1 controls.
    code22 > 126 && code22 < 160 || // Lone high surrogates and low surrogates.
    code22 > 55295 && code22 < 57344 || // Noncharacters.
    code22 > 64975 && code22 < 65008 || /* eslint-disable no-bitwise */
    (code22 & 65535) === 65535 || (code22 & 65535) === 65534 || /* eslint-enable no-bitwise */
    // Out of range
    code22 > 1114111
  ) {
    return "\uFFFD";
  }
  return String.fromCodePoint(code22);
}
function normalizeIdentifier(value) {
  return value.replace(/[\t\n\r ]+/g, " ").replace(/^ | $/g, "").toLowerCase().toUpperCase();
}
var asciiAlpha = regexCheck(/[A-Za-z]/);
var asciiAlphanumeric = regexCheck(/[\dA-Za-z]/);
var asciiAtext = regexCheck(/[#-'*+\--9=?A-Z^-~]/);
function asciiControl(code22) {
  return (
    // Special whitespace codes (which have negative values), C0 and Control
    // character DEL
    code22 !== null && (code22 < 32 || code22 === 127)
  );
}
var asciiDigit = regexCheck(/\d/);
var asciiHexDigit = regexCheck(/[\dA-Fa-f]/);
var asciiPunctuation = regexCheck(/[!-/:-@[-`{-~]/);
function markdownLineEnding(code22) {
  return code22 !== null && code22 < -2;
}
function markdownLineEndingOrSpace(code22) {
  return code22 !== null && (code22 < 0 || code22 === 32);
}
function markdownSpace(code22) {
  return code22 === -2 || code22 === -1 || code22 === 32;
}
var unicodePunctuation = regexCheck(new RegExp("\\p{P}|\\p{S}", "u"));
var unicodeWhitespace = regexCheck(/\s/);
function regexCheck(regex) {
  return check2;
  function check2(code22) {
    return code22 !== null && code22 > -1 && regex.test(String.fromCharCode(code22));
  }
}
function factorySpace(effects, ok3, type, max) {
  const limit = max ? max - 1 : Infinity;
  let size = 0;
  return start;
  function start(code22) {
    if (markdownSpace(code22)) {
      effects.enter(type);
      return prefix(code22);
    }
    return ok3(code22);
  }
  function prefix(code22) {
    if (markdownSpace(code22) && size++ < limit) {
      effects.consume(code22);
      return prefix;
    }
    effects.exit(type);
    return ok3(code22);
  }
}
function factorySpaceMinMax(effects, ok3, nok, type, min, max) {
  let size = 0;
  return start;
  function start(code22) {
    if (max > 0 && markdownSpace(code22)) {
      effects.enter(type);
      return prefix(code22);
    }
    return after(code22);
  }
  function prefix(code22) {
    if (markdownSpace(code22) && size < max) {
      effects.consume(code22);
      size++;
      return prefix;
    }
    effects.exit(type);
    return after(code22);
  }
  function after(code22) {
    return size >= min ? ok3(code22) : nok(code22);
  }
}
var content = {
  tokenize: initializeContent
};
function initializeContent(effects) {
  const contentStart = effects.attempt(this.parser.constructs.contentInitial, afterContentStartConstruct, paragraphInitial);
  let previous3;
  return contentStart;
  function afterContentStartConstruct(code22) {
    if (code22 === null) {
      effects.consume(code22);
      return;
    }
    effects.enter("lineEnding");
    effects.consume(code22);
    effects.exit("lineEnding");
    return factorySpace(effects, contentStart, "linePrefix");
  }
  function paragraphInitial(code22) {
    effects.enter("paragraph");
    return lineStart(code22);
  }
  function lineStart(code22) {
    const token2 = effects.enter("chunkText", {
      contentType: "text",
      previous: previous3
    });
    if (previous3) {
      previous3.next = token2;
    }
    previous3 = token2;
    return data(code22);
  }
  function data(code22) {
    if (code22 === null) {
      effects.exit("chunkText");
      effects.exit("paragraph");
      effects.consume(code22);
      return;
    }
    if (markdownLineEnding(code22)) {
      effects.consume(code22);
      effects.exit("chunkText");
      return lineStart;
    }
    effects.consume(code22);
    return data;
  }
}
var EditMap = class {
  /**
   * Create a new edit map.
   *
   * @returns
   *   New instance.
   */
  constructor() {
    this.index = /* @__PURE__ */ new Map();
    this.map = [];
  }
  /**
   * Create an edit: a remove and/or add at a certain place.
   *
   * @param {number} index
   *   Index at which to apply the edit.
   * @param {number} remove
   *   Count of items to remove at the index.
   * @param {Array<Event>} add
   *   Items to add at the index.
   * @returns {undefined}
   *   Nothing.
   */
  add(index2, remove, add) {
    addImplementation(this, index2, remove, add, false);
  }
  /**
   * Create an edit: but insert `add` before existing additions, instead of
   * after them.
   *
   * @param {number} index
   *   Index at which to apply the edit.
   * @param {number} remove
   *   Count of items to remove at the index.
   * @param {Array<Event>} add
   *   Items to add at the index.
   * @returns {undefined}
   *   Nothing.
   */
  addBefore(index2, remove, add) {
    addImplementation(this, index2, remove, add, true);
  }
  /**
   * Done, change the events.
   *
   * @param {Array<Event>} events
   *   List of events to apply the edits to.
   * @returns {undefined}
   *   Nothing.
   */
  consume(events) {
    this.map.sort(function(a, b) {
      return a[0] - b[0];
    });
    if (this.map.length === 0) {
      return;
    }
    let index2 = this.map.length;
    const vecs = [];
    while (index2 > 0) {
      index2 -= 1;
      vecs.push(events.slice(this.map[index2][0] + this.map[index2][1]), this.map[index2][2]);
      events.length = this.map[index2][0];
    }
    vecs.push(events.slice());
    events.length = 0;
    let slice = vecs.pop();
    while (slice) {
      for (const element of slice) {
        events.push(element);
      }
      slice = vecs.pop();
    }
    this.map.length = 0;
    this.index.clear();
  }
};
function addImplementation(editMap, at, remove, add, before) {
  if (remove === 0 && add.length === 0) {
    return;
  }
  const existing = editMap.index.get(at);
  if (existing) {
    existing[1] += remove;
    if (before) {
      add.push(...existing[2]);
      existing[2] = add;
    } else {
      existing[2].push(...add);
    }
    return;
  }
  const change = [at, remove, add];
  editMap.map.push(change);
  editMap.index.set(at, change);
}
var document = {
  tokenize: initializeDocument
};
var containerConstruct = {
  tokenize: tokenizeContainer
};
function initializeDocument(effects) {
  const self = this;
  const stack = [];
  let continued = 0;
  let childFlow;
  let childToken;
  let lineStartOffset;
  return start;
  function start(code22) {
    if (continued < stack.length) {
      const item2 = stack[continued];
      self.containerState = item2[1];
      return effects.attempt(item2[0].continuation, documentContinue, checkNewContainers)(code22);
    }
    return checkNewContainers(code22);
  }
  function documentContinue(code22) {
    continued++;
    if (self.containerState._closeFlow) {
      self.containerState._closeFlow = void 0;
      if (childFlow) {
        closeFlow();
      }
      const indexBeforeExits = self.events.length;
      let indexBeforeFlow = indexBeforeExits;
      let point3;
      while (indexBeforeFlow--) {
        if (self.events[indexBeforeFlow][0] === "exit" && self.events[indexBeforeFlow][1].type === "chunkFlow") {
          point3 = self.events[indexBeforeFlow][1].end;
          break;
        }
      }
      exitContainers(continued);
      let index2 = indexBeforeExits;
      while (index2 < self.events.length) {
        self.events[index2][1].end = {
          ...point3
        };
        index2++;
      }
      const editMap = new EditMap();
      editMap.add(indexBeforeFlow + 1, 0, self.events.slice(indexBeforeExits));
      editMap.add(indexBeforeExits, index2 - indexBeforeExits, []);
      editMap.consume(self.events);
      return checkNewContainers(code22);
    }
    return start(code22);
  }
  function checkNewContainers(code22) {
    if (continued === stack.length) {
      if (!childFlow) {
        return documentContinued(code22);
      }
      if (childFlow.currentConstruct && childFlow.currentConstruct.concrete) {
        return flowStart(code22);
      }
      self.interrupt = Boolean(childFlow.currentConstruct && !childFlow._gfmTableDynamicInterruptHack);
    }
    self.containerState = {};
    return effects.check(containerConstruct, thereIsANewContainer, thereIsNoNewContainer)(code22);
  }
  function thereIsANewContainer(code22) {
    if (childFlow) {
      closeFlow();
    }
    exitContainers(continued);
    return documentContinued(code22);
  }
  function thereIsNoNewContainer(code22) {
    self.parser.lazy[self.now().line] = continued !== stack.length;
    lineStartOffset = self.now().offset;
    return flowStart(code22);
  }
  function documentContinued(code22) {
    self.containerState = {};
    return effects.attempt(containerConstruct, containerContinue, flowStart)(code22);
  }
  function containerContinue(code22) {
    continued++;
    stack.push([self.currentConstruct, self.containerState]);
    return documentContinued(code22);
  }
  function flowStart(code22) {
    if (code22 === null) {
      if (childFlow) {
        closeFlow();
      }
      exitContainers(0);
      effects.consume(code22);
      return;
    }
    childFlow = childFlow || self.parser.flow(self.now());
    effects.enter("chunkFlow", {
      _tokenizer: childFlow,
      contentType: "flow",
      previous: childToken
    });
    return flowContinue(code22);
  }
  function flowContinue(code22) {
    if (code22 === null) {
      writeToChild(effects.exit("chunkFlow"), true);
      exitContainers(0);
      effects.consume(code22);
      return;
    }
    if (markdownLineEnding(code22)) {
      effects.consume(code22);
      writeToChild(effects.exit("chunkFlow"));
      continued = 0;
      self.interrupt = void 0;
      return start;
    }
    effects.consume(code22);
    return flowContinue;
  }
  function writeToChild(token2, endOfFile) {
    const stream = self.sliceStream(token2);
    if (endOfFile) {
      stream.push(null);
    }
    token2.previous = childToken;
    if (childToken) {
      childToken.next = token2;
    }
    childToken = token2;
    childFlow.defineSkip(token2.start);
    childFlow.write(stream);
    if (self.parser.lazy[token2.start.line]) {
      let index2 = childFlow.events.length;
      while (index2--) {
        if (
          // The token starts before the line ending…
          childFlow.events[index2][1].start.offset < lineStartOffset && // …and either is not ended yet…
          (!childFlow.events[index2][1].end || // …or ends after it.
          childFlow.events[index2][1].end.offset > lineStartOffset)
        ) {
          return;
        }
      }
      const indexBeforeExits = self.events.length;
      let indexBeforeFlow = indexBeforeExits;
      let seen;
      let point3;
      while (indexBeforeFlow--) {
        if (self.events[indexBeforeFlow][0] === "exit" && self.events[indexBeforeFlow][1].type === "chunkFlow") {
          if (seen) {
            point3 = self.events[indexBeforeFlow][1].end;
            break;
          }
          seen = true;
        }
      }
      exitContainers(continued);
      index2 = indexBeforeExits;
      while (index2 < self.events.length) {
        self.events[index2][1].end = {
          ...point3
        };
        index2++;
      }
      const editMap = new EditMap();
      editMap.add(indexBeforeFlow + 1, 0, self.events.slice(indexBeforeExits));
      editMap.add(indexBeforeExits, index2 - indexBeforeExits, []);
      editMap.consume(self.events);
    }
  }
  function exitContainers(size) {
    let index2 = stack.length;
    while (index2-- > size) {
      const entry = stack[index2];
      self.containerState = entry[1];
      entry[0].exit.call(self, effects);
    }
    stack.length = size;
  }
  function closeFlow() {
    childFlow.write([null]);
    childToken = void 0;
    childFlow = void 0;
    self.containerState._closeFlow = void 0;
  }
}
function tokenizeContainer(effects, ok3, nok) {
  return factorySpace(effects, effects.attempt(this.parser.constructs.document, ok3, nok), "linePrefix", this.parser.constructs.disable.null.includes("codeIndented") ? void 0 : 4);
}
function classifyCharacter(code22) {
  if (code22 === null || markdownLineEndingOrSpace(code22) || unicodeWhitespace(code22)) {
    return 1;
  }
  if (unicodePunctuation(code22)) {
    return 2;
  }
}
function resolveAll(constructs2, events, context) {
  const called = [];
  let index2 = -1;
  while (++index2 < constructs2.length) {
    const resolve2 = constructs2[index2].resolveAll;
    if (resolve2 && !called.includes(resolve2)) {
      events = resolve2(events, context);
      called.push(resolve2);
    }
  }
  return events;
}
var attention = {
  name: "attention",
  resolveAll: resolveAllAttention,
  tokenize: tokenizeAttention
};
function resolveAllAttention(events, context) {
  let index2 = -1;
  let nextEvents;
  while (++index2 < events.length) {
    if (events[index2][0] === "enter" && events[index2][1].type === "attentionSequence" && events[index2][1]._close) {
      let open2 = index2;
      while (open2--) {
        if (events[open2][0] === "exit" && events[open2][1].type === "attentionSequence" && events[open2][1]._open && // If the markers are the same:
        context.sliceSerialize(events[open2][1]).charCodeAt(0) === context.sliceSerialize(events[index2][1]).charCodeAt(0)) {
          if ((events[open2][1]._close || events[index2][1]._open) && (events[index2][1].end.offset - events[index2][1].start.offset) % 3 && !((events[open2][1].end.offset - events[open2][1].start.offset + events[index2][1].end.offset - events[index2][1].start.offset) % 3)) {
            continue;
          }
          const use = events[open2][1].end.offset - events[open2][1].start.offset > 1 && events[index2][1].end.offset - events[index2][1].start.offset > 1 ? 2 : 1;
          const start = {
            ...events[open2][1].end
          };
          const end = {
            ...events[index2][1].start
          };
          movePoint(start, -use);
          movePoint(end, use);
          const openingSequence = {
            type: use > 1 ? "strongSequence" : "emphasisSequence",
            start,
            end: {
              ...events[open2][1].end
            }
          };
          const closingSequence = {
            type: use > 1 ? "strongSequence" : "emphasisSequence",
            start: {
              ...events[index2][1].start
            },
            end
          };
          const text42 = {
            type: use > 1 ? "strongText" : "emphasisText",
            start: {
              ...events[open2][1].end
            },
            end: {
              ...events[index2][1].start
            }
          };
          const group = {
            type: use > 1 ? "strong" : "emphasis",
            start: {
              ...openingSequence.start
            },
            end: {
              ...closingSequence.end
            }
          };
          events[open2][1].end = {
            ...openingSequence.start
          };
          events[index2][1].start = {
            ...closingSequence.end
          };
          nextEvents = [];
          if (events[open2][1].end.offset - events[open2][1].start.offset) {
            nextEvents = push(nextEvents, [["enter", events[open2][1], context], ["exit", events[open2][1], context]]);
          }
          nextEvents = push(nextEvents, [["enter", group, context], ["enter", openingSequence, context], ["exit", openingSequence, context], ["enter", text42, context]]);
          nextEvents = push(nextEvents, resolveAll(context.parser.constructs.insideSpan.null, events.slice(open2 + 1, index2), context));
          nextEvents = push(nextEvents, [["exit", text42, context], ["enter", closingSequence, context], ["exit", closingSequence, context], ["exit", group, context]]);
          let offset = 0;
          if (events[index2][1].end.offset - events[index2][1].start.offset) {
            offset = 2;
            nextEvents = push(nextEvents, [["enter", events[index2][1], context], ["exit", events[index2][1], context]]);
          }
          splice(events, open2 - 1, index2 - open2 + 3, nextEvents);
          index2 = open2 + nextEvents.length - offset - 2;
          break;
        }
      }
    }
  }
  index2 = -1;
  while (++index2 < events.length) {
    if (events[index2][1].type === "attentionSequence") {
      events[index2][1].type = "data";
    }
  }
  return events;
}
function tokenizeAttention(effects, ok3) {
  const attentionMarkers2 = this.parser.constructs.attentionMarkers.null;
  const previous3 = this.previous;
  const before = classifyCharacter(previous3);
  let marker;
  return start;
  function start(code22) {
    marker = code22;
    effects.enter("attentionSequence");
    return inside(code22);
  }
  function inside(code22) {
    if (code22 === marker) {
      effects.consume(code22);
      return inside;
    }
    const token2 = effects.exit("attentionSequence");
    const after = classifyCharacter(code22);
    const open2 = !after || after === 2 && before || attentionMarkers2.includes(code22) && code22 !== 42 && code22 !== 95;
    const close = !before || before === 2 && after || attentionMarkers2.includes(previous3) && previous3 !== 42 && previous3 !== 95;
    token2._open = Boolean(marker === 42 ? open2 : open2 && (before || !close));
    token2._close = Boolean(marker === 42 ? close : close && (after || !open2));
    return ok3(code22);
  }
}
function movePoint(point3, offset) {
  point3.column += offset;
  point3.offset += offset;
  point3._bufferIndex += offset;
}
var autolink = {
  name: "autolink",
  tokenize: tokenizeAutolink
};
function tokenizeAutolink(effects, ok3, nok) {
  let size = 0;
  return start;
  function start(code22) {
    effects.enter("autolink");
    effects.enter("autolinkMarker");
    effects.consume(code22);
    effects.exit("autolinkMarker");
    effects.enter("autolinkProtocol");
    return open2;
  }
  function open2(code22) {
    if (asciiAlpha(code22)) {
      effects.consume(code22);
      return schemeOrEmailAtext;
    }
    if (code22 === 64) {
      return nok(code22);
    }
    return emailAtext(code22);
  }
  function schemeOrEmailAtext(code22) {
    if (code22 === 43 || code22 === 45 || code22 === 46 || asciiAlphanumeric(code22)) {
      size = 1;
      return schemeInsideOrEmailAtext(code22);
    }
    return emailAtext(code22);
  }
  function schemeInsideOrEmailAtext(code22) {
    if (code22 === 58) {
      effects.consume(code22);
      size = 0;
      return urlInside;
    }
    if ((code22 === 43 || code22 === 45 || code22 === 46 || asciiAlphanumeric(code22)) && size++ < 32) {
      effects.consume(code22);
      return schemeInsideOrEmailAtext;
    }
    size = 0;
    return emailAtext(code22);
  }
  function urlInside(code22) {
    if (code22 === 62) {
      effects.exit("autolinkProtocol");
      effects.enter("autolinkMarker");
      effects.consume(code22);
      effects.exit("autolinkMarker");
      effects.exit("autolink");
      return ok3;
    }
    if (code22 === null || code22 === 32 || code22 === 60 || asciiControl(code22)) {
      return nok(code22);
    }
    effects.consume(code22);
    return urlInside;
  }
  function emailAtext(code22) {
    if (code22 === 64) {
      effects.consume(code22);
      return emailAtSignOrDot;
    }
    if (asciiAtext(code22)) {
      effects.consume(code22);
      return emailAtext;
    }
    return nok(code22);
  }
  function emailAtSignOrDot(code22) {
    return asciiAlphanumeric(code22) ? emailLabel(code22) : nok(code22);
  }
  function emailLabel(code22) {
    if (code22 === 46) {
      effects.consume(code22);
      size = 0;
      return emailAtSignOrDot;
    }
    if (code22 === 62) {
      effects.exit("autolinkProtocol").type = "autolinkEmail";
      effects.enter("autolinkMarker");
      effects.consume(code22);
      effects.exit("autolinkMarker");
      effects.exit("autolink");
      return ok3;
    }
    return emailValue(code22);
  }
  function emailValue(code22) {
    if ((code22 === 45 || asciiAlphanumeric(code22)) && size++ < 63) {
      const next = code22 === 45 ? emailValue : emailLabel;
      effects.consume(code22);
      return next;
    }
    return nok(code22);
  }
}
var blankLine = {
  partial: true,
  tokenize: tokenizeBlankLine
};
function tokenizeBlankLine(effects, ok3, nok) {
  return start;
  function start(code22) {
    return markdownSpace(code22) ? factorySpace(effects, after, "linePrefix")(code22) : after(code22);
  }
  function after(code22) {
    return code22 === null || markdownLineEnding(code22) ? ok3(code22) : nok(code22);
  }
}
var blockQuote = {
  continuation: {
    tokenize: tokenizeBlockQuoteContinuation
  },
  exit,
  name: "blockQuote",
  tokenize: tokenizeBlockQuoteStart
};
function tokenizeBlockQuoteStart(effects, ok3, nok) {
  const self = this;
  return start;
  function start(code22) {
    if (code22 === 62) {
      const state = self.containerState;
      if (!state.open) {
        effects.enter("blockQuote", {
          _container: true
        });
        state.open = true;
      }
      effects.enter("blockQuotePrefix");
      effects.enter("blockQuoteMarker");
      effects.consume(code22);
      effects.exit("blockQuoteMarker");
      return after;
    }
    return nok(code22);
  }
  function after(code22) {
    if (markdownSpace(code22)) {
      effects.enter("blockQuotePrefixWhitespace");
      effects.consume(code22);
      effects.exit("blockQuotePrefixWhitespace");
      effects.exit("blockQuotePrefix");
      return ok3;
    }
    effects.exit("blockQuotePrefix");
    return ok3(code22);
  }
}
function tokenizeBlockQuoteContinuation(effects, ok3, nok) {
  const self = this;
  return contStart;
  function contStart(code22) {
    if (markdownSpace(code22)) {
      return factorySpace(effects, contBefore, "linePrefix", self.parser.constructs.disable.null.includes("codeIndented") ? void 0 : 4)(code22);
    }
    return contBefore(code22);
  }
  function contBefore(code22) {
    return effects.attempt(blockQuote, ok3, nok)(code22);
  }
}
function exit(effects) {
  effects.exit("blockQuote");
}
var characterEscape = {
  name: "characterEscape",
  tokenize: tokenizeCharacterEscape
};
function tokenizeCharacterEscape(effects, ok3, nok) {
  return start;
  function start(code22) {
    effects.enter("characterEscape");
    effects.enter("escapeMarker");
    effects.consume(code22);
    effects.exit("escapeMarker");
    return inside;
  }
  function inside(code22) {
    if (asciiPunctuation(code22)) {
      effects.enter("characterEscapeValue");
      effects.consume(code22);
      effects.exit("characterEscapeValue");
      effects.exit("characterEscape");
      return ok3;
    }
    return nok(code22);
  }
}
var characterReference = {
  name: "characterReference",
  tokenize: tokenizeCharacterReference
};
function tokenizeCharacterReference(effects, ok3, nok) {
  const self = this;
  let size = 0;
  let max;
  let test;
  return start;
  function start(code22) {
    effects.enter("characterReference");
    effects.enter("characterReferenceMarker");
    effects.consume(code22);
    effects.exit("characterReferenceMarker");
    return open2;
  }
  function open2(code22) {
    if (code22 === 35) {
      effects.enter("characterReferenceMarkerNumeric");
      effects.consume(code22);
      effects.exit("characterReferenceMarkerNumeric");
      return numeric;
    }
    effects.enter("characterReferenceValue");
    max = 31;
    test = asciiAlphanumeric;
    return value(code22);
  }
  function numeric(code22) {
    if (code22 === 88 || code22 === 120) {
      effects.enter("characterReferenceMarkerHexadecimal");
      effects.consume(code22);
      effects.exit("characterReferenceMarkerHexadecimal");
      effects.enter("characterReferenceValue");
      max = 6;
      test = asciiHexDigit;
      return value;
    }
    effects.enter("characterReferenceValue");
    max = 7;
    test = asciiDigit;
    return value(code22);
  }
  function value(code22) {
    if (code22 === 59 && size) {
      const token2 = effects.exit("characterReferenceValue");
      if (test === asciiAlphanumeric && !decodeNamedCharacterReference(self.sliceSerialize(token2))) {
        return nok(code22);
      }
      effects.enter("characterReferenceMarker");
      effects.consume(code22);
      effects.exit("characterReferenceMarker");
      effects.exit("characterReference");
      return ok3;
    }
    if (test(code22) && size++ < max) {
      effects.consume(code22);
      return value;
    }
    return nok(code22);
  }
}
var nonLazyContinuation = {
  partial: true,
  tokenize: tokenizeNonLazyContinuation
};
function tokenizeNonLazyContinuation(effects, ok3, nok) {
  const self = this;
  return start;
  function start(code22) {
    if (code22 === null) {
      return nok(code22);
    }
    effects.enter("lineEnding");
    effects.consume(code22);
    effects.exit("lineEnding");
    return after;
  }
  function after(code22) {
    return self.parser.lazy[self.now().line] ? nok(code22) : ok3(code22);
  }
}
var codeFenced = {
  concrete: true,
  name: "codeFenced",
  tokenize: tokenizeCodeFenced
};
function tokenizeCodeFenced(effects, ok3, nok) {
  const self = this;
  const closeStart = {
    partial: true,
    tokenize: tokenizeCloseStart
  };
  let initialPrefix = 0;
  let sizeOpen = 0;
  let marker;
  return start;
  function start(code22) {
    return beforeSequenceOpen(code22);
  }
  function beforeSequenceOpen(code22) {
    const tail = self.events[self.events.length - 1];
    initialPrefix = tail && tail[1].type === "linePrefix" ? tail[2].sliceSerialize(tail[1], true).length : 0;
    marker = code22;
    effects.enter("codeFenced");
    effects.enter("codeFencedFence");
    effects.enter("codeFencedFenceSequence");
    return sequenceOpen(code22);
  }
  function sequenceOpen(code22) {
    if (code22 === marker) {
      sizeOpen++;
      effects.consume(code22);
      return sequenceOpen;
    }
    if (sizeOpen < 3) {
      return nok(code22);
    }
    effects.exit("codeFencedFenceSequence");
    return markdownSpace(code22) ? factorySpace(effects, infoBefore, "whitespace")(code22) : infoBefore(code22);
  }
  function infoBefore(code22) {
    if (code22 === null || markdownLineEnding(code22)) {
      effects.exit("codeFencedFence");
      return self.interrupt ? ok3(code22) : effects.check(nonLazyContinuation, atNonLazyBreak, after)(code22);
    }
    effects.enter("codeFencedFenceInfo");
    effects.enter("chunkString", {
      contentType: "string"
    });
    return info(code22);
  }
  function info(code22) {
    if (code22 === null || markdownLineEnding(code22)) {
      effects.exit("chunkString");
      effects.exit("codeFencedFenceInfo");
      return infoBefore(code22);
    }
    if (markdownSpace(code22)) {
      effects.exit("chunkString");
      effects.exit("codeFencedFenceInfo");
      return factorySpace(effects, metaBefore, "whitespace")(code22);
    }
    if (code22 === 96 && code22 === marker) {
      return nok(code22);
    }
    effects.consume(code22);
    return info;
  }
  function metaBefore(code22) {
    if (code22 === null || markdownLineEnding(code22)) {
      return infoBefore(code22);
    }
    effects.enter("codeFencedFenceMeta");
    effects.enter("chunkString", {
      contentType: "string"
    });
    return meta(code22);
  }
  function meta(code22) {
    if (code22 === null || markdownLineEnding(code22)) {
      effects.exit("chunkString");
      effects.exit("codeFencedFenceMeta");
      return infoBefore(code22);
    }
    if (code22 === 96 && code22 === marker) {
      return nok(code22);
    }
    effects.consume(code22);
    return meta;
  }
  function atNonLazyBreak(code22) {
    return effects.attempt(closeStart, after, contentBefore)(code22);
  }
  function contentBefore(code22) {
    effects.enter("lineEnding");
    effects.consume(code22);
    effects.exit("lineEnding");
    return contentStart;
  }
  function contentStart(code22) {
    return initialPrefix > 0 && markdownSpace(code22) ? factorySpace(effects, beforeContentChunk, "linePrefix", initialPrefix + 1)(code22) : beforeContentChunk(code22);
  }
  function beforeContentChunk(code22) {
    if (code22 === null || markdownLineEnding(code22)) {
      return effects.check(nonLazyContinuation, atNonLazyBreak, after)(code22);
    }
    effects.enter("codeFlowValue");
    return contentChunk(code22);
  }
  function contentChunk(code22) {
    if (code22 === null || markdownLineEnding(code22)) {
      effects.exit("codeFlowValue");
      return beforeContentChunk(code22);
    }
    effects.consume(code22);
    return contentChunk;
  }
  function after(code22) {
    effects.exit("codeFenced");
    return ok3(code22);
  }
  function tokenizeCloseStart(effects2, ok4, nok2) {
    let size = 0;
    return startBefore;
    function startBefore(code22) {
      effects2.enter("lineEnding");
      effects2.consume(code22);
      effects2.exit("lineEnding");
      return start2;
    }
    function start2(code22) {
      effects2.enter("codeFencedFence");
      return markdownSpace(code22) ? factorySpace(effects2, beforeSequenceClose, "linePrefix", self.parser.constructs.disable.null.includes("codeIndented") ? void 0 : 4)(code22) : beforeSequenceClose(code22);
    }
    function beforeSequenceClose(code22) {
      if (code22 === marker) {
        effects2.enter("codeFencedFenceSequence");
        return sequenceClose(code22);
      }
      return nok2(code22);
    }
    function sequenceClose(code22) {
      if (code22 === marker) {
        size++;
        effects2.consume(code22);
        return sequenceClose;
      }
      if (size >= sizeOpen) {
        effects2.exit("codeFencedFenceSequence");
        return markdownSpace(code22) ? factorySpace(effects2, sequenceCloseAfter, "whitespace")(code22) : sequenceCloseAfter(code22);
      }
      return nok2(code22);
    }
    function sequenceCloseAfter(code22) {
      if (code22 === null || markdownLineEnding(code22)) {
        effects2.exit("codeFencedFence");
        return ok4(code22);
      }
      return nok2(code22);
    }
  }
}
var codeIndented = {
  name: "codeIndented",
  tokenize: tokenizeCodeIndented
};
var furtherStart = {
  partial: true,
  tokenize: tokenizeFurtherStart
};
function tokenizeCodeIndented(effects, ok3, nok) {
  return start;
  function start(code22) {
    effects.enter("codeIndented");
    return factorySpaceMinMax(effects, atBreak, nok, "linePrefix", 4, 4)(code22);
  }
  function atBreak(code22) {
    if (code22 === null) {
      return after(code22);
    }
    if (markdownLineEnding(code22)) {
      return effects.attempt(furtherStart, atBreak, after)(code22);
    }
    effects.enter("codeFlowValue");
    return inside(code22);
  }
  function inside(code22) {
    if (code22 === null || markdownLineEnding(code22)) {
      effects.exit("codeFlowValue");
      return atBreak(code22);
    }
    effects.consume(code22);
    return inside;
  }
  function after(code22) {
    effects.exit("codeIndented");
    return ok3(code22);
  }
}
function tokenizeFurtherStart(effects, ok3, nok) {
  const self = this;
  return furtherStart2;
  function furtherStart2(code22) {
    if (self.parser.lazy[self.now().line]) {
      return nok(code22);
    }
    if (markdownLineEnding(code22)) {
      effects.enter("lineEnding");
      effects.consume(code22);
      effects.exit("lineEnding");
      return furtherStart2;
    }
    return factorySpaceMinMax(effects, ok3, onNotEnoughPrefix, "linePrefix", 4, 4)(code22);
  }
  function onNotEnoughPrefix(code22) {
    return markdownLineEnding(code22) ? furtherStart2(code22) : nok(code22);
  }
}
var codeText = {
  name: "codeText",
  previous,
  resolve: resolveCodeText,
  tokenize: tokenizeCodeText
};
function resolveCodeText(events) {
  let tailExitIndex = events.length - 4;
  let headEnterIndex = 3;
  let index2;
  let enter;
  if ((events[headEnterIndex][1].type === "lineEnding" || events[headEnterIndex][1].type === "space") && (events[tailExitIndex][1].type === "lineEnding" || events[tailExitIndex][1].type === "space")) {
    index2 = headEnterIndex;
    while (++index2 < tailExitIndex) {
      if (events[index2][1].type === "codeTextData") {
        events[headEnterIndex][1].type = "codeTextPadding";
        events[tailExitIndex][1].type = "codeTextPadding";
        headEnterIndex += 2;
        tailExitIndex -= 2;
        break;
      }
    }
  }
  index2 = headEnterIndex - 1;
  tailExitIndex++;
  while (++index2 <= tailExitIndex) {
    if (enter === void 0) {
      if (index2 !== tailExitIndex && events[index2][1].type !== "lineEnding") {
        enter = index2;
      }
    } else if (index2 === tailExitIndex || events[index2][1].type === "lineEnding") {
      events[enter][1].type = "codeTextData";
      if (index2 !== enter + 2) {
        events[enter][1].end = events[index2 - 1][1].end;
        events.splice(enter + 2, index2 - enter - 2);
        tailExitIndex -= index2 - enter - 2;
        index2 = enter + 2;
      }
      enter = void 0;
    }
  }
  return events;
}
function previous(code22) {
  return code22 !== 96 || this.events[this.events.length - 1][1].type === "characterEscape";
}
function tokenizeCodeText(effects, ok3, nok) {
  const self = this;
  let sizeOpen = 0;
  let size;
  let token2;
  return start;
  function start(code22) {
    effects.enter("codeText");
    effects.enter("codeTextSequence");
    return sequenceOpen(code22);
  }
  function sequenceOpen(code22) {
    if (code22 === 96) {
      effects.consume(code22);
      sizeOpen++;
      return sequenceOpen;
    }
    effects.exit("codeTextSequence");
    return between(code22);
  }
  function between(code22) {
    if (code22 === null) {
      return nok(code22);
    }
    if (code22 === 32) {
      effects.enter("space");
      effects.consume(code22);
      effects.exit("space");
      return between;
    }
    if (code22 === 96) {
      token2 = effects.enter("codeTextSequence");
      size = 0;
      return sequenceClose(code22);
    }
    if (markdownLineEnding(code22)) {
      effects.enter("lineEnding");
      effects.consume(code22);
      effects.exit("lineEnding");
      return between;
    }
    effects.enter("codeTextData");
    return data(code22);
  }
  function data(code22) {
    if (code22 === null || code22 === 32 || code22 === 96 || markdownLineEnding(code22)) {
      effects.exit("codeTextData");
      return between(code22);
    }
    effects.consume(code22);
    return data;
  }
  function sequenceClose(code22) {
    if (code22 === 96) {
      effects.consume(code22);
      size++;
      return sequenceClose;
    }
    if (size === sizeOpen) {
      effects.exit("codeTextSequence");
      effects.exit("codeText");
      return ok3(code22);
    }
    token2.type = "codeTextData";
    return data(code22);
  }
}
var SpliceBuffer = class {
  /**
   * @param {ReadonlyArray<T> | null | undefined} [initial]
   *   Initial items (optional).
   * @returns
   *   Splice buffer.
   */
  constructor(initial) {
    this.left = initial ? [...initial] : [];
    this.right = [];
  }
  /**
   * Array access;
   * does not move the cursor.
   *
   * @param {number} index
   *   Index.
   * @return {T}
   *   Item.
   */
  get(index2) {
    if (index2 < 0 || index2 >= this.left.length + this.right.length) {
      throw new RangeError("Cannot access index `" + index2 + "` in a splice buffer of size `" + (this.left.length + this.right.length) + "`");
    }
    if (index2 < this.left.length) return this.left[index2];
    return this.right[this.right.length - index2 + this.left.length - 1];
  }
  /**
   * The length of the splice buffer, one greater than the largest index in the
   * array.
   */
  get length() {
    return this.left.length + this.right.length;
  }
  /**
   * Remove and return `list[0]`;
   * moves the cursor to `0`.
   *
   * @returns {T | undefined}
   *   Item, optional.
   */
  shift() {
    this.setCursor(0);
    return this.right.pop();
  }
  /**
   * Slice the buffer to get an array;
   * does not move the cursor.
   *
   * @param {number} start
   *   Start.
   * @param {number | null | undefined} [end]
   *   End (optional).
   * @returns {Array<T>}
   *   Array of items.
   */
  slice(start, end) {
    const stop = end === null || end === void 0 ? Number.POSITIVE_INFINITY : end;
    if (stop < this.left.length) {
      return this.left.slice(start, stop);
    }
    if (start > this.left.length) {
      return this.right.slice(this.right.length - stop + this.left.length, this.right.length - start + this.left.length).reverse();
    }
    return this.left.slice(start).concat(this.right.slice(this.right.length - stop + this.left.length).reverse());
  }
  /**
   * Mimics the behavior of Array.prototype.splice() except for the change of
   * interface necessary to avoid segfaults when patching in very large arrays.
   *
   * This operation moves cursor is moved to `start` and results in the cursor
   * placed after any inserted items.
   *
   * @param {number} start
   *   Start;
   *   zero-based index at which to start changing the array;
   *   negative numbers count backwards from the end of the array and values
   *   that are out-of bounds are clamped to the appropriate end of the array.
   * @param {number | null | undefined} [deleteCount=0]
   *   Delete count (default: `0`);
   *   maximum number of elements to delete, starting from start.
   * @param {Array<T> | null | undefined} [items=[]]
   *   Items to include in place of the deleted items (default: `[]`).
   * @return {Array<T>}
   *   Any removed items.
   */
  splice(start, deleteCount, items) {
    const count2 = deleteCount || 0;
    this.setCursor(Math.trunc(start));
    const removed = this.right.splice(this.right.length - count2, Number.POSITIVE_INFINITY);
    if (items) chunkedPush(this.left, items);
    return removed.reverse();
  }
  /**
   * Remove and return the highest-numbered item in the array, so
   * `list[list.length - 1]`;
   * Moves the cursor to `length`.
   *
   * @returns {T | undefined}
   *   Item, optional.
   */
  pop() {
    this.setCursor(Number.POSITIVE_INFINITY);
    return this.left.pop();
  }
  /**
   * Inserts a single item to the high-numbered side of the array;
   * moves the cursor to `length`.
   *
   * @param {T} item
   *   Item.
   * @returns {undefined}
   *   Nothing.
   */
  push(item2) {
    this.setCursor(Number.POSITIVE_INFINITY);
    this.left.push(item2);
  }
  /**
   * Inserts many items to the high-numbered side of the array.
   * Moves the cursor to `length`.
   *
   * @param {Array<T>} items
   *   Items.
   * @returns {undefined}
   *   Nothing.
   */
  pushMany(items) {
    this.setCursor(Number.POSITIVE_INFINITY);
    chunkedPush(this.left, items);
  }
  /**
   * Inserts a single item to the low-numbered side of the array;
   * Moves the cursor to `0`.
   *
   * @param {T} item
   *   Item.
   * @returns {undefined}
   *   Nothing.
   */
  unshift(item2) {
    this.setCursor(0);
    this.right.push(item2);
  }
  /**
   * Inserts many items to the low-numbered side of the array;
   * moves the cursor to `0`.
   *
   * @param {Array<T>} items
   *   Items.
   * @returns {undefined}
   *   Nothing.
   */
  unshiftMany(items) {
    this.setCursor(0);
    chunkedPush(this.right, items.reverse());
  }
  /**
   * Move the cursor to a specific position in the array. Requires
   * time proportional to the distance moved.
   *
   * If `n < 0`, the cursor will end up at the beginning.
   * If `n > length`, the cursor will end up at the end.
   *
   * @param {number} n
   *   Position.
   * @return {undefined}
   *   Nothing.
   */
  setCursor(n) {
    if (n === this.left.length || n > this.left.length && this.right.length === 0 || n < 0 && this.left.length === 0) return;
    if (n < this.left.length) {
      const removed = this.left.splice(n, Number.POSITIVE_INFINITY);
      chunkedPush(this.right, removed.reverse());
    } else {
      const removed = this.right.splice(this.left.length + this.right.length - n, Number.POSITIVE_INFINITY);
      chunkedPush(this.left, removed.reverse());
    }
  }
};
function chunkedPush(list22, right) {
  let chunkStart = 0;
  if (right.length < 1e4) {
    list22.push(...right);
  } else {
    while (chunkStart < right.length) {
      list22.push(...right.slice(chunkStart, chunkStart + 1e4));
      chunkStart += 1e4;
    }
  }
}
function subtokenize(eventsArray) {
  const jumps = {};
  let index2 = -1;
  let event;
  let lineIndex;
  let otherIndex;
  let otherEvent;
  let parameters;
  let subevents;
  let more;
  const events = new SpliceBuffer(eventsArray);
  while (++index2 < events.length) {
    while (index2 in jumps) {
      index2 = jumps[index2];
    }
    event = events.get(index2);
    if (index2 && event[1].type === "chunkFlow" && events.get(index2 - 1)[1].type === "listItemPrefix") {
      subevents = event[1]._tokenizer.events;
      otherIndex = 0;
      if (otherIndex < subevents.length && subevents[otherIndex][1].type === "lineEndingBlank") {
        otherIndex += 2;
      }
      if (otherIndex < subevents.length && subevents[otherIndex][1].type === "content") {
        while (++otherIndex < subevents.length) {
          if (subevents[otherIndex][1].type === "content") {
            break;
          }
          if (subevents[otherIndex][1].type === "chunkText") {
            subevents[otherIndex][1]._isInFirstContentOfListItem = true;
            otherIndex++;
          }
        }
      }
    }
    if (event[0] === "enter") {
      if (event[1].contentType) {
        Object.assign(jumps, subcontent(events, index2));
        index2 = jumps[index2];
        more = true;
      }
    } else if (event[1]._container) {
      otherIndex = index2;
      lineIndex = void 0;
      while (otherIndex--) {
        otherEvent = events.get(otherIndex);
        if (otherEvent[1].type === "lineEnding" || otherEvent[1].type === "lineEndingBlank") {
          if (otherEvent[0] === "enter") {
            if (lineIndex) {
              events.get(lineIndex)[1].type = "lineEndingBlank";
            }
            otherEvent[1].type = "lineEnding";
            lineIndex = otherIndex;
          }
        } else if (otherEvent[1].type === "linePrefix" || otherEvent[1].type === "listItemIndent") {
        } else {
          break;
        }
      }
      if (lineIndex) {
        event[1].end = {
          ...events.get(lineIndex)[1].start
        };
        parameters = events.slice(lineIndex, index2);
        parameters.unshift(event);
        events.splice(lineIndex, index2 - lineIndex + 1, parameters);
      }
    }
  }
  splice(eventsArray, 0, Number.POSITIVE_INFINITY, events.slice(0));
  return !more;
}
function subcontent(events, eventIndex) {
  const token2 = events.get(eventIndex)[1];
  const context = events.get(eventIndex)[2];
  let startPosition = eventIndex - 1;
  const startPositions = [];
  let tokenizer = token2._tokenizer;
  if (!tokenizer) {
    tokenizer = context.parser[token2.contentType](token2.start);
    if (token2._contentTypeTextTrailing) {
      tokenizer._contentTypeTextTrailing = true;
    }
  }
  const childEvents = tokenizer.events;
  const jumps = [];
  const gaps = {};
  let stream;
  let previous3;
  let index2 = -1;
  let current = token2;
  let adjust = 0;
  let start = 0;
  const breaks = [start];
  while (current) {
    while (events.get(++startPosition)[1] !== current) {
    }
    startPositions.push(startPosition);
    if (!current._tokenizer) {
      stream = context.sliceStream(current);
      if (!current.next) {
        stream.push(null);
      }
      if (previous3) {
        tokenizer.defineSkip(current.start);
      }
      if (current._isInFirstContentOfListItem) {
        tokenizer._gfmTasklistFirstContentOfListItem = true;
      }
      tokenizer.write(stream);
      if (current._isInFirstContentOfListItem) {
        tokenizer._gfmTasklistFirstContentOfListItem = void 0;
      }
    }
    previous3 = current;
    current = current.next;
  }
  current = token2;
  while (++index2 < childEvents.length) {
    if (
      // Find a void token that includes a break.
      childEvents[index2][0] === "exit" && childEvents[index2 - 1][0] === "enter" && childEvents[index2][1].type === childEvents[index2 - 1][1].type && childEvents[index2][1].start.line !== childEvents[index2][1].end.line
    ) {
      start = index2 + 1;
      breaks.push(start);
      current._tokenizer = void 0;
      current.previous = void 0;
      current = current.next;
    }
  }
  tokenizer.events = [];
  if (current) {
    current._tokenizer = void 0;
    current.previous = void 0;
  } else {
    breaks.pop();
  }
  index2 = breaks.length;
  while (index2--) {
    const slice = childEvents.slice(breaks[index2], breaks[index2 + 1]);
    const start2 = startPositions.pop();
    jumps.push([start2, start2 + slice.length - 1]);
    events.splice(start2, 2, slice);
  }
  jumps.reverse();
  index2 = -1;
  while (++index2 < jumps.length) {
    gaps[adjust + jumps[index2][0]] = adjust + jumps[index2][1];
    adjust += jumps[index2][1] - jumps[index2][0] - 1;
  }
  return gaps;
}
var content2 = {
  resolve: resolveContent,
  tokenize: tokenizeContent
};
var continuationConstruct = {
  partial: true,
  tokenize: tokenizeContinuation
};
function resolveContent(events) {
  subtokenize(events);
  return events;
}
function tokenizeContent(effects, ok3) {
  let previous3;
  return chunkStart;
  function chunkStart(code22) {
    effects.enter("content");
    previous3 = effects.enter("chunkContent", {
      contentType: "content"
    });
    return chunkInside(code22);
  }
  function chunkInside(code22) {
    if (code22 === null) {
      return contentEnd(code22);
    }
    if (markdownLineEnding(code22)) {
      return effects.check(continuationConstruct, contentContinue, contentEnd)(code22);
    }
    effects.consume(code22);
    return chunkInside;
  }
  function contentEnd(code22) {
    effects.exit("chunkContent");
    effects.exit("content");
    return ok3(code22);
  }
  function contentContinue(code22) {
    effects.consume(code22);
    effects.exit("chunkContent");
    previous3.next = effects.enter("chunkContent", {
      contentType: "content",
      previous: previous3
    });
    previous3 = previous3.next;
    return chunkInside;
  }
}
function tokenizeContinuation(effects, ok3, nok) {
  const self = this;
  return startLookahead;
  function startLookahead(code22) {
    effects.exit("chunkContent");
    effects.enter("lineEnding");
    effects.consume(code22);
    effects.exit("lineEnding");
    return factorySpace(effects, prefixed, "linePrefix");
  }
  function prefixed(code22) {
    if (code22 === null || markdownLineEnding(code22)) {
      return nok(code22);
    }
    const tail = self.events[self.events.length - 1];
    if (!self.parser.constructs.disable.null.includes("codeIndented") && tail && tail[1].type === "linePrefix" && tail[2].sliceSerialize(tail[1], true).length >= 4) {
      return ok3(code22);
    }
    return effects.interrupt(self.parser.constructs.flow, nok, ok3)(code22);
  }
}
function factoryDestination(effects, ok3, nok, type, literalType, literalMarkerType, rawType, stringType, max) {
  const limit = max || Number.POSITIVE_INFINITY;
  let balance = 0;
  return start;
  function start(code22) {
    if (code22 === 60) {
      effects.enter(type);
      effects.enter(literalType);
      effects.enter(literalMarkerType);
      effects.consume(code22);
      effects.exit(literalMarkerType);
      return enclosedBefore;
    }
    if (code22 === null || code22 === 32 || code22 === 41 || asciiControl(code22)) {
      return nok(code22);
    }
    effects.enter(type);
    effects.enter(rawType);
    effects.enter(stringType);
    effects.enter("chunkString", {
      contentType: "string"
    });
    return raw(code22);
  }
  function enclosedBefore(code22) {
    if (code22 === 62) {
      effects.enter(literalMarkerType);
      effects.consume(code22);
      effects.exit(literalMarkerType);
      effects.exit(literalType);
      effects.exit(type);
      return ok3;
    }
    effects.enter(stringType);
    effects.enter("chunkString", {
      contentType: "string"
    });
    return enclosed(code22);
  }
  function enclosed(code22) {
    if (code22 === 62) {
      effects.exit("chunkString");
      effects.exit(stringType);
      return enclosedBefore(code22);
    }
    if (code22 === null || code22 === 60 || markdownLineEnding(code22)) {
      return nok(code22);
    }
    effects.consume(code22);
    return code22 === 92 ? enclosedEscape : enclosed;
  }
  function enclosedEscape(code22) {
    if (code22 === 60 || code22 === 62 || code22 === 92) {
      effects.consume(code22);
      return enclosed;
    }
    return enclosed(code22);
  }
  function raw(code22) {
    if (!balance && (code22 === null || code22 === 41 || markdownLineEndingOrSpace(code22))) {
      effects.exit("chunkString");
      effects.exit(stringType);
      effects.exit(rawType);
      effects.exit(type);
      return ok3(code22);
    }
    if (balance < limit && code22 === 40) {
      effects.consume(code22);
      balance++;
      return raw;
    }
    if (code22 === 41) {
      effects.consume(code22);
      balance--;
      return raw;
    }
    if (code22 === null || code22 === 32 || code22 === 40 || asciiControl(code22)) {
      return nok(code22);
    }
    effects.consume(code22);
    return code22 === 92 ? rawEscape : raw;
  }
  function rawEscape(code22) {
    if (code22 === 40 || code22 === 41 || code22 === 92) {
      effects.consume(code22);
      return raw;
    }
    return raw(code22);
  }
}
function factoryLabel(effects, ok3, nok, type, markerType, stringType) {
  const self = this;
  let size = 0;
  let seen;
  return start;
  function start(code22) {
    effects.enter(type);
    effects.enter(markerType);
    effects.consume(code22);
    effects.exit(markerType);
    effects.enter(stringType);
    return atBreak;
  }
  function atBreak(code22) {
    if (size > 999 || code22 === null || code22 === 91 || code22 === 93 && !seen || // To do: remove in the future once we’ve switched from
    // `micromark-extension-footnote` to `micromark-extension-gfm-footnote`,
    // which doesn’t need this.
    // Hidden footnotes hook.
    /* c8 ignore next 3 */
    code22 === 94 && !size && "_hiddenFootnoteSupport" in self.parser.constructs) {
      return nok(code22);
    }
    if (code22 === 93) {
      effects.exit(stringType);
      effects.enter(markerType);
      effects.consume(code22);
      effects.exit(markerType);
      effects.exit(type);
      return ok3;
    }
    if (markdownLineEnding(code22)) {
      effects.enter("lineEnding");
      effects.consume(code22);
      effects.exit("lineEnding");
      return atBreak;
    }
    effects.enter("chunkString", {
      contentType: "string"
    });
    return labelInside(code22);
  }
  function labelInside(code22) {
    if (code22 === null || code22 === 91 || code22 === 93 || markdownLineEnding(code22) || size++ > 999) {
      effects.exit("chunkString");
      return atBreak(code22);
    }
    effects.consume(code22);
    if (!seen) seen = !markdownSpace(code22);
    return code22 === 92 ? labelEscape : labelInside;
  }
  function labelEscape(code22) {
    if (code22 === 91 || code22 === 92 || code22 === 93) {
      effects.consume(code22);
      size++;
      return labelInside;
    }
    return labelInside(code22);
  }
}
function factoryTitle(effects, ok3, nok, type, markerType, stringType) {
  let marker;
  return start;
  function start(code22) {
    if (code22 === 34 || code22 === 39 || code22 === 40) {
      effects.enter(type);
      effects.enter(markerType);
      effects.consume(code22);
      effects.exit(markerType);
      marker = code22 === 40 ? 41 : code22;
      return begin;
    }
    return nok(code22);
  }
  function begin(code22) {
    if (code22 === marker) {
      effects.enter(markerType);
      effects.consume(code22);
      effects.exit(markerType);
      effects.exit(type);
      return ok3;
    }
    effects.enter(stringType);
    return atBreak(code22);
  }
  function atBreak(code22) {
    if (code22 === marker) {
      effects.exit(stringType);
      return begin(marker);
    }
    if (code22 === null) {
      return nok(code22);
    }
    if (markdownLineEnding(code22)) {
      effects.enter("lineEnding");
      effects.consume(code22);
      effects.exit("lineEnding");
      return factorySpace(effects, atBreak, "linePrefix");
    }
    effects.enter("chunkString", {
      contentType: "string"
    });
    return inside(code22);
  }
  function inside(code22) {
    if (code22 === marker || code22 === null || markdownLineEnding(code22)) {
      effects.exit("chunkString");
      return atBreak(code22);
    }
    effects.consume(code22);
    return code22 === 92 ? escape : inside;
  }
  function escape(code22) {
    if (code22 === marker || code22 === 92) {
      effects.consume(code22);
      return inside;
    }
    return inside(code22);
  }
}
function factoryWhitespace(effects, ok3) {
  let seen;
  return start;
  function start(code22) {
    if (markdownLineEnding(code22)) {
      effects.enter("lineEnding");
      effects.consume(code22);
      effects.exit("lineEnding");
      seen = true;
      return start;
    }
    if (markdownSpace(code22)) {
      return factorySpace(effects, start, seen ? "linePrefix" : "lineSuffix")(code22);
    }
    return ok3(code22);
  }
}
var definition = {
  name: "definition",
  tokenize: tokenizeDefinition
};
var titleBefore = {
  partial: true,
  tokenize: tokenizeTitleBefore
};
function tokenizeDefinition(effects, ok3, nok) {
  const self = this;
  let identifier;
  return start;
  function start(code22) {
    effects.enter("definition");
    return before(code22);
  }
  function before(code22) {
    return factoryLabel.call(
      self,
      effects,
      labelAfter,
      // Note: we don’t need to reset the way `markdown-rs` does.
      nok,
      "definitionLabel",
      "definitionLabelMarker",
      "definitionLabelString"
    )(code22);
  }
  function labelAfter(code22) {
    identifier = normalizeIdentifier(self.sliceSerialize(self.events[self.events.length - 1][1]).slice(1, -1));
    if (code22 === 58) {
      effects.enter("definitionMarker");
      effects.consume(code22);
      effects.exit("definitionMarker");
      return markerAfter;
    }
    return nok(code22);
  }
  function markerAfter(code22) {
    return markdownLineEndingOrSpace(code22) ? factoryWhitespace(effects, destinationBefore)(code22) : destinationBefore(code22);
  }
  function destinationBefore(code22) {
    return factoryDestination(
      effects,
      destinationAfter,
      // Note: we don’t need to reset the way `markdown-rs` does.
      nok,
      "definitionDestination",
      "definitionDestinationLiteral",
      "definitionDestinationLiteralMarker",
      "definitionDestinationRaw",
      "definitionDestinationString"
    )(code22);
  }
  function destinationAfter(code22) {
    return effects.attempt(titleBefore, after, after)(code22);
  }
  function after(code22) {
    return markdownSpace(code22) ? factorySpace(effects, afterWhitespace, "whitespace")(code22) : afterWhitespace(code22);
  }
  function afterWhitespace(code22) {
    if (code22 === null || markdownLineEnding(code22)) {
      effects.exit("definition");
      self.parser.defined.push(identifier);
      return ok3(code22);
    }
    return nok(code22);
  }
}
function tokenizeTitleBefore(effects, ok3, nok) {
  return titleBefore2;
  function titleBefore2(code22) {
    return markdownLineEndingOrSpace(code22) ? factoryWhitespace(effects, beforeMarker)(code22) : nok(code22);
  }
  function beforeMarker(code22) {
    return factoryTitle(effects, titleAfter, nok, "definitionTitle", "definitionTitleMarker", "definitionTitleString")(code22);
  }
  function titleAfter(code22) {
    return markdownSpace(code22) ? factorySpace(effects, titleAfterOptionalWhitespace, "whitespace")(code22) : titleAfterOptionalWhitespace(code22);
  }
  function titleAfterOptionalWhitespace(code22) {
    return code22 === null || markdownLineEnding(code22) ? ok3(code22) : nok(code22);
  }
}
var hardBreakEscape = {
  name: "hardBreakEscape",
  tokenize: tokenizeHardBreakEscape
};
function tokenizeHardBreakEscape(effects, ok3, nok) {
  return start;
  function start(code22) {
    effects.enter("hardBreakEscape");
    effects.consume(code22);
    return after;
  }
  function after(code22) {
    if (markdownLineEnding(code22)) {
      effects.exit("hardBreakEscape");
      return ok3(code22);
    }
    return nok(code22);
  }
}
var headingAtx = {
  name: "headingAtx",
  resolve: resolveHeadingAtx,
  tokenize: tokenizeHeadingAtx
};
function resolveHeadingAtx(events, context) {
  let contentEnd = events.length - 2;
  let contentStart = 3;
  if (events[contentStart][1].type === "whitespace") {
    contentStart += 2;
  }
  if (contentEnd - 2 > contentStart && events[contentEnd][1].type === "whitespace") {
    contentEnd -= 2;
  }
  if (events[contentEnd][1].type === "atxHeadingSequence" && (contentStart === contentEnd - 1 || contentEnd - 4 > contentStart && events[contentEnd - 2][1].type === "whitespace")) {
    contentEnd -= contentStart + 1 === contentEnd ? 2 : 4;
  }
  if (contentEnd > contentStart) {
    const content3 = {
      type: "atxHeadingText",
      start: events[contentStart][1].start,
      end: events[contentEnd][1].end
    };
    const text42 = {
      type: "chunkText",
      start: events[contentStart][1].start,
      end: events[contentEnd][1].end,
      contentType: "text"
    };
    splice(events, contentStart, contentEnd - contentStart + 1, [["enter", content3, context], ["enter", text42, context], ["exit", text42, context], ["exit", content3, context]]);
  }
  return events;
}
function tokenizeHeadingAtx(effects, ok3, nok) {
  let size = 0;
  return start;
  function start(code22) {
    effects.enter("atxHeading");
    return before(code22);
  }
  function before(code22) {
    effects.enter("atxHeadingSequence");
    return sequenceOpen(code22);
  }
  function sequenceOpen(code22) {
    if (code22 === 35 && size++ < 6) {
      effects.consume(code22);
      return sequenceOpen;
    }
    if (code22 === null || markdownLineEndingOrSpace(code22)) {
      effects.exit("atxHeadingSequence");
      return atBreak(code22);
    }
    return nok(code22);
  }
  function atBreak(code22) {
    if (code22 === 35) {
      effects.enter("atxHeadingSequence");
      return sequenceFurther(code22);
    }
    if (code22 === null || markdownLineEnding(code22)) {
      effects.exit("atxHeading");
      return ok3(code22);
    }
    if (markdownSpace(code22)) {
      return factorySpace(effects, atBreak, "whitespace")(code22);
    }
    effects.enter("atxHeadingText");
    return data(code22);
  }
  function sequenceFurther(code22) {
    if (code22 === 35) {
      effects.consume(code22);
      return sequenceFurther;
    }
    effects.exit("atxHeadingSequence");
    return atBreak(code22);
  }
  function data(code22) {
    if (code22 === null || code22 === 35 || markdownLineEndingOrSpace(code22)) {
      effects.exit("atxHeadingText");
      return atBreak(code22);
    }
    effects.consume(code22);
    return data;
  }
}
var htmlBlockNames = [
  "address",
  "article",
  "aside",
  "base",
  "basefont",
  "blockquote",
  "body",
  "caption",
  "center",
  "col",
  "colgroup",
  "dd",
  "details",
  "dialog",
  "dir",
  "div",
  "dl",
  "dt",
  "fieldset",
  "figcaption",
  "figure",
  "footer",
  "form",
  "frame",
  "frameset",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "head",
  "header",
  "hr",
  "html",
  "iframe",
  "legend",
  "li",
  "link",
  "main",
  "menu",
  "menuitem",
  "nav",
  "noframes",
  "ol",
  "optgroup",
  "option",
  "p",
  "param",
  "search",
  "section",
  "summary",
  "table",
  "tbody",
  "td",
  "tfoot",
  "th",
  "thead",
  "title",
  "tr",
  "track",
  "ul"
];
var htmlRawNames = ["pre", "script", "style", "textarea"];
var htmlFlow = {
  concrete: true,
  name: "htmlFlow",
  resolveTo: resolveToHtmlFlow,
  tokenize: tokenizeHtmlFlow
};
var blankLineBefore = {
  partial: true,
  tokenize: tokenizeBlankLineBefore
};
function resolveToHtmlFlow(events) {
  let index2 = events.length;
  while (index2--) {
    if (events[index2][0] === "enter" && events[index2][1].type === "htmlFlow") {
      break;
    }
  }
  if (index2 > 1 && events[index2 - 2][1].type === "linePrefix") {
    events[index2][1].start = events[index2 - 2][1].start;
    events[index2 + 1][1].start = events[index2 - 2][1].start;
    events.splice(index2 - 2, 2);
  }
  return events;
}
function tokenizeHtmlFlow(effects, ok3, nok) {
  const self = this;
  let marker;
  let closingTag;
  let buffer;
  let index2;
  let markerB;
  return start;
  function start(code22) {
    return before(code22);
  }
  function before(code22) {
    effects.enter("htmlFlow");
    effects.enter("htmlFlowData");
    effects.consume(code22);
    return open2;
  }
  function open2(code22) {
    if (code22 === 33) {
      effects.consume(code22);
      return declarationOpen;
    }
    if (code22 === 47) {
      effects.consume(code22);
      closingTag = true;
      return tagCloseStart;
    }
    if (code22 === 63) {
      effects.consume(code22);
      marker = 3;
      return self.interrupt ? ok3 : continuationDeclarationInside;
    }
    if (asciiAlpha(code22)) {
      effects.consume(code22);
      buffer = String.fromCharCode(code22);
      return tagName;
    }
    return nok(code22);
  }
  function declarationOpen(code22) {
    if (code22 === 45) {
      effects.consume(code22);
      marker = 2;
      return commentOpenInside;
    }
    if (code22 === 91) {
      effects.consume(code22);
      marker = 5;
      index2 = 0;
      return cdataOpenInside;
    }
    if (asciiAlpha(code22)) {
      effects.consume(code22);
      marker = 4;
      return self.interrupt ? ok3 : continuationDeclarationInside;
    }
    return nok(code22);
  }
  function commentOpenInside(code22) {
    if (code22 === 45) {
      effects.consume(code22);
      return self.interrupt ? ok3 : continuationDeclarationInside;
    }
    return nok(code22);
  }
  function cdataOpenInside(code22) {
    const value = "CDATA[";
    if (code22 === value.charCodeAt(index2++)) {
      effects.consume(code22);
      if (index2 === value.length) {
        return self.interrupt ? ok3 : continuation;
      }
      return cdataOpenInside;
    }
    return nok(code22);
  }
  function tagCloseStart(code22) {
    if (asciiAlpha(code22)) {
      effects.consume(code22);
      buffer = String.fromCharCode(code22);
      return tagName;
    }
    return nok(code22);
  }
  function tagName(code22) {
    if (code22 === null || code22 === 47 || code22 === 62 || markdownLineEndingOrSpace(code22)) {
      const slash = code22 === 47;
      const name = buffer.toLowerCase();
      if (!slash && !closingTag && htmlRawNames.includes(name)) {
        marker = 1;
        return self.interrupt ? ok3(code22) : continuation(code22);
      }
      if (htmlBlockNames.includes(buffer.toLowerCase())) {
        marker = 6;
        if (slash) {
          effects.consume(code22);
          return basicSelfClosing;
        }
        return self.interrupt ? ok3(code22) : continuation(code22);
      }
      marker = 7;
      return self.interrupt && !self.parser.lazy[self.now().line] ? nok(code22) : closingTag ? completeClosingTagAfter(code22) : completeAttributeNameBefore(code22);
    }
    if (code22 === 45 || asciiAlphanumeric(code22)) {
      effects.consume(code22);
      buffer += String.fromCharCode(code22);
      return tagName;
    }
    return nok(code22);
  }
  function basicSelfClosing(code22) {
    if (code22 === 62) {
      effects.consume(code22);
      return self.interrupt ? ok3 : continuation;
    }
    return nok(code22);
  }
  function completeClosingTagAfter(code22) {
    if (markdownSpace(code22)) {
      effects.consume(code22);
      return completeClosingTagAfter;
    }
    return completeEnd(code22);
  }
  function completeAttributeNameBefore(code22) {
    if (code22 === 47) {
      effects.consume(code22);
      return completeEnd;
    }
    if (code22 === 58 || code22 === 95 || asciiAlpha(code22)) {
      effects.consume(code22);
      return completeAttributeName;
    }
    if (markdownSpace(code22)) {
      effects.consume(code22);
      return completeAttributeNameBefore;
    }
    return completeEnd(code22);
  }
  function completeAttributeName(code22) {
    if (code22 === 45 || code22 === 46 || code22 === 58 || code22 === 95 || asciiAlphanumeric(code22)) {
      effects.consume(code22);
      return completeAttributeName;
    }
    return completeAttributeNameAfter(code22);
  }
  function completeAttributeNameAfter(code22) {
    if (code22 === 61) {
      effects.consume(code22);
      return completeAttributeValueBefore;
    }
    if (markdownSpace(code22)) {
      effects.consume(code22);
      return completeAttributeNameAfter;
    }
    return completeAttributeNameBefore(code22);
  }
  function completeAttributeValueBefore(code22) {
    if (code22 === null || code22 === 60 || code22 === 61 || code22 === 62 || code22 === 96) {
      return nok(code22);
    }
    if (code22 === 34 || code22 === 39) {
      effects.consume(code22);
      markerB = code22;
      return completeAttributeValueQuoted;
    }
    if (markdownSpace(code22)) {
      effects.consume(code22);
      return completeAttributeValueBefore;
    }
    return completeAttributeValueUnquoted(code22);
  }
  function completeAttributeValueQuoted(code22) {
    if (code22 === markerB) {
      effects.consume(code22);
      markerB = null;
      return completeAttributeValueQuotedAfter;
    }
    if (code22 === null || markdownLineEnding(code22)) {
      return nok(code22);
    }
    effects.consume(code22);
    return completeAttributeValueQuoted;
  }
  function completeAttributeValueUnquoted(code22) {
    if (code22 === null || code22 === 34 || code22 === 39 || code22 === 47 || code22 === 60 || code22 === 61 || code22 === 62 || code22 === 96 || markdownLineEndingOrSpace(code22)) {
      return completeAttributeNameAfter(code22);
    }
    effects.consume(code22);
    return completeAttributeValueUnquoted;
  }
  function completeAttributeValueQuotedAfter(code22) {
    if (code22 === 47 || code22 === 62 || markdownSpace(code22)) {
      return completeAttributeNameBefore(code22);
    }
    return nok(code22);
  }
  function completeEnd(code22) {
    if (code22 === 62) {
      effects.consume(code22);
      return completeAfter;
    }
    return nok(code22);
  }
  function completeAfter(code22) {
    if (code22 === null || markdownLineEnding(code22)) {
      return continuation(code22);
    }
    if (markdownSpace(code22)) {
      effects.consume(code22);
      return completeAfter;
    }
    return nok(code22);
  }
  function continuation(code22) {
    if (code22 === 45 && marker === 2) {
      effects.consume(code22);
      return continuationCommentInside;
    }
    if (code22 === 60 && marker === 1) {
      effects.consume(code22);
      return continuationRawTagOpen;
    }
    if (code22 === 62 && marker === 4) {
      effects.consume(code22);
      return continuationClose;
    }
    if (code22 === 63 && marker === 3) {
      effects.consume(code22);
      return continuationDeclarationInside;
    }
    if (code22 === 93 && marker === 5) {
      effects.consume(code22);
      return continuationCdataInside;
    }
    if (markdownLineEnding(code22) && (marker === 6 || marker === 7)) {
      effects.exit("htmlFlowData");
      return effects.check(blankLineBefore, continuationAfter, continuationStart)(code22);
    }
    if (code22 === null || markdownLineEnding(code22)) {
      effects.exit("htmlFlowData");
      return continuationStart(code22);
    }
    effects.consume(code22);
    return continuation;
  }
  function continuationStart(code22) {
    return effects.check(nonLazyContinuation, continuationStartNonLazy, continuationAfter)(code22);
  }
  function continuationStartNonLazy(code22) {
    effects.enter("lineEnding");
    effects.consume(code22);
    effects.exit("lineEnding");
    return continuationBefore;
  }
  function continuationBefore(code22) {
    if (code22 === null || markdownLineEnding(code22)) {
      return continuationStart(code22);
    }
    effects.enter("htmlFlowData");
    return continuation(code22);
  }
  function continuationCommentInside(code22) {
    if (code22 === 45) {
      effects.consume(code22);
      return continuationDeclarationInside;
    }
    return continuation(code22);
  }
  function continuationRawTagOpen(code22) {
    if (code22 === 47) {
      effects.consume(code22);
      buffer = "";
      return continuationRawEndTag;
    }
    return continuation(code22);
  }
  function continuationRawEndTag(code22) {
    if (code22 === 62) {
      const name = buffer.toLowerCase();
      if (htmlRawNames.includes(name)) {
        effects.consume(code22);
        return continuationClose;
      }
      return continuation(code22);
    }
    if (asciiAlpha(code22) && buffer.length < 8) {
      effects.consume(code22);
      buffer += String.fromCharCode(code22);
      return continuationRawEndTag;
    }
    return continuation(code22);
  }
  function continuationCdataInside(code22) {
    if (code22 === 93) {
      effects.consume(code22);
      return continuationDeclarationInside;
    }
    return continuation(code22);
  }
  function continuationDeclarationInside(code22) {
    if (code22 === 62) {
      effects.consume(code22);
      return continuationClose;
    }
    if (code22 === 45 && marker === 2) {
      effects.consume(code22);
      return continuationDeclarationInside;
    }
    return continuation(code22);
  }
  function continuationClose(code22) {
    if (code22 === null || markdownLineEnding(code22)) {
      effects.exit("htmlFlowData");
      return continuationAfter(code22);
    }
    effects.consume(code22);
    return continuationClose;
  }
  function continuationAfter(code22) {
    effects.exit("htmlFlow");
    return ok3(code22);
  }
}
function tokenizeBlankLineBefore(effects, ok3, nok) {
  return start;
  function start(code22) {
    effects.enter("lineEnding");
    effects.consume(code22);
    effects.exit("lineEnding");
    return effects.attempt(blankLine, ok3, nok);
  }
}
var htmlText = {
  name: "htmlText",
  tokenize: tokenizeHtmlText
};
function tokenizeHtmlText(effects, ok3, nok) {
  const self = this;
  let marker;
  let index2;
  let returnState;
  return start;
  function start(code22) {
    effects.enter("htmlText");
    effects.enter("htmlTextData");
    effects.consume(code22);
    return open2;
  }
  function open2(code22) {
    if (code22 === 33) {
      effects.consume(code22);
      return declarationOpen;
    }
    if (code22 === 47) {
      effects.consume(code22);
      return tagCloseStart;
    }
    if (code22 === 63) {
      effects.consume(code22);
      return instruction;
    }
    if (asciiAlpha(code22)) {
      effects.consume(code22);
      return tagOpen;
    }
    return nok(code22);
  }
  function declarationOpen(code22) {
    if (code22 === 45) {
      effects.consume(code22);
      return commentOpenInside;
    }
    if (code22 === 91) {
      effects.consume(code22);
      index2 = 0;
      return cdataOpenInside;
    }
    if (asciiAlpha(code22)) {
      effects.consume(code22);
      return declaration;
    }
    return nok(code22);
  }
  function commentOpenInside(code22) {
    if (code22 === 45) {
      effects.consume(code22);
      return commentEnd;
    }
    return nok(code22);
  }
  function comment2(code22) {
    if (code22 === null) {
      return nok(code22);
    }
    if (code22 === 45) {
      effects.consume(code22);
      return commentClose;
    }
    if (markdownLineEnding(code22)) {
      returnState = comment2;
      return lineEndingBefore(code22);
    }
    effects.consume(code22);
    return comment2;
  }
  function commentClose(code22) {
    if (code22 === 45) {
      effects.consume(code22);
      return commentEnd;
    }
    return comment2(code22);
  }
  function commentEnd(code22) {
    return code22 === 62 ? end(code22) : code22 === 45 ? commentClose(code22) : comment2(code22);
  }
  function cdataOpenInside(code22) {
    const value = "CDATA[";
    if (code22 === value.charCodeAt(index2++)) {
      effects.consume(code22);
      return index2 === value.length ? cdata : cdataOpenInside;
    }
    return nok(code22);
  }
  function cdata(code22) {
    if (code22 === null) {
      return nok(code22);
    }
    if (code22 === 93) {
      effects.consume(code22);
      return cdataClose;
    }
    if (markdownLineEnding(code22)) {
      returnState = cdata;
      return lineEndingBefore(code22);
    }
    effects.consume(code22);
    return cdata;
  }
  function cdataClose(code22) {
    if (code22 === 93) {
      effects.consume(code22);
      return cdataEnd;
    }
    return cdata(code22);
  }
  function cdataEnd(code22) {
    if (code22 === 62) {
      return end(code22);
    }
    if (code22 === 93) {
      effects.consume(code22);
      return cdataEnd;
    }
    return cdata(code22);
  }
  function declaration(code22) {
    if (code22 === null || code22 === 62) {
      return end(code22);
    }
    if (markdownLineEnding(code22)) {
      returnState = declaration;
      return lineEndingBefore(code22);
    }
    effects.consume(code22);
    return declaration;
  }
  function instruction(code22) {
    if (code22 === null) {
      return nok(code22);
    }
    if (code22 === 63) {
      effects.consume(code22);
      return instructionClose;
    }
    if (markdownLineEnding(code22)) {
      returnState = instruction;
      return lineEndingBefore(code22);
    }
    effects.consume(code22);
    return instruction;
  }
  function instructionClose(code22) {
    return code22 === 62 ? end(code22) : instruction(code22);
  }
  function tagCloseStart(code22) {
    if (asciiAlpha(code22)) {
      effects.consume(code22);
      return tagClose;
    }
    return nok(code22);
  }
  function tagClose(code22) {
    if (code22 === 45 || asciiAlphanumeric(code22)) {
      effects.consume(code22);
      return tagClose;
    }
    return tagCloseBetween(code22);
  }
  function tagCloseBetween(code22) {
    if (markdownLineEnding(code22)) {
      returnState = tagCloseBetween;
      return lineEndingBefore(code22);
    }
    if (markdownSpace(code22)) {
      effects.consume(code22);
      return tagCloseBetween;
    }
    return end(code22);
  }
  function tagOpen(code22) {
    if (code22 === 45 || asciiAlphanumeric(code22)) {
      effects.consume(code22);
      return tagOpen;
    }
    if (code22 === 47 || code22 === 62 || markdownLineEndingOrSpace(code22)) {
      return tagOpenBetween(code22);
    }
    return nok(code22);
  }
  function tagOpenBetween(code22) {
    if (code22 === 47) {
      effects.consume(code22);
      return end;
    }
    if (code22 === 58 || code22 === 95 || asciiAlpha(code22)) {
      effects.consume(code22);
      return tagOpenAttributeName;
    }
    if (markdownLineEnding(code22)) {
      returnState = tagOpenBetween;
      return lineEndingBefore(code22);
    }
    if (markdownSpace(code22)) {
      effects.consume(code22);
      return tagOpenBetween;
    }
    return end(code22);
  }
  function tagOpenAttributeName(code22) {
    if (code22 === 45 || code22 === 46 || code22 === 58 || code22 === 95 || asciiAlphanumeric(code22)) {
      effects.consume(code22);
      return tagOpenAttributeName;
    }
    return tagOpenAttributeNameAfter(code22);
  }
  function tagOpenAttributeNameAfter(code22) {
    if (code22 === 61) {
      effects.consume(code22);
      return tagOpenAttributeValueBefore;
    }
    if (markdownLineEnding(code22)) {
      returnState = tagOpenAttributeNameAfter;
      return lineEndingBefore(code22);
    }
    if (markdownSpace(code22)) {
      effects.consume(code22);
      return tagOpenAttributeNameAfter;
    }
    return tagOpenBetween(code22);
  }
  function tagOpenAttributeValueBefore(code22) {
    if (code22 === null || code22 === 60 || code22 === 61 || code22 === 62 || code22 === 96) {
      return nok(code22);
    }
    if (code22 === 34 || code22 === 39) {
      effects.consume(code22);
      marker = code22;
      return tagOpenAttributeValueQuoted;
    }
    if (markdownLineEnding(code22)) {
      returnState = tagOpenAttributeValueBefore;
      return lineEndingBefore(code22);
    }
    if (markdownSpace(code22)) {
      effects.consume(code22);
      return tagOpenAttributeValueBefore;
    }
    effects.consume(code22);
    return tagOpenAttributeValueUnquoted;
  }
  function tagOpenAttributeValueQuoted(code22) {
    if (code22 === marker) {
      effects.consume(code22);
      marker = void 0;
      return tagOpenAttributeValueQuotedAfter;
    }
    if (code22 === null) {
      return nok(code22);
    }
    if (markdownLineEnding(code22)) {
      returnState = tagOpenAttributeValueQuoted;
      return lineEndingBefore(code22);
    }
    effects.consume(code22);
    return tagOpenAttributeValueQuoted;
  }
  function tagOpenAttributeValueUnquoted(code22) {
    if (code22 === null || code22 === 34 || code22 === 39 || code22 === 60 || code22 === 61 || code22 === 96) {
      return nok(code22);
    }
    if (code22 === 47 || code22 === 62 || markdownLineEndingOrSpace(code22)) {
      return tagOpenBetween(code22);
    }
    effects.consume(code22);
    return tagOpenAttributeValueUnquoted;
  }
  function tagOpenAttributeValueQuotedAfter(code22) {
    if (code22 === 47 || code22 === 62 || markdownLineEndingOrSpace(code22)) {
      return tagOpenBetween(code22);
    }
    return nok(code22);
  }
  function end(code22) {
    if (code22 === 62) {
      effects.consume(code22);
      effects.exit("htmlTextData");
      effects.exit("htmlText");
      return ok3;
    }
    return nok(code22);
  }
  function lineEndingBefore(code22) {
    effects.exit("htmlTextData");
    effects.enter("lineEnding");
    effects.consume(code22);
    effects.exit("lineEnding");
    return lineEndingAfter;
  }
  function lineEndingAfter(code22) {
    return markdownSpace(code22) ? factorySpace(effects, lineEndingAfterPrefix, "linePrefix", self.parser.constructs.disable.null.includes("codeIndented") ? void 0 : 4)(code22) : lineEndingAfterPrefix(code22);
  }
  function lineEndingAfterPrefix(code22) {
    effects.enter("htmlTextData");
    return returnState(code22);
  }
}
var labelEnd = {
  name: "labelEnd",
  resolveAll: resolveAllLabelEnd,
  resolveTo: resolveToLabelEnd,
  tokenize: tokenizeLabelEnd
};
var resourceConstruct = {
  tokenize: tokenizeResource
};
var referenceFullConstruct = {
  tokenize: tokenizeReferenceFull
};
var referenceCollapsedConstruct = {
  tokenize: tokenizeReferenceCollapsed
};
function resolveAllLabelEnd(events) {
  let index2 = -1;
  const newEvents = [];
  while (++index2 < events.length) {
    const token2 = events[index2][1];
    newEvents.push(events[index2]);
    if (token2.type === "labelImage" || token2.type === "labelLink" || token2.type === "labelEnd") {
      const offset = token2.type === "labelImage" ? 4 : 2;
      token2.type = "data";
      index2 += offset;
    }
  }
  if (events.length !== newEvents.length) {
    splice(events, 0, events.length, newEvents);
  }
  return events;
}
function resolveToLabelEnd(events, context) {
  let index2 = events.length;
  let offset = 0;
  let open2;
  let close;
  let media;
  while (index2--) {
    const token2 = events[index2][1];
    if (open2) {
      if (token2.type === "link" || token2.type === "labelLink" && token2._inactive) {
        break;
      }
      if (events[index2][0] === "enter" && token2.type === "labelLink") {
        token2._inactive = true;
      }
    } else if (close) {
      if (events[index2][0] === "enter" && (token2.type === "labelImage" || token2.type === "labelLink") && !token2._balanced) {
        open2 = index2;
        if (token2.type !== "labelLink") {
          offset = 2;
          break;
        }
      }
    } else if (token2.type === "labelEnd") {
      close = index2;
    }
  }
  const group = {
    type: events[open2][1].type === "labelLink" ? "link" : "image",
    start: {
      ...events[open2][1].start
    },
    end: {
      ...events[events.length - 1][1].end
    }
  };
  const label = {
    type: "label",
    start: {
      ...events[open2][1].start
    },
    end: {
      ...events[close][1].end
    }
  };
  const text42 = {
    type: "labelText",
    start: {
      ...events[open2 + offset + 2][1].end
    },
    end: {
      ...events[close - 2][1].start
    }
  };
  media = [["enter", group, context], ["enter", label, context]];
  media = push(media, events.slice(open2 + 1, open2 + offset + 3));
  media = push(media, [["enter", text42, context]]);
  media = push(media, resolveAll(context.parser.constructs.insideSpan.null, events.slice(open2 + offset + 4, close - 3), context));
  media = push(media, [["exit", text42, context], events[close - 2], events[close - 1], ["exit", label, context]]);
  media = push(media, events.slice(close + 1));
  media = push(media, [["exit", group, context]]);
  splice(events, open2, events.length, media);
  return events;
}
function tokenizeLabelEnd(effects, ok3, nok) {
  const self = this;
  const labelStarts = self._labelStarts;
  let labelStart;
  let defined;
  if (labelStarts) {
    while (labelStarts.length > 0 && labelStarts[labelStarts.length - 1]._balanced) {
      labelStarts.pop();
    }
    labelStart = labelStarts[labelStarts.length - 1];
  }
  return start;
  function start(code22) {
    if (!labelStart) {
      return nok(code22);
    }
    if (labelStart._inactive) {
      return labelEndNok(code22);
    }
    defined = self.parser.defined.includes(normalizeIdentifier(self.sliceSerialize({
      start: labelStart.end,
      end: self.now()
    })));
    effects.enter("labelEnd");
    effects.enter("labelMarker");
    effects.consume(code22);
    effects.exit("labelMarker");
    effects.exit("labelEnd");
    return after;
  }
  function after(code22) {
    if (code22 === 40) {
      return effects.attempt(resourceConstruct, labelEndOk, defined ? labelEndOk : labelEndNok)(code22);
    }
    if (code22 === 91) {
      return effects.attempt(referenceFullConstruct, labelEndOk, defined ? referenceNotFull : labelEndNok)(code22);
    }
    return defined ? labelEndOk(code22) : labelEndNok(code22);
  }
  function referenceNotFull(code22) {
    return effects.attempt(referenceCollapsedConstruct, labelEndOk, labelEndNok)(code22);
  }
  function labelEndOk(code22) {
    labelStarts.pop();
    return ok3(code22);
  }
  function labelEndNok(code22) {
    labelStart._balanced = true;
    return nok(code22);
  }
}
function tokenizeResource(effects, ok3, nok) {
  return resourceStart;
  function resourceStart(code22) {
    effects.enter("resource");
    effects.enter("resourceMarker");
    effects.consume(code22);
    effects.exit("resourceMarker");
    return resourceBefore;
  }
  function resourceBefore(code22) {
    return markdownLineEndingOrSpace(code22) ? factoryWhitespace(effects, resourceOpen)(code22) : resourceOpen(code22);
  }
  function resourceOpen(code22) {
    if (code22 === 41) {
      return resourceEnd(code22);
    }
    return factoryDestination(effects, resourceDestinationAfter, resourceDestinationMissing, "resourceDestination", "resourceDestinationLiteral", "resourceDestinationLiteralMarker", "resourceDestinationRaw", "resourceDestinationString", 32)(code22);
  }
  function resourceDestinationAfter(code22) {
    return markdownLineEndingOrSpace(code22) ? factoryWhitespace(effects, resourceBetween)(code22) : resourceEnd(code22);
  }
  function resourceDestinationMissing(code22) {
    return nok(code22);
  }
  function resourceBetween(code22) {
    if (code22 === 34 || code22 === 39 || code22 === 40) {
      return factoryTitle(effects, resourceTitleAfter, nok, "resourceTitle", "resourceTitleMarker", "resourceTitleString")(code22);
    }
    return resourceEnd(code22);
  }
  function resourceTitleAfter(code22) {
    return markdownLineEndingOrSpace(code22) ? factoryWhitespace(effects, resourceEnd)(code22) : resourceEnd(code22);
  }
  function resourceEnd(code22) {
    if (code22 === 41) {
      effects.enter("resourceMarker");
      effects.consume(code22);
      effects.exit("resourceMarker");
      effects.exit("resource");
      return ok3;
    }
    return nok(code22);
  }
}
function tokenizeReferenceFull(effects, ok3, nok) {
  const self = this;
  return referenceFull;
  function referenceFull(code22) {
    return factoryLabel.call(self, effects, referenceFullAfter, referenceFullMissing, "reference", "referenceMarker", "referenceString")(code22);
  }
  function referenceFullAfter(code22) {
    return self.parser.defined.includes(normalizeIdentifier(self.sliceSerialize(self.events[self.events.length - 1][1]).slice(1, -1))) ? ok3(code22) : nok(code22);
  }
  function referenceFullMissing(code22) {
    return nok(code22);
  }
}
function tokenizeReferenceCollapsed(effects, ok3, nok) {
  return referenceCollapsedStart;
  function referenceCollapsedStart(code22) {
    effects.enter("reference");
    effects.enter("referenceMarker");
    effects.consume(code22);
    effects.exit("referenceMarker");
    return referenceCollapsedOpen;
  }
  function referenceCollapsedOpen(code22) {
    if (code22 === 93) {
      effects.enter("referenceMarker");
      effects.consume(code22);
      effects.exit("referenceMarker");
      effects.exit("reference");
      return ok3;
    }
    return nok(code22);
  }
}
var labelStartImage = {
  name: "labelStartImage",
  resolveAll: labelEnd.resolveAll,
  tokenize: tokenizeLabelStartImage
};
function tokenizeLabelStartImage(effects, ok3, nok) {
  const self = this;
  let labelImage;
  return start;
  function start(code22) {
    effects.enter("labelImage");
    effects.enter("labelImageMarker");
    effects.consume(code22);
    effects.exit("labelImageMarker");
    return open2;
  }
  function open2(code22) {
    if (code22 === 91) {
      effects.enter("labelMarker");
      effects.consume(code22);
      effects.exit("labelMarker");
      labelImage = effects.exit("labelImage");
      return after;
    }
    return nok(code22);
  }
  function after(code22) {
    if (code22 === 94 && "_hiddenFootnoteSupport" in self.parser.constructs) {
      return nok(code22);
    }
    self._labelStarts = self._labelStarts || [];
    self._labelStarts.push(labelImage);
    return ok3(code22);
  }
}
var labelStartLink = {
  name: "labelStartLink",
  resolveAll: labelEnd.resolveAll,
  tokenize: tokenizeLabelStartLink
};
function tokenizeLabelStartLink(effects, ok3, nok) {
  const self = this;
  let labelLink;
  return start;
  function start(code22) {
    effects.enter("labelLink");
    effects.enter("labelMarker");
    effects.consume(code22);
    effects.exit("labelMarker");
    labelLink = effects.exit("labelLink");
    return after;
  }
  function after(code22) {
    if (code22 === 94 && "_hiddenFootnoteSupport" in self.parser.constructs) {
      return nok(code22);
    }
    self._labelStarts = self._labelStarts || [];
    self._labelStarts.push(labelLink);
    return ok3(code22);
  }
}
var lineEnding = {
  name: "lineEnding",
  tokenize: tokenizeLineEnding
};
function tokenizeLineEnding(effects, ok3) {
  return start;
  function start(code22) {
    effects.enter("lineEnding");
    effects.consume(code22);
    effects.exit("lineEnding");
    return factorySpace(effects, ok3, "linePrefix");
  }
}
var thematicBreak = {
  name: "thematicBreak",
  tokenize: tokenizeThematicBreak
};
function tokenizeThematicBreak(effects, ok3, nok) {
  let size = 0;
  let marker;
  return start;
  function start(code22) {
    effects.enter("thematicBreak");
    return before(code22);
  }
  function before(code22) {
    marker = code22;
    return atBreak(code22);
  }
  function atBreak(code22) {
    if (code22 === marker) {
      effects.enter("thematicBreakSequence");
      return sequence(code22);
    }
    if (size >= 3 && (code22 === null || markdownLineEnding(code22))) {
      effects.exit("thematicBreak");
      return ok3(code22);
    }
    return nok(code22);
  }
  function sequence(code22) {
    if (code22 === marker) {
      effects.consume(code22);
      size++;
      return sequence;
    }
    effects.exit("thematicBreakSequence");
    return markdownSpace(code22) ? factorySpace(effects, atBreak, "whitespace")(code22) : atBreak(code22);
  }
}
var list = {
  continuation: {
    tokenize: tokenizeListContinuation
  },
  exit: tokenizeListEnd,
  name: "list",
  tokenize: tokenizeListStart
};
var listItemPrefixWhitespaceConstruct = {
  partial: true,
  tokenize: tokenizeListItemPrefixWhitespace
};
var indentConstruct = {
  partial: true,
  tokenize: tokenizeIndent
};
function tokenizeListStart(effects, ok3, nok) {
  const self = this;
  const tail = self.events[self.events.length - 1];
  let initialSize = tail && tail[1].type === "linePrefix" ? tail[2].sliceSerialize(tail[1], true).length : 0;
  let size = 0;
  return start;
  function start(code22) {
    const kind = self.containerState.type || (code22 === 42 || code22 === 43 || code22 === 45 ? "listUnordered" : "listOrdered");
    if (kind === "listUnordered" ? !self.containerState.marker || code22 === self.containerState.marker : asciiDigit(code22)) {
      if (!self.containerState.type) {
        self.containerState.type = kind;
        effects.enter(kind, {
          _container: true
        });
      }
      if (kind === "listUnordered") {
        effects.enter("listItemPrefix");
        return code22 === 42 || code22 === 45 ? effects.check(thematicBreak, nok, atMarker)(code22) : atMarker(code22);
      }
      if (!self.interrupt || code22 === 49) {
        effects.enter("listItemPrefix");
        effects.enter("listItemValue");
        return inside(code22);
      }
    }
    return nok(code22);
  }
  function inside(code22) {
    if (asciiDigit(code22) && ++size < 10) {
      effects.consume(code22);
      return inside;
    }
    if ((!self.interrupt || size < 2) && (self.containerState.marker ? code22 === self.containerState.marker : code22 === 41 || code22 === 46)) {
      effects.exit("listItemValue");
      return atMarker(code22);
    }
    return nok(code22);
  }
  function atMarker(code22) {
    effects.enter("listItemMarker");
    effects.consume(code22);
    effects.exit("listItemMarker");
    self.containerState.marker = self.containerState.marker || code22;
    return effects.check(
      blankLine,
      // Can’t be empty when interrupting.
      self.interrupt ? nok : onBlank,
      effects.attempt(listItemPrefixWhitespaceConstruct, endOfPrefix, otherPrefix)
    );
  }
  function onBlank(code22) {
    self.containerState.initialBlankLine = true;
    initialSize++;
    return endOfPrefix(code22);
  }
  function otherPrefix(code22) {
    if (markdownSpace(code22)) {
      effects.enter("listItemPrefixWhitespace");
      effects.consume(code22);
      effects.exit("listItemPrefixWhitespace");
      return endOfPrefix;
    }
    return nok(code22);
  }
  function endOfPrefix(code22) {
    self.containerState.size = initialSize + self.sliceSerialize(effects.exit("listItemPrefix"), true).length;
    return ok3(code22);
  }
}
function tokenizeListContinuation(effects, ok3, nok) {
  const self = this;
  self.containerState._closeFlow = void 0;
  return effects.check(blankLine, onBlank, notBlank);
  function onBlank(code22) {
    self.containerState.furtherBlankLines = self.containerState.furtherBlankLines || self.containerState.initialBlankLine;
    return factorySpace(effects, ok3, "listItemIndent", self.containerState.size + 1)(code22);
  }
  function notBlank(code22) {
    if (self.containerState.furtherBlankLines || !markdownSpace(code22)) {
      self.containerState.furtherBlankLines = void 0;
      self.containerState.initialBlankLine = void 0;
      return notInCurrentItem(code22);
    }
    self.containerState.furtherBlankLines = void 0;
    self.containerState.initialBlankLine = void 0;
    return effects.attempt(indentConstruct, ok3, notInCurrentItem)(code22);
  }
  function notInCurrentItem(code22) {
    self.containerState._closeFlow = true;
    self.interrupt = void 0;
    return factorySpace(effects, effects.attempt(list, ok3, nok), "linePrefix", self.parser.constructs.disable.null.includes("codeIndented") ? void 0 : 4)(code22);
  }
}
function tokenizeIndent(effects, ok3, nok) {
  const self = this;
  return factorySpace(effects, afterPrefix, "listItemIndent", self.containerState.size + 1);
  function afterPrefix(code22) {
    const tail = self.events[self.events.length - 1];
    return tail && tail[1].type === "listItemIndent" && tail[2].sliceSerialize(tail[1], true).length === self.containerState.size ? ok3(code22) : nok(code22);
  }
}
function tokenizeListEnd(effects) {
  effects.exit(this.containerState.type);
}
function tokenizeListItemPrefixWhitespace(effects, ok3, nok) {
  const self = this;
  return factorySpace(effects, afterPrefix, "listItemPrefixWhitespace", self.parser.constructs.disable.null.includes("codeIndented") ? void 0 : 4 + 1);
  function afterPrefix(code22) {
    const tail = self.events[self.events.length - 1];
    return !markdownSpace(code22) && tail && tail[1].type === "listItemPrefixWhitespace" ? ok3(code22) : nok(code22);
  }
}
var setextUnderline = {
  name: "setextUnderline",
  resolveTo: resolveToSetextUnderline,
  tokenize: tokenizeSetextUnderline
};
function resolveToSetextUnderline(events, context) {
  const editMap = new EditMap();
  let index2 = events.length;
  let content3;
  let text42;
  let definition2;
  while (index2--) {
    if (events[index2][0] === "enter") {
      if (events[index2][1].type === "content") {
        content3 = index2;
        break;
      }
      if (events[index2][1].type === "paragraph") {
        text42 = index2;
      }
    } else {
      if (events[index2][1].type === "content") {
        editMap.add(index2, 1, []);
      }
      if (!definition2 && events[index2][1].type === "definition") {
        definition2 = index2;
      }
    }
  }
  const heading2 = {
    type: "setextHeading",
    start: {
      ...events[content3][1].start
    },
    end: {
      ...events[events.length - 1][1].end
    }
  };
  events[text42][1].type = "setextHeadingText";
  if (definition2) {
    editMap.add(text42, 0, [["enter", heading2, context]]);
    editMap.add(definition2 + 1, 0, [["exit", events[content3][1], context]]);
    events[content3][1].end = {
      ...events[definition2][1].end
    };
  } else {
    events[content3][1] = heading2;
  }
  editMap.add(events.length, 0, [["exit", heading2, context]]);
  editMap.consume(events);
  return events;
}
function tokenizeSetextUnderline(effects, ok3, nok) {
  const self = this;
  let marker;
  return start;
  function start(code22) {
    let index2 = self.events.length;
    let paragraph;
    while (index2--) {
      if (self.events[index2][1].type !== "lineEnding" && self.events[index2][1].type !== "linePrefix" && self.events[index2][1].type !== "content") {
        paragraph = self.events[index2][1].type === "paragraph";
        break;
      }
    }
    if (!self.parser.lazy[self.now().line] && (self.interrupt || paragraph)) {
      effects.enter("setextHeadingLine");
      marker = code22;
      return before(code22);
    }
    return nok(code22);
  }
  function before(code22) {
    effects.enter("setextHeadingLineSequence");
    return inside(code22);
  }
  function inside(code22) {
    if (code22 === marker) {
      effects.consume(code22);
      return inside;
    }
    effects.exit("setextHeadingLineSequence");
    return markdownSpace(code22) ? factorySpace(effects, after, "lineSuffix")(code22) : after(code22);
  }
  function after(code22) {
    if (code22 === null || markdownLineEnding(code22)) {
      effects.exit("setextHeadingLine");
      return ok3(code22);
    }
    return nok(code22);
  }
}
var flow = {
  tokenize: initializeFlow
};
function initializeFlow(effects) {
  const self = this;
  const initial = effects.attempt(
    // Try to parse a blank line.
    blankLine,
    atBlankEnding,
    // Try to parse initial flow (essentially, only code).
    effects.attempt(this.parser.constructs.flowInitial, afterConstruct, factorySpace(effects, effects.attempt(this.parser.constructs.flow, afterConstruct, effects.attempt(content2, afterConstruct)), "linePrefix"))
  );
  return initial;
  function atBlankEnding(code22) {
    if (code22 === null) {
      effects.consume(code22);
      return;
    }
    effects.enter("lineEndingBlank");
    effects.consume(code22);
    effects.exit("lineEndingBlank");
    self.currentConstruct = void 0;
    return initial;
  }
  function afterConstruct(code22) {
    if (code22 === null) {
      effects.consume(code22);
      return;
    }
    effects.enter("lineEnding");
    effects.consume(code22);
    effects.exit("lineEnding");
    self.currentConstruct = void 0;
    return initial;
  }
}
var resolver = {
  resolveAll: createResolver()
};
var string = initializeFactory("string");
var text = initializeFactory("text");
function initializeFactory(field) {
  return {
    resolveAll: createResolver(field === "text" ? resolveAllLineSuffixes : void 0),
    tokenize: initializeText
  };
  function initializeText(effects) {
    const self = this;
    const constructs2 = this.parser.constructs[field];
    const text42 = effects.attempt(constructs2, start, notText);
    return start;
    function start(code22) {
      return atBreak(code22) ? text42(code22) : notText(code22);
    }
    function notText(code22) {
      if (code22 === null) {
        effects.consume(code22);
        return;
      }
      effects.enter("data");
      effects.consume(code22);
      return data;
    }
    function data(code22) {
      if (atBreak(code22)) {
        effects.exit("data");
        return text42(code22);
      }
      effects.consume(code22);
      return data;
    }
    function atBreak(code22) {
      if (code22 === null) {
        return true;
      }
      const list22 = constructs2[code22];
      let index2 = -1;
      if (list22) {
        while (++index2 < list22.length) {
          const item2 = list22[index2];
          if (!item2.previous || item2.previous.call(self, self.previous)) {
            return true;
          }
        }
      }
      return false;
    }
  }
}
function createResolver(extraResolver) {
  return resolveAllText;
  function resolveAllText(events, context) {
    let index2 = -1;
    let enter;
    while (++index2 <= events.length) {
      if (enter === void 0) {
        if (events[index2] && events[index2][1].type === "data") {
          enter = index2;
          index2++;
        }
      } else if (!events[index2] || events[index2][1].type !== "data") {
        if (index2 !== enter + 2) {
          events[enter][1].end = events[index2 - 1][1].end;
          events.splice(enter + 2, index2 - enter - 2);
          index2 = enter + 2;
        }
        enter = void 0;
      }
    }
    return extraResolver ? extraResolver(events, context) : events;
  }
}
function resolveAllLineSuffixes(events, context) {
  const editMap = new EditMap();
  let eventIndex = 0;
  while (++eventIndex <= events.length) {
    if ((eventIndex === events.length || events[eventIndex][1].type === "lineEnding") && events[eventIndex - 1][1].type === "data") {
      const data = events[eventIndex - 1][1];
      const chunks = context.sliceStream(data);
      let index2 = chunks.length;
      let bufferIndex = -1;
      let size = 0;
      let tabs;
      while (index2--) {
        const chunk = chunks[index2];
        if (typeof chunk === "string") {
          bufferIndex = chunk.length;
          while (chunk.charCodeAt(bufferIndex - 1) === 32) {
            size++;
            bufferIndex--;
          }
          if (bufferIndex) {
            break;
          }
          bufferIndex = -1;
        } else if (chunk === -2) {
          tabs = true;
          size++;
        } else if (chunk === -1) {
        } else {
          index2++;
          break;
        }
      }
      if (context._contentTypeTextTrailing && eventIndex === events.length) {
        size = 0;
      }
      if (size) {
        const token2 = {
          type: eventIndex === events.length || tabs || size < 2 ? "lineSuffix" : "hardBreakTrailing",
          start: {
            _bufferIndex: index2 ? bufferIndex : data.start._bufferIndex + bufferIndex,
            _index: data.start._index + index2,
            line: data.end.line,
            column: data.end.column - size,
            offset: data.end.offset - size
          },
          end: {
            ...data.end
          }
        };
        data.end = {
          ...token2.start
        };
        if (data.start.offset === data.end.offset) {
          Object.assign(data, token2);
        } else {
          editMap.add(eventIndex, 0, [["enter", token2, context], ["exit", token2, context]]);
        }
      }
      eventIndex++;
    }
  }
  editMap.consume(events);
  return events;
}
var constructs_exports = {};
__export2(constructs_exports, {
  attentionMarkers: () => attentionMarkers,
  contentInitial: () => contentInitial,
  disable: () => disable,
  document: () => document2,
  flow: () => flow2,
  flowInitial: () => flowInitial,
  insideSpan: () => insideSpan,
  string: () => string2,
  text: () => text2
});
var document2 = {
  [42]: list,
  [43]: list,
  [45]: list,
  [48]: list,
  [49]: list,
  [50]: list,
  [51]: list,
  [52]: list,
  [53]: list,
  [54]: list,
  [55]: list,
  [56]: list,
  [57]: list,
  [62]: blockQuote
};
var contentInitial = {
  [91]: definition
};
var flowInitial = {
  [-2]: codeIndented,
  [-1]: codeIndented,
  [32]: codeIndented
};
var flow2 = {
  [35]: headingAtx,
  [42]: thematicBreak,
  [45]: [setextUnderline, thematicBreak],
  [60]: htmlFlow,
  [61]: setextUnderline,
  [95]: thematicBreak,
  [96]: codeFenced,
  [126]: codeFenced
};
var string2 = {
  [38]: characterReference,
  [92]: characterEscape
};
var text2 = {
  [-5]: lineEnding,
  [-4]: lineEnding,
  [-3]: lineEnding,
  [33]: labelStartImage,
  [38]: characterReference,
  [42]: attention,
  [60]: [autolink, htmlText],
  [91]: labelStartLink,
  [92]: [hardBreakEscape, characterEscape],
  [93]: labelEnd,
  [95]: attention,
  [96]: codeText
};
var insideSpan = {
  null: [attention, resolver]
};
var attentionMarkers = {
  null: [42, 95]
};
var disable = {
  null: []
};
function createTokenizer(parser, initialize, from) {
  let point3 = {
    _bufferIndex: -1,
    _index: 0,
    line: from && from.line || 1,
    column: from && from.column || 1,
    offset: from && from.offset || 0
  };
  const columnStart = {};
  const resolveAllConstructs = [];
  let chunks = [];
  let stack = [];
  let consumed = true;
  const effects = {
    attempt: constructFactory(onsuccessfulconstruct),
    check: constructFactory(onsuccessfulcheck),
    consume,
    enter,
    exit: exit3,
    interrupt: constructFactory(onsuccessfulcheck, {
      interrupt: true
    })
  };
  const context = {
    code: null,
    containerState: {},
    defineSkip,
    events: [],
    now,
    parser,
    previous: null,
    sliceSerialize,
    sliceStream,
    write
  };
  let state = initialize.tokenize.call(context, effects);
  let expectedCode;
  if (initialize.resolveAll) {
    resolveAllConstructs.push(initialize);
  }
  return context;
  function write(slice) {
    chunks = push(chunks, slice);
    main();
    if (chunks[chunks.length - 1] !== null) {
      return [];
    }
    addResult(initialize, 0);
    context.events = resolveAll(resolveAllConstructs, context.events, context);
    return context.events;
  }
  function sliceSerialize(token2, expandTabs) {
    return serializeChunks(sliceStream(token2), expandTabs);
  }
  function sliceStream(token2) {
    return sliceChunks(chunks, token2);
  }
  function now() {
    const {
      _bufferIndex,
      _index,
      line,
      column,
      offset
    } = point3;
    return {
      _bufferIndex,
      _index,
      line,
      column,
      offset
    };
  }
  function defineSkip(value) {
    columnStart[value.line] = value.column;
    accountForPotentialSkip();
  }
  function main() {
    while (point3._index < chunks.length) {
      const chunk = chunks[point3._index];
      if (typeof chunk === "string") {
        const chunkIndex = point3._index;
        if (point3._bufferIndex < 0) {
          point3._bufferIndex = 0;
        }
        while (point3._index === chunkIndex && point3._bufferIndex < chunk.length) {
          go(chunk.charCodeAt(point3._bufferIndex));
        }
      } else {
        go(chunk);
      }
    }
  }
  function go(code22) {
    consumed = void 0;
    expectedCode = code22;
    state = state(code22);
  }
  function consume(code22) {
    if (markdownLineEnding(code22)) {
      point3.line++;
      point3.column = 1;
      point3.offset += code22 === -3 ? 2 : 1;
      accountForPotentialSkip();
    } else if (code22 !== -1) {
      point3.column++;
      point3.offset++;
    }
    if (point3._bufferIndex < 0) {
      point3._index++;
    } else {
      point3._bufferIndex++;
      if (point3._bufferIndex === // Points w/ non-negative `_bufferIndex` reference
      // strings.
      /** @type {string} */
      chunks[point3._index].length) {
        point3._bufferIndex = -1;
        point3._index++;
      }
    }
    context.previous = code22;
    consumed = true;
  }
  function enter(type, fields2) {
    const token2 = fields2 || {};
    token2.type = type;
    token2.start = now();
    context.events.push(["enter", token2, context]);
    stack.push(token2);
    return token2;
  }
  function exit3(type) {
    const token2 = stack.pop();
    token2.end = now();
    context.events.push(["exit", token2, context]);
    return token2;
  }
  function onsuccessfulconstruct(construct, info) {
    addResult(construct, info.from);
  }
  function onsuccessfulcheck(_, info) {
    info.restore();
  }
  function constructFactory(onreturn, fields2) {
    return hook;
    function hook(constructs2, returnState, bogusState) {
      let listOfConstructs;
      let constructIndex;
      let currentConstruct;
      let info;
      return Array.isArray(constructs2) ? (
        /* c8 ignore next 1 */
        handleListOfConstructs(constructs2)
      ) : "tokenize" in constructs2 ? (
        // Looks like a construct.
        handleListOfConstructs([
          /** @type {Construct} */
          constructs2
        ])
      ) : handleMapOfConstructs(constructs2);
      function handleMapOfConstructs(map) {
        return start;
        function start(code22) {
          const left = code22 !== null && map[code22];
          const all2 = code22 !== null && map.null;
          const list22 = [
            // To do: add more extension tests.
            /* c8 ignore next 2 */
            ...Array.isArray(left) ? left : left ? [left] : [],
            ...Array.isArray(all2) ? all2 : all2 ? [all2] : []
          ];
          return handleListOfConstructs(list22)(code22);
        }
      }
      function handleListOfConstructs(list22) {
        listOfConstructs = list22;
        constructIndex = 0;
        if (list22.length === 0) {
          return bogusState;
        }
        return handleConstruct(list22[constructIndex]);
      }
      function handleConstruct(construct) {
        return start;
        function start(code22) {
          info = store();
          currentConstruct = construct;
          if (!construct.partial) {
            context.currentConstruct = construct;
          }
          if (construct.name && context.parser.constructs.disable.null.includes(construct.name)) {
            return nok(code22);
          }
          return construct.tokenize.call(
            // If we do have fields, create an object w/ `context` as its
            // prototype.
            // This allows a “live binding”, which is needed for `interrupt`.
            fields2 ? Object.assign(Object.create(context), fields2) : context,
            effects,
            ok3,
            nok
          )(code22);
        }
      }
      function ok3(code22) {
        consumed = true;
        onreturn(currentConstruct, info);
        return returnState;
      }
      function nok(code22) {
        consumed = true;
        info.restore();
        if (++constructIndex < listOfConstructs.length) {
          return handleConstruct(listOfConstructs[constructIndex]);
        }
        return bogusState;
      }
    }
  }
  function addResult(construct, from2) {
    if (construct.resolveAll && !resolveAllConstructs.includes(construct)) {
      resolveAllConstructs.push(construct);
    }
    if (construct.resolve) {
      splice(context.events, from2, context.events.length - from2, construct.resolve(context.events.slice(from2), context));
    }
    if (construct.resolveTo) {
      context.events = construct.resolveTo(context.events, context);
    }
  }
  function store() {
    const startPoint = now();
    const startPrevious = context.previous;
    const startCurrentConstruct = context.currentConstruct;
    const startEventsIndex = context.events.length;
    const startStack = Array.from(stack);
    return {
      from: startEventsIndex,
      restore
    };
    function restore() {
      point3 = startPoint;
      context.previous = startPrevious;
      context.currentConstruct = startCurrentConstruct;
      context.events.length = startEventsIndex;
      stack = startStack;
      accountForPotentialSkip();
    }
  }
  function accountForPotentialSkip() {
    if (point3.line in columnStart && point3.column < 2) {
      point3.column = columnStart[point3.line];
      point3.offset += columnStart[point3.line] - 1;
    }
  }
}
function sliceChunks(chunks, token2) {
  const startIndex = token2.start._index;
  const startBufferIndex = token2.start._bufferIndex;
  const endIndex = token2.end._index;
  const endBufferIndex = token2.end._bufferIndex;
  let view;
  if (startIndex === endIndex) {
    view = [chunks[startIndex].slice(startBufferIndex, endBufferIndex)];
  } else {
    view = chunks.slice(startIndex, endIndex);
    if (startBufferIndex > -1) {
      const head = view[0];
      if (typeof head === "string") {
        view[0] = head.slice(startBufferIndex);
      } else {
        view.shift();
      }
    }
    if (endBufferIndex > 0) {
      view.push(chunks[endIndex].slice(0, endBufferIndex));
    }
  }
  return view;
}
function serializeChunks(chunks, expandTabs) {
  let index2 = -1;
  const result = [];
  let atTab;
  while (++index2 < chunks.length) {
    const chunk = chunks[index2];
    let value;
    if (typeof chunk === "string") {
      value = chunk;
    } else {
      switch (chunk) {
        case -5: {
          value = "\r";
          break;
        }
        case -4: {
          value = "\n";
          break;
        }
        case -3: {
          value = "\r\n";
          break;
        }
        case -2: {
          value = expandTabs ? " " : "	";
          break;
        }
        case -1: {
          if (!expandTabs && atTab) {
            continue;
          }
          value = " ";
          break;
        }
        default: {
          value = String.fromCharCode(chunk);
        }
      }
    }
    atTab = chunk === -2;
    result.push(value);
  }
  return result.join("");
}
function parse(options) {
  const settings = options || {};
  const constructs2 = (
    /** @type {FullNormalizedExtension} */
    combineExtensions([constructs_exports, ...settings.extensions || []])
  );
  const parser = {
    constructs: constructs2,
    content: create(content),
    defined: [],
    document: create(document),
    flow: create(flow),
    lazy: {},
    string: create(string),
    text: create(text)
  };
  return parser;
  function create(initial) {
    return creator;
    function creator(from) {
      return createTokenizer(parser, initial, from);
    }
  }
}
function postprocess(events) {
  while (!subtokenize(events)) {
  }
  return events;
}
var search = /[\0\t\n\r]/g;
function preprocess() {
  let column = 1;
  let buffer = "";
  let start = true;
  let atCarriageReturn;
  return preprocessor;
  function preprocessor(value, encoding, end) {
    value = buffer + (typeof value === "string" ? value.toString() : new TextDecoder(encoding || void 0).decode(value));
    const chunks = [];
    let startPosition = 0;
    buffer = "";
    if (start) {
      if (value.charCodeAt(0) === 65279) {
        startPosition++;
      }
      start = void 0;
    }
    while (startPosition < value.length) {
      search.lastIndex = startPosition;
      const match = search.exec(value);
      const endPosition = match && match.index !== void 0 ? match.index : value.length;
      const code22 = value.charCodeAt(endPosition);
      if (!match) {
        buffer = value.slice(startPosition);
        break;
      }
      if (code22 === 10 && startPosition === endPosition && atCarriageReturn) {
        chunks.push(-3);
        atCarriageReturn = void 0;
      } else {
        if (atCarriageReturn) {
          chunks.push(-5);
          atCarriageReturn = void 0;
        }
        if (startPosition < endPosition) {
          chunks.push(value.slice(startPosition, endPosition));
          column += endPosition - startPosition;
        }
        switch (code22) {
          case 0: {
            chunks.push(65533);
            column++;
            break;
          }
          case 9: {
            const next = Math.ceil(column / 4) * 4;
            chunks.push(-2);
            while (column++ < next) {
              chunks.push(-1);
            }
            break;
          }
          case 10: {
            chunks.push(-4);
            column = 1;
            break;
          }
          default: {
            atCarriageReturn = true;
            column = 1;
          }
        }
      }
      startPosition = endPosition + 1;
    }
    if (end) {
      if (atCarriageReturn) {
        chunks.push(-5);
      }
      if (buffer) {
        chunks.push(buffer);
      }
      chunks.push(null);
    }
    return chunks;
  }
}
var characterEscapeOrReference = /\\([!-/:-@[-`{-~])|&(#(?:\d{1,7}|x[\da-f]{1,6})|[\da-z]{1,31});/gi;
function decodeString(value) {
  return value.replace(characterEscapeOrReference, decode2);
}
function decode2($0, $1, $2) {
  if ($1) {
    return $1;
  }
  const head = $2.charCodeAt(0);
  if (head === 35) {
    const head2 = $2.charCodeAt(1);
    const hex = head2 === 120 || head2 === 88;
    return decodeNumericCharacterReference($2.slice(hex ? 2 : 1), hex ? 16 : 10);
  }
  return decodeNamedCharacterReference($2) || $0;
}
function stringifyPosition(value) {
  if (!value || typeof value !== "object") {
    return "";
  }
  if ("position" in value || "type" in value) {
    return position(value.position);
  }
  if ("start" in value || "end" in value) {
    return position(value);
  }
  if ("line" in value || "column" in value) {
    return point(value);
  }
  return "";
}
function point(point3) {
  return index(point3 && point3.line) + ":" + index(point3 && point3.column);
}
function position(pos) {
  return point(pos && pos.start) + "-" + point(pos && pos.end);
}
function index(value) {
  return value && typeof value === "number" ? value : 1;
}
var own2 = {}.hasOwnProperty;
function fromMarkdown(value, encoding, options) {
  if (encoding && typeof encoding === "object") {
    options = encoding;
    encoding = void 0;
  }
  return compiler(options)(postprocess(parse(options).document().write(preprocess()(value, encoding, true))));
}
function compiler(options) {
  const config = {
    afterExit: [],
    beforeEnter: [],
    transforms: [],
    canContainEols: ["emphasis", "fragment", "heading", "paragraph", "strong"],
    enter: {
      autolink: opener(link),
      autolinkProtocol: onenterdata,
      autolinkEmail: onenterdata,
      atxHeading: opener(heading2),
      blockQuote: opener(blockQuote2),
      characterEscape: onenterdata,
      characterReference: onenterdata,
      codeFenced: opener(codeFlow),
      codeFencedFenceInfo: buffer,
      codeFencedFenceMeta: buffer,
      codeIndented: opener(codeFlow, buffer),
      codeText: opener(codeText2, buffer),
      codeTextData: onenterdata,
      data: onenterdata,
      codeFlowValue: onenterdata,
      definition: opener(definition2),
      definitionDestinationString: buffer,
      definitionLabelString: buffer,
      definitionTitleString: buffer,
      emphasis: opener(emphasis),
      hardBreakEscape: opener(hardBreak),
      hardBreakTrailing: opener(hardBreak),
      htmlFlow: opener(html, buffer),
      htmlFlowData: onenterdata,
      htmlText: opener(html, buffer),
      htmlTextData: onenterdata,
      image: opener(image),
      label: buffer,
      link: opener(link),
      listItem: opener(listItem),
      listItemValue: onenterlistitemvalue,
      listOrdered: opener(list22, onenterlistordered),
      listUnordered: opener(list22),
      paragraph: opener(paragraph),
      reference: onenterreference,
      referenceString: buffer,
      resourceDestinationString: buffer,
      resourceTitleString: buffer,
      setextHeading: opener(heading2),
      strong: opener(strong),
      thematicBreak: opener(thematicBreak2)
    },
    exit: {
      atxHeading: closer(),
      atxHeadingSequence: onexitatxheadingsequence,
      autolink: closer(),
      autolinkEmail: onexitautolinkemail,
      autolinkProtocol: onexitautolinkprotocol,
      blockQuote: closer(),
      characterEscapeValue: onexitdata,
      characterReferenceMarkerHexadecimal: onexitcharacterreferencemarker,
      characterReferenceMarkerNumeric: onexitcharacterreferencemarker,
      characterReferenceValue: onexitcharacterreferencevalue,
      characterReference: onexitcharacterreference,
      codeFenced: closer(onexitcodefenced),
      codeFencedFence: onexitcodefencedfence,
      codeFencedFenceInfo: onexitcodefencedfenceinfo,
      codeFencedFenceMeta: onexitcodefencedfencemeta,
      codeFlowValue: onexitdata,
      codeIndented: closer(onexitcodeindented),
      codeText: closer(onexitcodetext),
      codeTextData: onexitdata,
      data: onexitdata,
      definition: closer(),
      definitionDestinationString: onexitdefinitiondestinationstring,
      definitionLabelString: onexitdefinitionlabelstring,
      definitionTitleString: onexitdefinitiontitlestring,
      emphasis: closer(),
      hardBreakEscape: closer(onexithardbreak),
      hardBreakTrailing: closer(onexithardbreak),
      htmlFlow: closer(onexithtmlflow),
      htmlFlowData: onexitdata,
      htmlText: closer(onexithtmltext),
      htmlTextData: onexitdata,
      image: closer(onexitimage),
      label: onexitlabel,
      labelText: onexitlabeltext,
      lineEnding: onexitlineending,
      link: closer(onexitlink),
      listItem: closer(),
      listOrdered: closer(),
      listUnordered: closer(),
      paragraph: closer(),
      referenceString: onexitreferencestring,
      resourceDestinationString: onexitresourcedestinationstring,
      resourceTitleString: onexitresourcetitlestring,
      resource: onexitresource,
      setextHeading: closer(onexitsetextheading),
      setextHeadingLineSequence: onexitsetextheadinglinesequence,
      setextHeadingText: onexitsetextheadingtext,
      strong: closer(),
      thematicBreak: closer()
    }
  };
  configure(config, (options || {}).mdastExtensions || []);
  const data = {};
  return compile;
  function compile(events) {
    let tree = {
      type: "root",
      children: [],
      position: void 0
    };
    const context = {
      stack: [tree],
      tokenStack: [],
      config,
      enter,
      exit: exit3,
      buffer,
      resume,
      data
    };
    const listStack = [];
    const prepared = [];
    let index2 = -1;
    while (++index2 < events.length) {
      prepared.push(events[index2]);
      if (events[index2][1].type === "listOrdered" || events[index2][1].type === "listUnordered") {
        if (events[index2][0] === "enter") {
          listStack.push(prepared.length - 1);
        } else {
          const tail = listStack.pop();
          prepareList(prepared, tail);
        }
      }
    }
    events = prepared;
    index2 = -1;
    while (++index2 < events.length) {
      const handler = config[events[index2][0]];
      if (events[index2][0] === "enter" && config.beforeEnter.length > 0) {
        callListeners(config.beforeEnter, {
          ...context,
          sliceSerialize: events[index2][2].sliceSerialize
        }, events[index2][1]);
      }
      if (own2.call(handler, events[index2][1].type)) {
        handler[events[index2][1].type].call({
          ...context,
          sliceSerialize: events[index2][2].sliceSerialize
        }, events[index2][1]);
      }
      if (events[index2][0] === "exit" && config.afterExit.length > 0) {
        callListeners(config.afterExit, {
          ...context,
          sliceSerialize: events[index2][2].sliceSerialize
        }, events[index2][1]);
      }
    }
    if (context.tokenStack.length > 0) {
      const tail = context.tokenStack[context.tokenStack.length - 1];
      const handler = tail[1] || defaultOnError;
      handler.call(context, void 0, tail[0]);
    }
    tree.position = {
      start: point2(events.length > 0 ? events[0][1].start : {
        line: 1,
        column: 1,
        offset: 0
      }),
      end: point2(events.length > 0 ? events[events.length - 2][1].end : {
        line: 1,
        column: 1,
        offset: 0
      })
    };
    index2 = -1;
    while (++index2 < config.transforms.length) {
      tree = config.transforms[index2](tree) || tree;
    }
    return tree;
  }
  function callListeners(listeners, context, token2) {
    let index2 = -1;
    while (++index2 < listeners.length) {
      listeners[index2].call(context, token2);
    }
  }
  function prepareList(events, start) {
    const end = events.length - 1;
    let index2 = start - 1;
    let containerBalance = -1;
    let listSpread = false;
    let listItem2;
    let lineIndex;
    let firstBlankLineIndex;
    let atMarker;
    const insertions = [];
    while (++index2 <= end) {
      const event = events[index2];
      switch (event[1].type) {
        case "listUnordered":
        case "listOrdered":
        case "blockQuote": {
          if (event[0] === "enter") {
            containerBalance++;
          } else {
            containerBalance--;
          }
          atMarker = void 0;
          break;
        }
        case "lineEndingBlank": {
          if (event[0] === "enter") {
            if (listItem2 && !atMarker && !containerBalance && !firstBlankLineIndex) {
              firstBlankLineIndex = index2;
            }
            atMarker = void 0;
          }
          break;
        }
        case "linePrefix":
        case "listItemValue":
        case "listItemMarker":
        case "listItemPrefix":
        case "listItemPrefixWhitespace": {
          break;
        }
        default: {
          atMarker = void 0;
        }
      }
      if (!containerBalance && event[0] === "enter" && event[1].type === "listItemPrefix" || containerBalance === -1 && event[0] === "exit" && (event[1].type === "listUnordered" || event[1].type === "listOrdered")) {
        if (listItem2) {
          let tailIndex = index2;
          lineIndex = void 0;
          while (tailIndex--) {
            const tailEvent = events[tailIndex];
            if (tailEvent[1].type === "lineEnding" || tailEvent[1].type === "lineEndingBlank") {
              if (tailEvent[0] === "exit") continue;
              if (lineIndex) {
                events[lineIndex][1].type = "lineEndingBlank";
                listSpread = true;
              }
              tailEvent[1].type = "lineEnding";
              lineIndex = tailIndex;
            } else if (tailEvent[1].type === "linePrefix" || tailEvent[1].type === "blockQuotePrefix" || tailEvent[1].type === "blockQuotePrefixWhitespace" || tailEvent[1].type === "blockQuoteMarker" || tailEvent[1].type === "listItemIndent") {
            } else {
              break;
            }
          }
          if (firstBlankLineIndex && (!lineIndex || firstBlankLineIndex < lineIndex)) {
            listItem2._spread = true;
          }
          listItem2.end = Object.assign({}, lineIndex ? events[lineIndex][1].start : event[1].end);
          insertions.push({
            at: lineIndex || index2,
            event: ["exit", listItem2, event[2]]
          });
        }
        if (event[1].type === "listItemPrefix") {
          const item2 = {
            type: "listItem",
            _spread: false,
            start: Object.assign({}, event[1].start),
            // @ts-expect-error: we’ll add `end` in a second.
            end: void 0
          };
          listItem2 = item2;
          insertions.push({
            at: index2,
            event: ["enter", item2, event[2]]
          });
          firstBlankLineIndex = void 0;
          atMarker = true;
        }
      }
    }
    const listEvents = events.splice(start);
    let insertion = 0;
    index2 = -1;
    while (++index2 < listEvents.length) {
      while (insertion < insertions.length && insertions[insertion].at === start + index2) {
        events.push(insertions[insertion++].event);
      }
      events.push(listEvents[index2]);
    }
    events[start][1]._spread = listSpread;
  }
  function opener(create, and) {
    return open2;
    function open2(token2) {
      enter.call(this, create(token2), token2);
      if (and) and.call(this, token2);
    }
  }
  function buffer() {
    this.stack.push({
      type: "fragment",
      children: []
    });
  }
  function enter(node2, token2, errorHandler) {
    const parent = this.stack[this.stack.length - 1];
    const siblings = parent.children;
    siblings.push(node2);
    this.stack.push(node2);
    this.tokenStack.push([token2, errorHandler || void 0]);
    node2.position = {
      start: point2(token2.start),
      // @ts-expect-error: `end` will be patched later.
      end: void 0
    };
  }
  function closer(and) {
    return close;
    function close(token2) {
      if (and) and.call(this, token2);
      exit3.call(this, token2);
    }
  }
  function exit3(token2, onExitError) {
    const node2 = this.stack.pop();
    const open2 = this.tokenStack.pop();
    if (!open2) {
      throw new Error("Cannot close `" + token2.type + "` (" + stringifyPosition({
        start: token2.start,
        end: token2.end
      }) + "): it\u2019s not open");
    }
    if (open2[0].type !== token2.type) {
      if (onExitError) {
        onExitError.call(this, token2, open2[0]);
      } else {
        const handler = open2[1] || defaultOnError;
        handler.call(this, token2, open2[0]);
      }
    }
    node2.position.end = point2(token2.end);
  }
  function resume() {
    return toString(this.stack.pop());
  }
  function onenterlistordered() {
    this.data.expectingFirstListItemValue = true;
  }
  function onenterlistitemvalue(token2) {
    if (this.data.expectingFirstListItemValue) {
      const ancestor = this.stack[this.stack.length - 2];
      ancestor.start = Number.parseInt(this.sliceSerialize(token2), 10);
      this.data.expectingFirstListItemValue = void 0;
    }
  }
  function onexitcodefencedfenceinfo() {
    const data2 = this.resume();
    const node2 = this.stack[this.stack.length - 1];
    node2.lang = data2;
  }
  function onexitcodefencedfencemeta() {
    const data2 = this.resume();
    const node2 = this.stack[this.stack.length - 1];
    node2.meta = data2;
  }
  function onexitcodefencedfence() {
    if (this.data.flowCodeInside) return;
    this.buffer();
    this.data.flowCodeInside = true;
  }
  function onexitcodefenced() {
    const data2 = this.resume();
    const node2 = this.stack[this.stack.length - 1];
    node2.value = data2.replace(/^(\r?\n|\r)|(\r?\n|\r)$/g, "");
    this.data.flowCodeInside = void 0;
  }
  function onexitcodeindented() {
    const data2 = this.resume();
    const node2 = this.stack[this.stack.length - 1];
    node2.value = data2.replace(/(\r?\n|\r)$/g, "");
  }
  function onexitdefinitionlabelstring(token2) {
    const label = this.resume();
    const node2 = this.stack[this.stack.length - 1];
    node2.label = label;
    node2.identifier = normalizeIdentifier(this.sliceSerialize(token2)).toLowerCase();
  }
  function onexitdefinitiontitlestring() {
    const data2 = this.resume();
    const node2 = this.stack[this.stack.length - 1];
    node2.title = data2;
  }
  function onexitdefinitiondestinationstring() {
    const data2 = this.resume();
    const node2 = this.stack[this.stack.length - 1];
    node2.url = data2;
  }
  function onexitatxheadingsequence(token2) {
    const node2 = this.stack[this.stack.length - 1];
    if (!node2.depth) {
      const depth = this.sliceSerialize(token2).length;
      node2.depth = depth;
    }
  }
  function onexitsetextheadingtext() {
    this.data.setextHeadingSlurpLineEnding = true;
  }
  function onexitsetextheadinglinesequence(token2) {
    const node2 = this.stack[this.stack.length - 1];
    node2.depth = this.sliceSerialize(token2).codePointAt(0) === 61 ? 1 : 2;
  }
  function onexitsetextheading() {
    this.data.setextHeadingSlurpLineEnding = void 0;
  }
  function onenterdata(token2) {
    const node2 = this.stack[this.stack.length - 1];
    const siblings = node2.children;
    let tail = siblings[siblings.length - 1];
    if (!tail || tail.type !== "text") {
      tail = text42();
      tail.position = {
        start: point2(token2.start),
        // @ts-expect-error: we’ll add `end` later.
        end: void 0
      };
      siblings.push(tail);
    }
    this.stack.push(tail);
  }
  function onexitdata(token2) {
    const tail = this.stack.pop();
    tail.value += this.sliceSerialize(token2);
    tail.position.end = point2(token2.end);
  }
  function onexitlineending(token2) {
    const context = this.stack[this.stack.length - 1];
    if (this.data.atHardBreak) {
      const tail = context.children[context.children.length - 1];
      tail.position.end = point2(token2.end);
      this.data.atHardBreak = void 0;
      return;
    }
    if (!this.data.setextHeadingSlurpLineEnding && config.canContainEols.includes(context.type)) {
      onenterdata.call(this, token2);
      onexitdata.call(this, token2);
    }
  }
  function onexithardbreak() {
    this.data.atHardBreak = true;
  }
  function onexithtmlflow() {
    const data2 = this.resume();
    const node2 = this.stack[this.stack.length - 1];
    node2.value = data2;
  }
  function onexithtmltext() {
    const data2 = this.resume();
    const node2 = this.stack[this.stack.length - 1];
    node2.value = data2;
  }
  function onexitcodetext() {
    const data2 = this.resume();
    const node2 = this.stack[this.stack.length - 1];
    node2.value = data2;
  }
  function onexitlink() {
    const node2 = this.stack[this.stack.length - 1];
    if (this.data.inReference) {
      const referenceType = this.data.referenceType || "shortcut";
      node2.type += "Reference";
      node2.referenceType = referenceType;
      delete node2.url;
      delete node2.title;
    } else {
      delete node2.identifier;
      delete node2.label;
    }
    this.data.referenceType = void 0;
  }
  function onexitimage() {
    const node2 = this.stack[this.stack.length - 1];
    if (this.data.inReference) {
      const referenceType = this.data.referenceType || "shortcut";
      node2.type += "Reference";
      node2.referenceType = referenceType;
      delete node2.url;
      delete node2.title;
    } else {
      delete node2.identifier;
      delete node2.label;
    }
    this.data.referenceType = void 0;
  }
  function onexitlabeltext(token2) {
    const string3 = this.sliceSerialize(token2);
    const ancestor = this.stack[this.stack.length - 2];
    ancestor.label = decodeString(string3);
    ancestor.identifier = normalizeIdentifier(string3).toLowerCase();
  }
  function onexitlabel() {
    const fragment = this.stack[this.stack.length - 1];
    const value = this.resume();
    const node2 = this.stack[this.stack.length - 1];
    this.data.inReference = true;
    if (node2.type === "link") {
      const children = fragment.children;
      node2.children = children;
    } else {
      node2.alt = value;
    }
  }
  function onexitresourcedestinationstring() {
    const data2 = this.resume();
    const node2 = this.stack[this.stack.length - 1];
    node2.url = data2;
  }
  function onexitresourcetitlestring() {
    const data2 = this.resume();
    const node2 = this.stack[this.stack.length - 1];
    node2.title = data2;
  }
  function onexitresource() {
    this.data.inReference = void 0;
  }
  function onenterreference() {
    this.data.referenceType = "collapsed";
  }
  function onexitreferencestring(token2) {
    const label = this.resume();
    const node2 = this.stack[this.stack.length - 1];
    node2.label = label;
    node2.identifier = normalizeIdentifier(this.sliceSerialize(token2)).toLowerCase();
    this.data.referenceType = "full";
  }
  function onexitcharacterreferencemarker(token2) {
    this.data.characterReferenceType = token2.type;
  }
  function onexitcharacterreferencevalue(token2) {
    const data2 = this.sliceSerialize(token2);
    const type = this.data.characterReferenceType;
    let value;
    if (type) {
      value = decodeNumericCharacterReference(data2, type === "characterReferenceMarkerNumeric" ? 10 : 16);
      this.data.characterReferenceType = void 0;
    } else {
      const result = decodeNamedCharacterReference(data2);
      value = result;
    }
    const tail = this.stack[this.stack.length - 1];
    tail.value += value;
  }
  function onexitcharacterreference(token2) {
    const tail = this.stack.pop();
    tail.position.end = point2(token2.end);
  }
  function onexitautolinkprotocol(token2) {
    onexitdata.call(this, token2);
    const node2 = this.stack[this.stack.length - 1];
    node2.url = this.sliceSerialize(token2);
  }
  function onexitautolinkemail(token2) {
    onexitdata.call(this, token2);
    const node2 = this.stack[this.stack.length - 1];
    node2.url = "mailto:" + this.sliceSerialize(token2);
  }
  function blockQuote2() {
    return {
      type: "blockquote",
      children: [],
      position: void 0
    };
  }
  function codeFlow() {
    return {
      type: "code",
      lang: null,
      meta: null,
      value: "",
      position: void 0
    };
  }
  function codeText2() {
    return {
      type: "inlineCode",
      value: "",
      position: void 0
    };
  }
  function definition2() {
    return {
      type: "definition",
      identifier: "",
      label: null,
      title: null,
      url: "",
      position: void 0
    };
  }
  function emphasis() {
    return {
      type: "emphasis",
      children: [],
      position: void 0
    };
  }
  function heading2() {
    return {
      type: "heading",
      // @ts-expect-error `depth` will be set later.
      depth: 0,
      children: [],
      position: void 0
    };
  }
  function hardBreak() {
    return {
      type: "break",
      position: void 0
    };
  }
  function html() {
    return {
      type: "html",
      value: "",
      position: void 0
    };
  }
  function image() {
    return {
      type: "image",
      title: null,
      url: "",
      alt: null,
      position: void 0
    };
  }
  function link() {
    return {
      type: "link",
      title: null,
      url: "",
      children: [],
      position: void 0
    };
  }
  function list22(token2) {
    return {
      type: "list",
      ordered: token2.type === "listOrdered",
      start: null,
      spread: token2._spread,
      children: [],
      position: void 0
    };
  }
  function listItem(token2) {
    return {
      type: "listItem",
      spread: token2._spread,
      checked: null,
      children: [],
      position: void 0
    };
  }
  function paragraph() {
    return {
      type: "paragraph",
      children: [],
      position: void 0
    };
  }
  function strong() {
    return {
      type: "strong",
      children: [],
      position: void 0
    };
  }
  function text42() {
    return {
      type: "text",
      value: "",
      position: void 0
    };
  }
  function thematicBreak2() {
    return {
      type: "thematicBreak",
      position: void 0
    };
  }
}
function point2(d) {
  return {
    line: d.line,
    column: d.column,
    offset: d.offset
  };
}
function configure(combined, extensions) {
  let index2 = -1;
  while (++index2 < extensions.length) {
    const value = extensions[index2];
    if (Array.isArray(value)) {
      configure(combined, value);
    } else {
      extension(combined, value);
    }
  }
}
function extension(combined, extension2) {
  let key;
  for (key in extension2) {
    if (own2.call(extension2, key)) {
      switch (key) {
        case "canContainEols": {
          const right = extension2[key];
          if (right) {
            combined[key].push(...right);
          }
          break;
        }
        case "transforms": {
          const right = extension2[key];
          if (right) {
            combined[key].push(...right);
          }
          break;
        }
        case "afterExit":
        case "beforeEnter": {
          const right = extension2[key];
          if (right) {
            combined[key].push(right);
          }
          break;
        }
        case "enter":
        case "exit": {
          const right = extension2[key];
          if (right) {
            Object.assign(combined[key], right);
          }
          break;
        }
      }
    }
  }
}
function defaultOnError(left, right) {
  if (left) {
    throw new Error("Cannot close `" + left.type + "` (" + stringifyPosition({
      start: left.start,
      end: left.end
    }) + "): a different token (`" + right.type + "`, " + stringifyPosition({
      start: right.start,
      end: right.end
    }) + ") is open");
  }
  throw new Error("Cannot close document, a token (`" + right.type + "`, " + stringifyPosition({
    start: right.start,
    end: right.end
  }) + ") is still open");
}
var wwwPrefix = {
  tokenize: tokenizeWwwPrefix,
  partial: true
};
var domain = {
  tokenize: tokenizeDomain,
  partial: true
};
var path = {
  tokenize: tokenizePath,
  partial: true
};
var trail = {
  tokenize: tokenizeTrail,
  partial: true
};
var emailDomainDotTrail = {
  tokenize: tokenizeEmailDomainDotTrail,
  partial: true
};
var wwwAutolink = {
  name: "wwwAutolink",
  tokenize: tokenizeWwwAutolink,
  previous: previousWww
};
var protocolAutolink = {
  name: "protocolAutolink",
  tokenize: tokenizeProtocolAutolink,
  previous: previousProtocol
};
var emailAutolink = {
  name: "emailAutolink",
  tokenize: tokenizeEmailAutolink,
  previous: previousEmail
};
var text3 = {};
function gfmAutolinkLiteral() {
  return {
    text: text3
  };
}
var code = 48;
while (code < 123) {
  text3[code] = emailAutolink;
  code++;
  if (code === 58) code = 65;
  else if (code === 91) code = 97;
}
text3[43] = emailAutolink;
text3[45] = emailAutolink;
text3[46] = emailAutolink;
text3[95] = emailAutolink;
text3[72] = [emailAutolink, protocolAutolink];
text3[104] = [emailAutolink, protocolAutolink];
text3[87] = [emailAutolink, wwwAutolink];
text3[119] = [emailAutolink, wwwAutolink];
function tokenizeEmailAutolink(effects, ok3, nok) {
  const self = this;
  let dot;
  let data;
  return start;
  function start(code22) {
    if (!gfmAtext(code22) || !previousEmail.call(self, self.previous) || previousUnbalanced(self.events)) {
      return nok(code22);
    }
    effects.enter("literalAutolink");
    effects.enter("literalAutolinkEmail");
    return atext(code22);
  }
  function atext(code22) {
    if (gfmAtext(code22)) {
      effects.consume(code22);
      return atext;
    }
    if (code22 === 64) {
      effects.consume(code22);
      return emailDomain;
    }
    return nok(code22);
  }
  function emailDomain(code22) {
    if (code22 === 46) {
      return effects.check(emailDomainDotTrail, emailDomainAfter, emailDomainDot)(code22);
    }
    if (code22 === 45 || code22 === 95 || asciiAlphanumeric(code22)) {
      data = true;
      effects.consume(code22);
      return emailDomain;
    }
    return emailDomainAfter(code22);
  }
  function emailDomainDot(code22) {
    effects.consume(code22);
    dot = true;
    return emailDomain;
  }
  function emailDomainAfter(code22) {
    if (data && dot && asciiAlpha(self.previous)) {
      effects.exit("literalAutolinkEmail");
      effects.exit("literalAutolink");
      return ok3(code22);
    }
    return nok(code22);
  }
}
function tokenizeWwwAutolink(effects, ok3, nok) {
  const self = this;
  return wwwStart;
  function wwwStart(code22) {
    if (code22 !== 87 && code22 !== 119 || !previousWww.call(self, self.previous) || previousUnbalanced(self.events)) {
      return nok(code22);
    }
    effects.enter("literalAutolink");
    effects.enter("literalAutolinkWww");
    return effects.check(wwwPrefix, effects.attempt(domain, effects.attempt(path, wwwAfter), nok), nok)(code22);
  }
  function wwwAfter(code22) {
    effects.exit("literalAutolinkWww");
    effects.exit("literalAutolink");
    return ok3(code22);
  }
}
function tokenizeProtocolAutolink(effects, ok3, nok) {
  const self = this;
  let buffer = "";
  let seen = false;
  return protocolStart;
  function protocolStart(code22) {
    if ((code22 === 72 || code22 === 104) && previousProtocol.call(self, self.previous) && !previousUnbalanced(self.events)) {
      effects.enter("literalAutolink");
      effects.enter("literalAutolinkHttp");
      buffer += String.fromCodePoint(code22);
      effects.consume(code22);
      return protocolPrefixInside;
    }
    return nok(code22);
  }
  function protocolPrefixInside(code22) {
    if (asciiAlpha(code22) && buffer.length < 5) {
      buffer += String.fromCodePoint(code22);
      effects.consume(code22);
      return protocolPrefixInside;
    }
    if (code22 === 58) {
      const protocol = buffer.toLowerCase();
      if (protocol === "http" || protocol === "https") {
        effects.consume(code22);
        return protocolSlashesInside;
      }
    }
    return nok(code22);
  }
  function protocolSlashesInside(code22) {
    if (code22 === 47) {
      effects.consume(code22);
      if (seen) {
        return afterProtocol;
      }
      seen = true;
      return protocolSlashesInside;
    }
    return nok(code22);
  }
  function afterProtocol(code22) {
    return code22 === null || asciiControl(code22) || markdownLineEndingOrSpace(code22) || unicodeWhitespace(code22) || unicodePunctuation(code22) ? nok(code22) : effects.attempt(domain, effects.attempt(path, protocolAfter), nok)(code22);
  }
  function protocolAfter(code22) {
    effects.exit("literalAutolinkHttp");
    effects.exit("literalAutolink");
    return ok3(code22);
  }
}
function tokenizeWwwPrefix(effects, ok3, nok) {
  let size = 0;
  return wwwPrefixInside;
  function wwwPrefixInside(code22) {
    if ((code22 === 87 || code22 === 119) && size < 3) {
      size++;
      effects.consume(code22);
      return wwwPrefixInside;
    }
    if (code22 === 46 && size === 3) {
      effects.consume(code22);
      return wwwPrefixAfter;
    }
    return nok(code22);
  }
  function wwwPrefixAfter(code22) {
    return code22 === null ? nok(code22) : ok3(code22);
  }
}
function tokenizeDomain(effects, ok3, nok) {
  let underscoreInLastSegment;
  let underscoreInLastLastSegment;
  let seen;
  return domainInside;
  function domainInside(code22) {
    if (code22 === 46 || code22 === 95) {
      return effects.check(trail, domainAfter, domainAtPunctuation)(code22);
    }
    if (code22 === null || markdownLineEndingOrSpace(code22) || unicodeWhitespace(code22) || code22 !== 45 && unicodePunctuation(code22)) {
      return domainAfter(code22);
    }
    seen = true;
    effects.consume(code22);
    return domainInside;
  }
  function domainAtPunctuation(code22) {
    if (code22 === 95) {
      underscoreInLastSegment = true;
    } else {
      underscoreInLastLastSegment = underscoreInLastSegment;
      underscoreInLastSegment = void 0;
    }
    effects.consume(code22);
    return domainInside;
  }
  function domainAfter(code22) {
    if (underscoreInLastLastSegment || underscoreInLastSegment || !seen) {
      return nok(code22);
    }
    return ok3(code22);
  }
}
function tokenizePath(effects, ok3) {
  let sizeOpen = 0;
  let sizeClose = 0;
  return pathInside;
  function pathInside(code22) {
    if (code22 === 40) {
      sizeOpen++;
      effects.consume(code22);
      return pathInside;
    }
    if (code22 === 41 && sizeClose < sizeOpen) {
      return pathAtPunctuation(code22);
    }
    if (code22 === 33 || code22 === 34 || code22 === 38 || code22 === 39 || code22 === 41 || code22 === 42 || code22 === 44 || code22 === 46 || code22 === 58 || code22 === 59 || code22 === 60 || code22 === 63 || code22 === 93 || code22 === 95 || code22 === 126) {
      return effects.check(trail, ok3, pathAtPunctuation)(code22);
    }
    if (code22 === null || markdownLineEndingOrSpace(code22) || unicodeWhitespace(code22)) {
      return ok3(code22);
    }
    effects.consume(code22);
    return pathInside;
  }
  function pathAtPunctuation(code22) {
    if (code22 === 41) {
      sizeClose++;
    }
    effects.consume(code22);
    return pathInside;
  }
}
function tokenizeTrail(effects, ok3, nok) {
  return trail2;
  function trail2(code22) {
    if (code22 === 33 || code22 === 34 || code22 === 39 || code22 === 41 || code22 === 42 || code22 === 44 || code22 === 46 || code22 === 58 || code22 === 59 || code22 === 63 || code22 === 95 || code22 === 126) {
      effects.consume(code22);
      return trail2;
    }
    if (code22 === 38) {
      effects.consume(code22);
      return trailCharacterReferenceStart;
    }
    if (code22 === 93) {
      effects.consume(code22);
      return trailBracketAfter;
    }
    if (
      // `<` is an end.
      code22 === 60 || // So is whitespace.
      code22 === null || markdownLineEndingOrSpace(code22) || unicodeWhitespace(code22)
    ) {
      return ok3(code22);
    }
    return nok(code22);
  }
  function trailBracketAfter(code22) {
    if (code22 === null || code22 === 40 || code22 === 91 || markdownLineEndingOrSpace(code22) || unicodeWhitespace(code22)) {
      return ok3(code22);
    }
    return trail2(code22);
  }
  function trailCharacterReferenceStart(code22) {
    return asciiAlpha(code22) ? trailCharacterReferenceInside(code22) : nok(code22);
  }
  function trailCharacterReferenceInside(code22) {
    if (code22 === 59) {
      effects.consume(code22);
      return trail2;
    }
    if (asciiAlpha(code22)) {
      effects.consume(code22);
      return trailCharacterReferenceInside;
    }
    return nok(code22);
  }
}
function tokenizeEmailDomainDotTrail(effects, ok3, nok) {
  return start;
  function start(code22) {
    effects.consume(code22);
    return after;
  }
  function after(code22) {
    return asciiAlphanumeric(code22) ? nok(code22) : ok3(code22);
  }
}
function previousWww(code22) {
  return code22 === null || code22 === 40 || code22 === 42 || code22 === 95 || code22 === 91 || code22 === 93 || code22 === 126 || markdownLineEndingOrSpace(code22);
}
function previousProtocol(code22) {
  return !asciiAlpha(code22);
}
function previousEmail(code22) {
  return !(code22 === 47 || gfmAtext(code22));
}
function gfmAtext(code22) {
  return code22 === 43 || code22 === 45 || code22 === 46 || code22 === 95 || asciiAlphanumeric(code22);
}
function previousUnbalanced(events) {
  let index2 = events.length;
  let result = false;
  while (index2--) {
    const token2 = events[index2][1];
    if ((token2.type === "labelLink" || token2.type === "labelImage") && !token2._balanced) {
      result = true;
      break;
    }
    if (token2._gfmAutolinkLiteralWalkedInto) {
      result = false;
      break;
    }
  }
  if (events.length > 0 && !result) {
    events[events.length - 1][1]._gfmAutolinkLiteralWalkedInto = true;
  }
  return result;
}
var indent = {
  tokenize: tokenizeIndent2,
  partial: true
};
function gfmFootnote() {
  return {
    document: {
      [91]: {
        name: "gfmFootnoteDefinition",
        tokenize: tokenizeDefinitionStart,
        continuation: {
          tokenize: tokenizeDefinitionContinuation
        },
        exit: gfmFootnoteDefinitionEnd
      }
    },
    text: {
      [91]: {
        name: "gfmFootnoteCall",
        tokenize: tokenizeGfmFootnoteCall
      },
      [93]: {
        name: "gfmPotentialFootnoteCall",
        add: "after",
        tokenize: tokenizePotentialGfmFootnoteCall,
        resolveTo: resolveToPotentialGfmFootnoteCall
      }
    }
  };
}
function tokenizePotentialGfmFootnoteCall(effects, ok3, nok) {
  const self = this;
  let index2 = self.events.length;
  const defined = self.parser.gfmFootnotes || (self.parser.gfmFootnotes = []);
  let labelStart;
  while (index2--) {
    const token2 = self.events[index2][1];
    if (token2.type === "labelImage") {
      labelStart = token2;
      break;
    }
    if (token2.type === "gfmFootnoteCall" || token2.type === "labelLink" || token2.type === "label" || token2.type === "image" || token2.type === "link") {
      break;
    }
  }
  return start;
  function start(code22) {
    if (!labelStart || !labelStart._balanced) {
      return nok(code22);
    }
    const id = normalizeIdentifier(self.sliceSerialize({
      start: labelStart.end,
      end: self.now()
    }));
    if (id.codePointAt(0) !== 94 || !defined.includes(id.slice(1))) {
      return nok(code22);
    }
    effects.enter("gfmFootnoteCallLabelMarker");
    effects.consume(code22);
    effects.exit("gfmFootnoteCallLabelMarker");
    return ok3(code22);
  }
}
function resolveToPotentialGfmFootnoteCall(events, context) {
  let index2 = events.length;
  let labelStart;
  while (index2--) {
    if (events[index2][1].type === "labelImage" && events[index2][0] === "enter") {
      labelStart = events[index2][1];
      break;
    }
  }
  events[index2 + 1][1].type = "data";
  events[index2 + 3][1].type = "gfmFootnoteCallLabelMarker";
  const call = {
    type: "gfmFootnoteCall",
    start: Object.assign({}, events[index2 + 3][1].start),
    end: Object.assign({}, events[events.length - 1][1].end)
  };
  const marker = {
    type: "gfmFootnoteCallMarker",
    start: Object.assign({}, events[index2 + 3][1].end),
    end: Object.assign({}, events[index2 + 3][1].end)
  };
  marker.end.column++;
  marker.end.offset++;
  marker.end._bufferIndex++;
  const string3 = {
    type: "gfmFootnoteCallString",
    start: Object.assign({}, marker.end),
    end: Object.assign({}, events[events.length - 1][1].start)
  };
  const chunk = {
    type: "chunkString",
    contentType: "string",
    start: Object.assign({}, string3.start),
    end: Object.assign({}, string3.end)
  };
  const replacement = [
    // Take the `labelImageMarker` (now `data`, the `!`)
    events[index2 + 1],
    events[index2 + 2],
    ["enter", call, context],
    // The `[`
    events[index2 + 3],
    events[index2 + 4],
    // The `^`.
    ["enter", marker, context],
    ["exit", marker, context],
    // Everything in between.
    ["enter", string3, context],
    ["enter", chunk, context],
    ["exit", chunk, context],
    ["exit", string3, context],
    // The ending (`]`, properly parsed and labelled).
    events[events.length - 2],
    events[events.length - 1],
    ["exit", call, context]
  ];
  events.splice(index2, events.length - index2 + 1, ...replacement);
  return events;
}
function tokenizeGfmFootnoteCall(effects, ok3, nok) {
  const self = this;
  const defined = self.parser.gfmFootnotes || (self.parser.gfmFootnotes = []);
  let size = 0;
  let data;
  return start;
  function start(code22) {
    effects.enter("gfmFootnoteCall");
    effects.enter("gfmFootnoteCallLabelMarker");
    effects.consume(code22);
    effects.exit("gfmFootnoteCallLabelMarker");
    return callStart;
  }
  function callStart(code22) {
    if (code22 !== 94) return nok(code22);
    effects.enter("gfmFootnoteCallMarker");
    effects.consume(code22);
    effects.exit("gfmFootnoteCallMarker");
    effects.enter("gfmFootnoteCallString");
    effects.enter("chunkString").contentType = "string";
    return callData;
  }
  function callData(code22) {
    if (
      // Too long.
      size > 999 || // Closing brace with nothing.
      code22 === 93 && !data || // Space or tab is not supported by GFM for some reason.
      // `\n` and `[` not being supported makes sense.
      code22 === null || code22 === 91 || markdownLineEndingOrSpace(code22)
    ) {
      return nok(code22);
    }
    if (code22 === 93) {
      effects.exit("chunkString");
      const token2 = effects.exit("gfmFootnoteCallString");
      if (!defined.includes(normalizeIdentifier(self.sliceSerialize(token2)))) {
        return nok(code22);
      }
      effects.enter("gfmFootnoteCallLabelMarker");
      effects.consume(code22);
      effects.exit("gfmFootnoteCallLabelMarker");
      effects.exit("gfmFootnoteCall");
      return ok3;
    }
    if (!markdownLineEndingOrSpace(code22)) {
      data = true;
    }
    size++;
    effects.consume(code22);
    return code22 === 92 ? callEscape : callData;
  }
  function callEscape(code22) {
    if (code22 === 91 || code22 === 92 || code22 === 93) {
      effects.consume(code22);
      size++;
      return callData;
    }
    return callData(code22);
  }
}
function tokenizeDefinitionStart(effects, ok3, nok) {
  const self = this;
  const defined = self.parser.gfmFootnotes || (self.parser.gfmFootnotes = []);
  let identifier;
  let size = 0;
  let data;
  return start;
  function start(code22) {
    effects.enter("gfmFootnoteDefinition")._container = true;
    effects.enter("gfmFootnoteDefinitionLabel");
    effects.enter("gfmFootnoteDefinitionLabelMarker");
    effects.consume(code22);
    effects.exit("gfmFootnoteDefinitionLabelMarker");
    return labelAtMarker;
  }
  function labelAtMarker(code22) {
    if (code22 === 94) {
      effects.enter("gfmFootnoteDefinitionMarker");
      effects.consume(code22);
      effects.exit("gfmFootnoteDefinitionMarker");
      effects.enter("gfmFootnoteDefinitionLabelString");
      effects.enter("chunkString").contentType = "string";
      return labelInside;
    }
    return nok(code22);
  }
  function labelInside(code22) {
    if (
      // Too long.
      size > 999 || // Closing brace with nothing.
      code22 === 93 && !data || // Space or tab is not supported by GFM for some reason.
      // `\n` and `[` not being supported makes sense.
      code22 === null || code22 === 91 || markdownLineEndingOrSpace(code22)
    ) {
      return nok(code22);
    }
    if (code22 === 93) {
      effects.exit("chunkString");
      const token2 = effects.exit("gfmFootnoteDefinitionLabelString");
      identifier = normalizeIdentifier(self.sliceSerialize(token2));
      effects.enter("gfmFootnoteDefinitionLabelMarker");
      effects.consume(code22);
      effects.exit("gfmFootnoteDefinitionLabelMarker");
      effects.exit("gfmFootnoteDefinitionLabel");
      return labelAfter;
    }
    if (!markdownLineEndingOrSpace(code22)) {
      data = true;
    }
    size++;
    effects.consume(code22);
    return code22 === 92 ? labelEscape : labelInside;
  }
  function labelEscape(code22) {
    if (code22 === 91 || code22 === 92 || code22 === 93) {
      effects.consume(code22);
      size++;
      return labelInside;
    }
    return labelInside(code22);
  }
  function labelAfter(code22) {
    if (code22 === 58) {
      effects.enter("definitionMarker");
      effects.consume(code22);
      effects.exit("definitionMarker");
      if (!defined.includes(identifier)) {
        defined.push(identifier);
      }
      return factorySpace(effects, whitespaceAfter, "gfmFootnoteDefinitionWhitespace");
    }
    return nok(code22);
  }
  function whitespaceAfter(code22) {
    return ok3(code22);
  }
}
function tokenizeDefinitionContinuation(effects, ok3, nok) {
  return effects.check(blankLine, ok3, effects.attempt(indent, ok3, nok));
}
function gfmFootnoteDefinitionEnd(effects) {
  effects.exit("gfmFootnoteDefinition");
}
function tokenizeIndent2(effects, ok3, nok) {
  const self = this;
  return factorySpace(effects, afterPrefix, "gfmFootnoteDefinitionIndent", 4 + 1);
  function afterPrefix(code22) {
    const tail = self.events[self.events.length - 1];
    return tail && tail[1].type === "gfmFootnoteDefinitionIndent" && tail[2].sliceSerialize(tail[1], true).length === 4 ? ok3(code22) : nok(code22);
  }
}
function gfmStrikethrough(options) {
  const options_ = options || {};
  let single = options_.singleTilde;
  const tokenizer = {
    name: "strikethrough",
    tokenize: tokenizeStrikethrough,
    resolveAll: resolveAllStrikethrough
  };
  if (single === null || single === void 0) {
    single = true;
  }
  return {
    text: {
      [126]: tokenizer
    },
    insideSpan: {
      null: [tokenizer]
    },
    attentionMarkers: {
      null: [126]
    }
  };
  function resolveAllStrikethrough(events, context) {
    let index2 = -1;
    while (++index2 < events.length) {
      if (events[index2][0] === "enter" && events[index2][1].type === "strikethroughSequenceTemporary" && events[index2][1]._close) {
        let open2 = index2;
        while (open2--) {
          if (events[open2][0] === "exit" && events[open2][1].type === "strikethroughSequenceTemporary" && events[open2][1]._open && // If the sizes are the same:
          events[index2][1].end.offset - events[index2][1].start.offset === events[open2][1].end.offset - events[open2][1].start.offset) {
            events[index2][1].type = "strikethroughSequence";
            events[open2][1].type = "strikethroughSequence";
            const strikethrough = {
              type: "strikethrough",
              start: Object.assign({}, events[open2][1].start),
              end: Object.assign({}, events[index2][1].end)
            };
            const text42 = {
              type: "strikethroughText",
              start: Object.assign({}, events[open2][1].end),
              end: Object.assign({}, events[index2][1].start)
            };
            const nextEvents = [["enter", strikethrough, context], ["enter", events[open2][1], context], ["exit", events[open2][1], context], ["enter", text42, context]];
            const insideSpan2 = context.parser.constructs.insideSpan.null;
            if (insideSpan2) {
              splice(nextEvents, nextEvents.length, 0, resolveAll(insideSpan2, events.slice(open2 + 1, index2), context));
            }
            splice(nextEvents, nextEvents.length, 0, [["exit", text42, context], ["enter", events[index2][1], context], ["exit", events[index2][1], context], ["exit", strikethrough, context]]);
            splice(events, open2 - 1, index2 - open2 + 3, nextEvents);
            index2 = open2 + nextEvents.length - 2;
            break;
          }
        }
      }
    }
    index2 = -1;
    while (++index2 < events.length) {
      if (events[index2][1].type === "strikethroughSequenceTemporary") {
        events[index2][1].type = "data";
      }
    }
    return events;
  }
  function tokenizeStrikethrough(effects, ok3, nok) {
    const previous3 = this.previous;
    const events = this.events;
    let size = 0;
    return start;
    function start(code22) {
      if (previous3 === 126 && events[events.length - 1][1].type !== "characterEscape") {
        return nok(code22);
      }
      effects.enter("strikethroughSequenceTemporary");
      return more(code22);
    }
    function more(code22) {
      const before = classifyCharacter(previous3);
      if (code22 === 126) {
        if (size > 1) return nok(code22);
        effects.consume(code22);
        size++;
        return more;
      }
      if (size < 2 && !single) return nok(code22);
      const token2 = effects.exit("strikethroughSequenceTemporary");
      const after = classifyCharacter(code22);
      token2._open = !after || after === 2 && Boolean(before);
      token2._close = !before || before === 2 && Boolean(after);
      return ok3(code22);
    }
  }
}
var EditMap2 = class {
  /**
   * Create a new edit map.
   */
  constructor() {
    this.map = [];
    this.index = /* @__PURE__ */ new Map();
  }
  /**
   * Create an edit: a remove and/or add at a certain place.
   *
   * @param {number} index
   *   Index at which to apply the edit.
   * @param {number} remove
   *   Count of items to remove at the index.
   * @param {Array<Event>} add
   *   Items to add at the index.
   * @returns {undefined}
   *   Nothing.
   */
  add(index2, remove, add) {
    addImplementation2(this, index2, remove, add);
  }
  // To do: add this when moving to `micromark`.
  // /**
  //  * Create an edit: but insert `add` before existing additions.
  //  *
  //  * @param {number} index
  //  * @param {number} remove
  //  * @param {Array<Event>} add
  //  * @returns {undefined}
  //  */
  // addBefore(index, remove, add) {
  //   addImplementation(this, index, remove, add, true)
  // }
  /**
   * Done, change the events.
   *
   * @param {Array<Event>} events
   *   List of events to apply the edits to.
   * @returns {undefined}
   *   Nothing.
   */
  consume(events) {
    this.map.sort(function(a, b) {
      return a[0] - b[0];
    });
    if (this.map.length === 0) {
      return;
    }
    let index2 = this.map.length;
    const vecs = [];
    while (index2 > 0) {
      index2 -= 1;
      vecs.push(events.slice(this.map[index2][0] + this.map[index2][1]), this.map[index2][2]);
      events.length = this.map[index2][0];
    }
    vecs.push(events.slice());
    events.length = 0;
    let slice = vecs.pop();
    while (slice) {
      for (const element of slice) {
        events.push(element);
      }
      slice = vecs.pop();
    }
    this.map.length = 0;
    this.index.clear();
  }
};
function addImplementation2(editMap, at, remove, add) {
  if (remove === 0 && add.length === 0) {
    return;
  }
  const existing = editMap.index.get(at);
  if (existing) {
    existing[1] += remove;
    existing[2].push(...add);
    return;
  }
  const change = [at, remove, add];
  editMap.map.push(change);
  editMap.index.set(at, change);
}
function gfmTableAlign(events, index2) {
  let inDelimiterRow = false;
  const align = [];
  while (index2 < events.length) {
    const event = events[index2];
    if (inDelimiterRow) {
      if (event[0] === "enter") {
        if (event[1].type === "tableContent") {
          align.push(events[index2 + 1][1].type === "tableDelimiterMarker" ? "left" : "none");
        }
      } else if (event[1].type === "tableContent") {
        if (events[index2 - 1][1].type === "tableDelimiterMarker") {
          const alignIndex = align.length - 1;
          align[alignIndex] = align[alignIndex] === "left" ? "center" : "right";
        }
      } else if (event[1].type === "tableDelimiterRow") {
        break;
      }
    } else if (event[0] === "enter" && event[1].type === "tableDelimiterRow") {
      inDelimiterRow = true;
    }
    index2 += 1;
  }
  return align;
}
function gfmTable() {
  return {
    flow: {
      null: {
        name: "table",
        tokenize: tokenizeTable,
        resolveAll: resolveTable
      }
    }
  };
}
function tokenizeTable(effects, ok3, nok) {
  const self = this;
  let size = 0;
  let sizeB = 0;
  let seen;
  return start;
  function start(code22) {
    let index2 = self.events.length - 1;
    while (index2 > -1) {
      const {
        type
      } = self.events[index2][1];
      if (type === "lineEnding" || // Note: markdown-rs uses `whitespace` instead of `linePrefix`
      type === "linePrefix") {
        index2--;
      } else {
        break;
      }
    }
    const tail = index2 > -1 ? self.events[index2][1].type : null;
    const next = tail === "tableHead" || tail === "tableRow" ? bodyRowStart : headRowBefore;
    if (next === bodyRowStart && self.parser.lazy[self.now().line]) {
      return nok(code22);
    }
    return next(code22);
  }
  function headRowBefore(code22) {
    effects.enter("tableHead");
    effects.enter("tableRow");
    return headRowStart(code22);
  }
  function headRowStart(code22) {
    if (code22 === 124) {
      return headRowBreak(code22);
    }
    seen = true;
    sizeB += 1;
    return headRowBreak(code22);
  }
  function headRowBreak(code22) {
    if (code22 === null) {
      return nok(code22);
    }
    if (markdownLineEnding(code22)) {
      if (sizeB > 1) {
        sizeB = 0;
        self.interrupt = true;
        effects.exit("tableRow");
        effects.enter("lineEnding");
        effects.consume(code22);
        effects.exit("lineEnding");
        return headDelimiterStart;
      }
      return nok(code22);
    }
    if (markdownSpace(code22)) {
      return factorySpace(effects, headRowBreak, "whitespace")(code22);
    }
    sizeB += 1;
    if (seen) {
      seen = false;
      size += 1;
    }
    if (code22 === 124) {
      effects.enter("tableCellDivider");
      effects.consume(code22);
      effects.exit("tableCellDivider");
      seen = true;
      return headRowBreak;
    }
    effects.enter("data");
    return headRowData(code22);
  }
  function headRowData(code22) {
    if (code22 === null || code22 === 124 || markdownLineEndingOrSpace(code22)) {
      effects.exit("data");
      return headRowBreak(code22);
    }
    effects.consume(code22);
    return code22 === 92 ? headRowEscape : headRowData;
  }
  function headRowEscape(code22) {
    if (code22 === 92 || code22 === 124) {
      effects.consume(code22);
      return headRowData;
    }
    return headRowData(code22);
  }
  function headDelimiterStart(code22) {
    self.interrupt = false;
    if (self.parser.lazy[self.now().line]) {
      return nok(code22);
    }
    effects.enter("tableDelimiterRow");
    seen = false;
    if (markdownSpace(code22)) {
      return factorySpace(effects, headDelimiterBefore, "linePrefix", self.parser.constructs.disable.null.includes("codeIndented") ? void 0 : 4)(code22);
    }
    return headDelimiterBefore(code22);
  }
  function headDelimiterBefore(code22) {
    if (code22 === 45 || code22 === 58) {
      return headDelimiterValueBefore(code22);
    }
    if (code22 === 124) {
      seen = true;
      effects.enter("tableCellDivider");
      effects.consume(code22);
      effects.exit("tableCellDivider");
      return headDelimiterCellBefore;
    }
    return headDelimiterNok(code22);
  }
  function headDelimiterCellBefore(code22) {
    if (markdownSpace(code22)) {
      return factorySpace(effects, headDelimiterValueBefore, "whitespace")(code22);
    }
    return headDelimiterValueBefore(code22);
  }
  function headDelimiterValueBefore(code22) {
    if (code22 === 58) {
      sizeB += 1;
      seen = true;
      effects.enter("tableDelimiterMarker");
      effects.consume(code22);
      effects.exit("tableDelimiterMarker");
      return headDelimiterLeftAlignmentAfter;
    }
    if (code22 === 45) {
      sizeB += 1;
      return headDelimiterLeftAlignmentAfter(code22);
    }
    if (code22 === null || markdownLineEnding(code22)) {
      return headDelimiterCellAfter(code22);
    }
    return headDelimiterNok(code22);
  }
  function headDelimiterLeftAlignmentAfter(code22) {
    if (code22 === 45) {
      effects.enter("tableDelimiterFiller");
      return headDelimiterFiller(code22);
    }
    return headDelimiterNok(code22);
  }
  function headDelimiterFiller(code22) {
    if (code22 === 45) {
      effects.consume(code22);
      return headDelimiterFiller;
    }
    if (code22 === 58) {
      seen = true;
      effects.exit("tableDelimiterFiller");
      effects.enter("tableDelimiterMarker");
      effects.consume(code22);
      effects.exit("tableDelimiterMarker");
      return headDelimiterRightAlignmentAfter;
    }
    effects.exit("tableDelimiterFiller");
    return headDelimiterRightAlignmentAfter(code22);
  }
  function headDelimiterRightAlignmentAfter(code22) {
    if (markdownSpace(code22)) {
      return factorySpace(effects, headDelimiterCellAfter, "whitespace")(code22);
    }
    return headDelimiterCellAfter(code22);
  }
  function headDelimiterCellAfter(code22) {
    if (code22 === 124) {
      return headDelimiterBefore(code22);
    }
    if (code22 === null || markdownLineEnding(code22)) {
      if (!seen || size !== sizeB) {
        return headDelimiterNok(code22);
      }
      effects.exit("tableDelimiterRow");
      effects.exit("tableHead");
      return ok3(code22);
    }
    return headDelimiterNok(code22);
  }
  function headDelimiterNok(code22) {
    return nok(code22);
  }
  function bodyRowStart(code22) {
    effects.enter("tableRow");
    return bodyRowBreak(code22);
  }
  function bodyRowBreak(code22) {
    if (code22 === 124) {
      effects.enter("tableCellDivider");
      effects.consume(code22);
      effects.exit("tableCellDivider");
      return bodyRowBreak;
    }
    if (code22 === null || markdownLineEnding(code22)) {
      effects.exit("tableRow");
      return ok3(code22);
    }
    if (markdownSpace(code22)) {
      return factorySpace(effects, bodyRowBreak, "whitespace")(code22);
    }
    effects.enter("data");
    return bodyRowData(code22);
  }
  function bodyRowData(code22) {
    if (code22 === null || code22 === 124 || markdownLineEndingOrSpace(code22)) {
      effects.exit("data");
      return bodyRowBreak(code22);
    }
    effects.consume(code22);
    return code22 === 92 ? bodyRowEscape : bodyRowData;
  }
  function bodyRowEscape(code22) {
    if (code22 === 92 || code22 === 124) {
      effects.consume(code22);
      return bodyRowData;
    }
    return bodyRowData(code22);
  }
}
function resolveTable(events, context) {
  let index2 = -1;
  let inFirstCellAwaitingPipe = true;
  let rowKind = 0;
  let lastCell = [0, 0, 0, 0];
  let cell = [0, 0, 0, 0];
  let afterHeadAwaitingFirstBodyRow = false;
  let lastTableEnd = 0;
  let currentTable;
  let currentBody;
  let currentCell;
  const map = new EditMap2();
  while (++index2 < events.length) {
    const event = events[index2];
    const token2 = event[1];
    if (event[0] === "enter") {
      if (token2.type === "tableHead") {
        afterHeadAwaitingFirstBodyRow = false;
        if (lastTableEnd !== 0) {
          flushTableEnd(map, context, lastTableEnd, currentTable, currentBody);
          currentBody = void 0;
          lastTableEnd = 0;
        }
        currentTable = {
          type: "table",
          start: Object.assign({}, token2.start),
          // Note: correct end is set later.
          end: Object.assign({}, token2.end)
        };
        map.add(index2, 0, [["enter", currentTable, context]]);
      } else if (token2.type === "tableRow" || token2.type === "tableDelimiterRow") {
        inFirstCellAwaitingPipe = true;
        currentCell = void 0;
        lastCell = [0, 0, 0, 0];
        cell = [0, index2 + 1, 0, 0];
        if (afterHeadAwaitingFirstBodyRow) {
          afterHeadAwaitingFirstBodyRow = false;
          currentBody = {
            type: "tableBody",
            start: Object.assign({}, token2.start),
            // Note: correct end is set later.
            end: Object.assign({}, token2.end)
          };
          map.add(index2, 0, [["enter", currentBody, context]]);
        }
        rowKind = token2.type === "tableDelimiterRow" ? 2 : currentBody ? 3 : 1;
      } else if (rowKind && (token2.type === "data" || token2.type === "tableDelimiterMarker" || token2.type === "tableDelimiterFiller")) {
        inFirstCellAwaitingPipe = false;
        if (cell[2] === 0) {
          if (lastCell[1] !== 0) {
            cell[0] = cell[1];
            currentCell = flushCell(map, context, lastCell, rowKind, void 0, currentCell);
            lastCell = [0, 0, 0, 0];
          }
          cell[2] = index2;
        }
      } else if (token2.type === "tableCellDivider") {
        if (inFirstCellAwaitingPipe) {
          inFirstCellAwaitingPipe = false;
        } else {
          if (lastCell[1] !== 0) {
            cell[0] = cell[1];
            currentCell = flushCell(map, context, lastCell, rowKind, void 0, currentCell);
          }
          lastCell = cell;
          cell = [lastCell[1], index2, 0, 0];
        }
      }
    } else if (token2.type === "tableHead") {
      afterHeadAwaitingFirstBodyRow = true;
      lastTableEnd = index2;
    } else if (token2.type === "tableRow" || token2.type === "tableDelimiterRow") {
      lastTableEnd = index2;
      if (lastCell[1] !== 0) {
        cell[0] = cell[1];
        currentCell = flushCell(map, context, lastCell, rowKind, index2, currentCell);
      } else if (cell[1] !== 0) {
        currentCell = flushCell(map, context, cell, rowKind, index2, currentCell);
      }
      rowKind = 0;
    } else if (rowKind && (token2.type === "data" || token2.type === "tableDelimiterMarker" || token2.type === "tableDelimiterFiller")) {
      cell[3] = index2;
    }
  }
  if (lastTableEnd !== 0) {
    flushTableEnd(map, context, lastTableEnd, currentTable, currentBody);
  }
  map.consume(context.events);
  index2 = -1;
  while (++index2 < context.events.length) {
    const event = context.events[index2];
    if (event[0] === "enter" && event[1].type === "table") {
      event[1]._align = gfmTableAlign(context.events, index2);
    }
  }
  return events;
}
function flushCell(map, context, range, rowKind, rowEnd, previousCell) {
  const groupName = rowKind === 1 ? "tableHeader" : rowKind === 2 ? "tableDelimiter" : "tableData";
  const valueName = "tableContent";
  if (range[0] !== 0) {
    previousCell.end = Object.assign({}, getPoint(context.events, range[0]));
    map.add(range[0], 0, [["exit", previousCell, context]]);
  }
  const now = getPoint(context.events, range[1]);
  previousCell = {
    type: groupName,
    start: Object.assign({}, now),
    // Note: correct end is set later.
    end: Object.assign({}, now)
  };
  map.add(range[1], 0, [["enter", previousCell, context]]);
  if (range[2] !== 0) {
    const relatedStart = getPoint(context.events, range[2]);
    const relatedEnd = getPoint(context.events, range[3]);
    const valueToken = {
      type: valueName,
      start: Object.assign({}, relatedStart),
      end: Object.assign({}, relatedEnd)
    };
    map.add(range[2], 0, [["enter", valueToken, context]]);
    if (rowKind !== 2) {
      const start = context.events[range[2]];
      const end = context.events[range[3]];
      start[1].end = Object.assign({}, end[1].end);
      start[1].type = "chunkText";
      start[1].contentType = "text";
      if (range[3] > range[2] + 1) {
        const a = range[2] + 1;
        const b = range[3] - range[2] - 1;
        map.add(a, b, []);
      }
    }
    map.add(range[3] + 1, 0, [["exit", valueToken, context]]);
  }
  if (rowEnd !== void 0) {
    previousCell.end = Object.assign({}, getPoint(context.events, rowEnd));
    map.add(rowEnd, 0, [["exit", previousCell, context]]);
    previousCell = void 0;
  }
  return previousCell;
}
function flushTableEnd(map, context, index2, table2, tableBody) {
  const exits = [];
  const related = getPoint(context.events, index2);
  if (tableBody) {
    tableBody.end = Object.assign({}, related);
    exits.push(["exit", tableBody, context]);
  }
  table2.end = Object.assign({}, related);
  exits.push(["exit", table2, context]);
  map.add(index2 + 1, 0, exits);
}
function getPoint(events, index2) {
  const event = events[index2];
  const side = event[0] === "enter" ? "start" : "end";
  return event[1][side];
}
var tasklistCheck = {
  name: "tasklistCheck",
  tokenize: tokenizeTasklistCheck
};
function gfmTaskListItem() {
  return {
    text: {
      [91]: tasklistCheck
    }
  };
}
function tokenizeTasklistCheck(effects, ok3, nok) {
  const self = this;
  return open2;
  function open2(code22) {
    if (
      // Exit if there’s stuff before.
      self.previous !== null || // Exit if not in the first content that is the first child of a list
      // item.
      !self._gfmTasklistFirstContentOfListItem
    ) {
      return nok(code22);
    }
    effects.enter("taskListCheck");
    effects.enter("taskListCheckMarker");
    effects.consume(code22);
    effects.exit("taskListCheckMarker");
    return inside;
  }
  function inside(code22) {
    if (markdownLineEndingOrSpace(code22)) {
      effects.enter("taskListCheckValueUnchecked");
      effects.consume(code22);
      effects.exit("taskListCheckValueUnchecked");
      return close;
    }
    if (code22 === 88 || code22 === 120) {
      effects.enter("taskListCheckValueChecked");
      effects.consume(code22);
      effects.exit("taskListCheckValueChecked");
      return close;
    }
    return nok(code22);
  }
  function close(code22) {
    if (code22 === 93) {
      effects.enter("taskListCheckMarker");
      effects.consume(code22);
      effects.exit("taskListCheckMarker");
      effects.exit("taskListCheck");
      return after;
    }
    return nok(code22);
  }
  function after(code22) {
    if (markdownLineEnding(code22)) {
      return ok3(code22);
    }
    if (markdownSpace(code22)) {
      return effects.check({
        tokenize: spaceThenNonSpace
      }, ok3, nok)(code22);
    }
    return nok(code22);
  }
}
function spaceThenNonSpace(effects, ok3, nok) {
  return factorySpace(effects, after, "whitespace");
  function after(code22) {
    return code22 === null ? nok(code22) : ok3(code22);
  }
}
function gfm(options) {
  return combineExtensions([
    gfmAutolinkLiteral(),
    gfmFootnote(),
    gfmStrikethrough(options),
    gfmTable(),
    gfmTaskListItem()
  ]);
}
function ccount(value, character) {
  const source = String(value);
  if (typeof character !== "string") {
    throw new TypeError("Expected character");
  }
  let count2 = 0;
  let index2 = source.indexOf(character);
  while (index2 !== -1) {
    count2++;
    index2 = source.indexOf(character, index2 + character.length);
  }
  return count2;
}
function ok() {
}
function escapeStringRegexp(string3) {
  if (typeof string3 !== "string") {
    throw new TypeError("Expected a string");
  }
  return string3.replace(/[|\\{}()[\]^$+*?.]/g, "\\$&").replace(/-/g, "\\x2d");
}
var convert = (
  // Note: overloads in JSDoc can’t yet use different `@template`s.
  /**
   * @type {(
   *   (<Condition extends string>(test: Condition) => (node: unknown, index?: number | null | undefined, parent?: Parent | null | undefined, context?: unknown) => node is Node & {type: Condition}) &
   *   (<Condition extends Props>(test: Condition) => (node: unknown, index?: number | null | undefined, parent?: Parent | null | undefined, context?: unknown) => node is Node & Condition) &
   *   (<Condition extends TestFunction>(test: Condition) => (node: unknown, index?: number | null | undefined, parent?: Parent | null | undefined, context?: unknown) => node is Node & Predicate<Condition, Node>) &
   *   ((test?: null | undefined) => (node?: unknown, index?: number | null | undefined, parent?: Parent | null | undefined, context?: unknown) => node is Node) &
   *   ((test?: Test) => Check)
   * )}
   */
  /**
   * @param {Test} [test]
   * @returns {Check}
   */
  (function(test) {
    if (test === null || test === void 0) {
      return ok2;
    }
    if (typeof test === "function") {
      return castFactory(test);
    }
    if (typeof test === "object") {
      return Array.isArray(test) ? anyFactory(test) : (
        // Cast because `ReadonlyArray` goes into the above but `isArray`
        // narrows to `Array`.
        propertiesFactory(
          /** @type {Props} */
          test
        )
      );
    }
    if (typeof test === "string") {
      return typeFactory(test);
    }
    throw new Error("Expected function, string, or object as test");
  })
);
function anyFactory(tests) {
  const checks = [];
  let index2 = -1;
  while (++index2 < tests.length) {
    checks[index2] = convert(tests[index2]);
  }
  return castFactory(any);
  function any(...parameters) {
    let index3 = -1;
    while (++index3 < checks.length) {
      if (checks[index3].apply(this, parameters)) return true;
    }
    return false;
  }
}
function propertiesFactory(check2) {
  const checkAsRecord = (
    /** @type {Record<string, unknown>} */
    check2
  );
  return castFactory(all2);
  function all2(node2) {
    const nodeAsRecord = (
      /** @type {Record<string, unknown>} */
      /** @type {unknown} */
      node2
    );
    let key;
    for (key in check2) {
      if (nodeAsRecord[key] !== checkAsRecord[key]) return false;
    }
    return true;
  }
}
function typeFactory(check2) {
  return castFactory(type);
  function type(node2) {
    return node2 && node2.type === check2;
  }
}
function castFactory(testFunction) {
  return check2;
  function check2(value, index2, parent) {
    return Boolean(
      looksLikeANode(value) && testFunction.call(
        this,
        value,
        typeof index2 === "number" ? index2 : void 0,
        parent || void 0
      )
    );
  }
}
function ok2() {
  return true;
}
function looksLikeANode(value) {
  return value !== null && typeof value === "object" && "type" in value;
}
function color(d) {
  return d;
}
var empty = [];
var CONTINUE = true;
var EXIT = false;
var SKIP = "skip";
function visitParents(tree, testOrEnterOrVisitors, enterOrVisitorsOrReverse, reverse) {
  if (!tree || typeof tree !== "object") {
    throw new Error("Unexpected value `" + tree + "` for `tree`, expected node");
  }
  let preorder = true;
  let check2;
  let visitors;
  let enter;
  let exit3;
  if (typeof enterOrVisitorsOrReverse === "function" || enterOrVisitorsOrReverse && typeof enterOrVisitorsOrReverse === "object") {
    check2 = /** @type {Test} */
    testOrEnterOrVisitors;
    visitors = enterOrVisitorsOrReverse;
    if (reverse) preorder = false;
  } else {
    visitors = /** @type {Visitors | Visitor} */
    testOrEnterOrVisitors;
    if (enterOrVisitorsOrReverse) preorder = false;
  }
  if (typeof visitors === "function") {
    enter = visitors;
  } else if (visitors && typeof visitors === "object") {
    if (visitors.enter === null || visitors.enter === void 0) {
    } else if (typeof visitors.enter === "function") {
      enter = visitors.enter;
    } else {
      throw new Error(
        "Unexpected value `" + visitors.enter + "` for `visitors.enter`, expected optional visitor"
      );
    }
    if (typeof visitors.exit === "function") {
      exit3 = visitors.exit;
    } else {
      throw new Error(
        "Unexpected value `" + visitors.exit + "` for `visitors.exit`, expected visitor (pass a visitor directly if you only want an enter visitor)"
      );
    }
  } else {
    throw new Error(
      "Unexpected value `" + visitors + "` for `enter` or `visitors`, expected visitor or object with visitors"
    );
  }
  const is2 = convert(check2);
  const step2 = preorder ? 1 : -1;
  factory(tree, void 0, [])();
  function factory(node2, index2, parents) {
    const value = (
      /** @type {Record<string, unknown>} */
      node2 && typeof node2 === "object" ? node2 : {}
    );
    if (typeof value.type === "string") {
      const name = (
        // `hast`
        typeof value.tagName === "string" ? value.tagName : (
          // `xast`
          typeof value.name === "string" ? value.name : void 0
        )
      );
      Object.defineProperty(visit, "name", {
        value: "node (" + color(node2.type + (name ? "<" + name + ">" : "")) + ")"
      });
    }
    return visit;
    function visit() {
      const matches = !check2 || is2(node2, index2, parents[parents.length - 1] || void 0);
      let result = empty;
      if (enter && matches) {
        result = toResult(enter(node2, parents, index2));
        if (result[0] === EXIT) {
          return result;
        }
      }
      if ("children" in node2 && node2.children) {
        const nodeAsParent = (
          /** @type {UnistParent} */
          node2
        );
        if (nodeAsParent.children && result[0] !== SKIP) {
          let offset = (preorder ? -1 : nodeAsParent.children.length) + step2;
          const grandparents = [...parents, nodeAsParent];
          while (offset > -1 && offset < nodeAsParent.children.length) {
            const child = nodeAsParent.children[offset];
            const subresult = factory(child, offset, grandparents)();
            if (subresult[0] === EXIT) {
              return subresult;
            }
            offset = typeof subresult[1] === "number" ? subresult[1] : offset + step2;
          }
        }
      }
      if (exit3 && matches) {
        const exitResult = toResult(exit3(node2, parents, index2));
        if (exitResult[0] === SKIP) {
          throw new Error(
            "Unexpected value `" + exitResult[0] + "` from `exit`, expected `CONTINUE`, `EXIT`, index, or nothing"
          );
        }
        if (exitResult[0] === EXIT || typeof exitResult[1] === "number") {
          return exitResult;
        }
      }
      return result;
    }
  }
}
function toResult(value) {
  if (Array.isArray(value)) {
    return value;
  }
  if (typeof value === "number") {
    return [CONTINUE, value];
  }
  return value === null || value === void 0 ? empty : [value];
}
function findAndReplace(tree, list22, options) {
  const settings = options || {};
  const ignored = convert(settings.ignore || []);
  const pairs = toPairs(list22);
  let pairIndex = -1;
  while (++pairIndex < pairs.length) {
    visitParents(tree, visitor);
  }
  function visitor(node2, parents, index2) {
    if (node2.type === "text" && typeof index2 === "number") {
      return handler(node2, parents, index2);
    }
    if (ignored(node2, index2, parents[parents.length - 1])) return SKIP;
  }
  function handler(node2, parents, index2) {
    const parent = parents[parents.length - 1];
    const find = pairs[pairIndex][0];
    const replace22 = pairs[pairIndex][1];
    let start = 0;
    let change = false;
    let nodes = [];
    find.lastIndex = 0;
    let match = find.exec(node2.value);
    while (match) {
      const position2 = match.index;
      const matchObject = {
        index: match.index,
        input: match.input,
        stack: [...parents, node2]
      };
      let value = replace22(...match, matchObject);
      if (typeof value === "string") {
        value = value.length > 0 ? { type: "text", value } : void 0;
      }
      if (value !== false) {
        if (start !== position2) {
          add({ type: "text", value: node2.value.slice(start, position2) });
        }
        if (Array.isArray(value)) {
          for (const child of value) add(child);
        } else if (value) {
          add(value);
        }
        start = position2 + match[0].length;
        change = true;
      }
      if (value === false || match[0].length === 0) {
        const code22 = node2.value.codePointAt(position2) || 0;
        find.lastIndex = position2 + (/[uv]/.test(find.flags) && code22 > 65535 ? 2 : 1);
      }
      if (!find.global) {
        break;
      }
      match = find.exec(node2.value);
    }
    if (change) {
      if (start < node2.value.length) {
        add({ type: "text", value: node2.value.slice(start) });
      }
      parent.children.splice(index2, 1, ...nodes);
    } else {
      nodes = [node2];
    }
    return index2 + nodes.length;
    function add(child) {
      const previous3 = nodes[nodes.length - 1];
      if (previous3 && previous3.type === "text" && child.type === "text") {
        previous3.value += child.value;
      } else {
        nodes.push(child);
      }
    }
  }
}
function toPairs(tupleOrList) {
  if (!Array.isArray(tupleOrList)) {
    throw new TypeError("Expected find and replace tuple or list of tuples");
  }
  const result = [];
  const list22 = !tupleOrList[0] || Array.isArray(tupleOrList[0]) ? (
    /** @type {FindAndReplaceList} */
    tupleOrList
  ) : [
    /** @type {FindAndReplaceTuple} */
    tupleOrList
  ];
  let index2 = -1;
  while (++index2 < list22.length) {
    const tuple = list22[index2];
    result.push([toExpression(tuple[0]), toFunction(tuple[1])]);
  }
  return result;
}
function toExpression(find) {
  return typeof find === "string" ? new RegExp(escapeStringRegexp(find), "g") : find;
}
function toFunction(replace22) {
  return typeof replace22 === "function" ? replace22 : function() {
    return replace22;
  };
}
function gfmAutolinkLiteralFromMarkdown() {
  return {
    transforms: [transformGfmAutolinkLiterals],
    enter: {
      literalAutolink: enterLiteralAutolink,
      literalAutolinkEmail: enterLiteralAutolinkValue,
      literalAutolinkHttp: enterLiteralAutolinkValue,
      literalAutolinkWww: enterLiteralAutolinkValue
    },
    exit: {
      literalAutolink: exitLiteralAutolink,
      literalAutolinkEmail: exitLiteralAutolinkEmail,
      literalAutolinkHttp: exitLiteralAutolinkHttp,
      literalAutolinkWww: exitLiteralAutolinkWww
    }
  };
}
function enterLiteralAutolink(token2) {
  this.enter(
    { type: "link", title: null, url: "", children: [], position: void 0 },
    token2
  );
}
function enterLiteralAutolinkValue(token2) {
  this.config.enter.autolinkProtocol.call(this, token2);
}
function exitLiteralAutolinkHttp(token2) {
  this.config.exit.autolinkProtocol.call(this, token2);
}
function exitLiteralAutolinkWww(token2) {
  this.config.exit.data.call(this, token2);
  const node2 = this.stack[this.stack.length - 1];
  ok(node2.type === "link");
  node2.url = "http://" + this.sliceSerialize(token2);
}
function exitLiteralAutolinkEmail(token2) {
  this.config.exit.autolinkEmail.call(this, token2);
}
function exitLiteralAutolink(token2) {
  this.exit(token2);
}
function transformGfmAutolinkLiterals(tree) {
  findAndReplace(
    tree,
    [
      [
        /(?<![\da-z])(https?:\/\/|www(?=\.))([\w-]*\.[\w\-.]*)([^\t\n\r ]*)/gi,
        findUrl
      ],
      [
        /(?<![\w+\-.@])xmpp:([\w+\-.]+)@([\w-]+(?:\.[\w-]+)+)(\/(?:[\w\-/]|\.(?=[\dA-Za-z]))*)?/g,
        findXmpp
      ],
      [/(?<![\w+\-.@])mailto:([\w+\-.]+)@([\w-]+(?:\.[\w-]+)+)/g, findMailto],
      [
        /(?<![\w+\-.]|(?:^|[^\d@A-Za-z])(?:mailto|xmpp):)([\w+\-.]+)@([\w-]+(?:\.[\w-]+)+)/g,
        findEmail
      ]
    ],
    { ignore: ["link", "linkReference"] }
  );
}
function findUrl(_, protocol, domain2, path22, match) {
  if (!previous2(match)) {
    return false;
  }
  let prefix = "";
  if (/^w/i.test(protocol)) {
    domain2 = protocol + domain2;
    protocol = "";
    prefix = "http://";
  }
  if (unicodePunctuation(domain2.charCodeAt(0)) || !isCorrectDomain(domain2)) {
    return false;
  }
  const parts = splitUrl(domain2 + path22);
  const result = {
    type: "link",
    title: null,
    url: prefix + protocol + parts[0],
    children: [{ type: "text", value: protocol + parts[0], position: void 0 }],
    position: void 0
  };
  if (parts[1]) {
    return [result, { type: "text", value: parts[1], position: void 0 }];
  }
  return result;
}
function findEmail(_, atext, label) {
  if (/[\d\-_]$/.test(label)) {
    return false;
  }
  return {
    type: "link",
    title: null,
    url: "mailto:" + atext + "@" + label,
    children: [{ type: "text", value: atext + "@" + label, position: void 0 }],
    position: void 0
  };
}
function findMailto(_, atext, label) {
  if (/[\d\-_]$/.test(label)) {
    return false;
  }
  const value = "mailto:" + atext + "@" + label;
  return {
    type: "link",
    title: null,
    url: value,
    children: [{ type: "text", value, position: void 0 }],
    position: void 0
  };
}
function findXmpp(matchValue, atext, label, resource, match) {
  if (/[\d\-_]$/.test(label) || resource && (!/[A-Za-z]$/.test(resource) || match.input.charAt(match.index + matchValue.length) === "@")) {
    return false;
  }
  const value = "xmpp:" + atext + "@" + label + (resource || "");
  return {
    type: "link",
    title: null,
    url: value,
    children: [{ type: "text", value, position: void 0 }],
    position: void 0
  };
}
function isCorrectDomain(domain2) {
  const parts = domain2.split(".");
  if (parts.length < 2 || parts[parts.length - 1] && (/_/.test(parts[parts.length - 1]) || !/[\dA-Za-z]/.test(parts[parts.length - 1])) || parts[parts.length - 2] && (/_/.test(parts[parts.length - 2]) || !/[\dA-Za-z]/.test(parts[parts.length - 2]))) {
    return false;
  }
  return true;
}
function splitUrl(url) {
  let index2 = url.length;
  while (index2 > 0) {
    const code22 = url.charCodeAt(index2 - 1);
    if (code22 === 33 || code22 === 34 || code22 === 38 || code22 === 39 || code22 === 41 || code22 === 44 || code22 === 46 || code22 === 58 || code22 === 59 || code22 === 60 || code22 === 62 || code22 === 63 || code22 === 93 || code22 === 125) {
      index2--;
    } else {
      break;
    }
  }
  if (index2 === url.length) {
    return [url, void 0];
  }
  let trail2 = url.slice(index2);
  url = url.slice(0, index2);
  let closingParenIndex = trail2.indexOf(")");
  const openingParens = ccount(url, "(");
  let closingParens = ccount(url, ")");
  while (closingParenIndex !== -1 && openingParens > closingParens) {
    url += trail2.slice(0, closingParenIndex + 1);
    trail2 = trail2.slice(closingParenIndex + 1);
    closingParenIndex = trail2.indexOf(")");
    closingParens++;
  }
  return [url, trail2];
}
function previous2(match) {
  const code22 = match.input.charCodeAt(match.index - 1);
  return match.index === 0 || unicodeWhitespace(code22) || unicodePunctuation(code22);
}
footnoteReference.peek = footnoteReferencePeek;
function enterFootnoteCallString() {
  this.buffer();
}
function enterFootnoteCall(token2) {
  this.enter({ type: "footnoteReference", identifier: "", label: "" }, token2);
}
function enterFootnoteDefinitionLabelString() {
  this.buffer();
}
function enterFootnoteDefinition(token2) {
  this.enter(
    { type: "footnoteDefinition", identifier: "", label: "", children: [] },
    token2
  );
}
function exitFootnoteCallString(token2) {
  const label = this.resume();
  const node2 = this.stack[this.stack.length - 1];
  ok(node2.type === "footnoteReference");
  node2.identifier = normalizeIdentifier(
    this.sliceSerialize(token2)
  ).toLowerCase();
  node2.label = label;
}
function exitFootnoteCall(token2) {
  this.exit(token2);
}
function exitFootnoteDefinitionLabelString(token2) {
  const label = this.resume();
  const node2 = this.stack[this.stack.length - 1];
  ok(node2.type === "footnoteDefinition");
  node2.identifier = normalizeIdentifier(
    this.sliceSerialize(token2)
  ).toLowerCase();
  node2.label = label;
}
function exitFootnoteDefinition(token2) {
  this.exit(token2);
}
function footnoteReferencePeek() {
  return "[";
}
function footnoteReference(node2, _, state, info) {
  const tracker = state.createTracker(info);
  let value = tracker.move("[^");
  const exit3 = state.enter("footnoteReference");
  const subexit = state.enter("reference");
  value += tracker.move(
    state.safe(state.associationId(node2), { after: "]", before: value })
  );
  subexit();
  exit3();
  value += tracker.move("]");
  return value;
}
function gfmFootnoteFromMarkdown() {
  return {
    enter: {
      gfmFootnoteCallString: enterFootnoteCallString,
      gfmFootnoteCall: enterFootnoteCall,
      gfmFootnoteDefinitionLabelString: enterFootnoteDefinitionLabelString,
      gfmFootnoteDefinition: enterFootnoteDefinition
    },
    exit: {
      gfmFootnoteCallString: exitFootnoteCallString,
      gfmFootnoteCall: exitFootnoteCall,
      gfmFootnoteDefinitionLabelString: exitFootnoteDefinitionLabelString,
      gfmFootnoteDefinition: exitFootnoteDefinition
    }
  };
}
handleDelete.attention = attentionDelete;
handleDelete.peek = peekDelete;
function gfmStrikethroughFromMarkdown() {
  return {
    canContainEols: ["delete"],
    enter: { strikethrough: enterStrikethrough },
    exit: { strikethrough: exitStrikethrough }
  };
}
function enterStrikethrough(token2) {
  this.enter({ type: "delete", children: [], position: void 0 }, token2);
}
function exitStrikethrough(token2) {
  this.exit(token2);
}
function handleDelete(node2, _, state, info) {
  const tracker = state.createTracker(info);
  const sequence = state.stack.includes("strikethrough") ? "~" : "~~";
  const exit3 = state.enter("strikethrough");
  let value = tracker.move(sequence);
  value += state.containerPhrasing(node2, {
    ...tracker.current(),
    before: value,
    after: "~"
  });
  value += tracker.move(sequence);
  exit3();
  return value;
}
function attentionDelete() {
  return { construct: "strikethrough", markers: ["~"], sizes: [2, 1] };
}
function peekDelete() {
  return "~";
}
function gfmTableFromMarkdown() {
  return {
    enter: {
      table: enterTable,
      tableData: enterCell,
      tableHeader: enterCell,
      tableRow: enterRow
    },
    exit: {
      codeText: exitCodeText,
      table: exitTable,
      tableData: exit2,
      tableHeader: exit2,
      tableRow: exit2
    }
  };
}
function enterTable(token2) {
  const align = token2._align;
  ok(align, "expected `_align` on table");
  this.enter(
    {
      type: "table",
      align: align.map(function(d) {
        return d === "none" ? null : d;
      }),
      children: [],
      position: void 0
    },
    token2
  );
  this.data.inTable = true;
}
function exitTable(token2) {
  this.exit(token2);
  this.data.inTable = void 0;
}
function enterRow(token2) {
  this.enter({ type: "tableRow", children: [], position: void 0 }, token2);
}
function exit2(token2) {
  this.exit(token2);
}
function enterCell(token2) {
  this.enter({ type: "tableCell", children: [], position: void 0 }, token2);
}
function exitCodeText(token2) {
  let value = this.resume();
  if (this.data.inTable) {
    value = value.replace(/\\([\\|])/g, replace);
  }
  const node2 = this.stack[this.stack.length - 1];
  ok(node2.type === "inlineCode");
  node2.value = value;
  this.exit(token2);
}
function replace($0, $1) {
  return $1 === "|" ? $1 : $0;
}
function gfmTaskListItemFromMarkdown() {
  return {
    exit: {
      taskListCheckValueChecked: exitCheck,
      taskListCheckValueUnchecked: exitCheck,
      paragraph: exitParagraphWithTaskListItem
    }
  };
}
function exitCheck(token2) {
  const node2 = this.stack[this.stack.length - 2];
  ok(node2.type === "listItem");
  node2.checked = token2.type === "taskListCheckValueChecked";
}
function exitParagraphWithTaskListItem(token2) {
  const parent = this.stack[this.stack.length - 2];
  if (parent && parent.type === "listItem" && typeof parent.checked === "boolean") {
    const node2 = this.stack[this.stack.length - 1];
    ok(node2.type === "paragraph");
    const head = node2.children[0];
    if (head && head.type === "text") {
      const siblings = parent.children;
      let index2 = -1;
      let firstParagraph;
      while (++index2 < siblings.length) {
        const sibling = siblings[index2];
        if (sibling.type === "paragraph") {
          firstParagraph = sibling;
          break;
        }
      }
      if (firstParagraph === node2) {
        head.value = head.value.slice(1);
        if (head.value.length === 0) {
          node2.children.shift();
        } else if (node2.position && head.position && typeof head.position.start.offset === "number") {
          head.position.start.column++;
          head.position.start.offset++;
          node2.position.start = { ...head.position.start };
        }
      }
    }
  }
  this.exit(token2);
}
function gfmFromMarkdown() {
  return [
    gfmAutolinkLiteralFromMarkdown(),
    gfmFootnoteFromMarkdown(),
    gfmStrikethroughFromMarkdown(),
    gfmTableFromMarkdown(),
    gfmTaskListItemFromMarkdown()
  ];
}

// src/parse.js
var MDAST_EXTENSIONS = gfmFromMarkdown().map((ext) => ({ ...ext, transforms: [] }));
var EXTENSIONS = [gfm()];
var BLOCK_PARENTS = /* @__PURE__ */ new Set(["root", "blockquote", "list", "listItem", "footnoteDefinition"]);
var PREFIX = /* @__PURE__ */ new Set([" ", "	", ">"]);
var SPACE = /* @__PURE__ */ new Set([" ", "	"]);
function parse2(text5) {
  const tree = fromMarkdown(text5, { extensions: EXTENSIONS, mdastExtensions: MDAST_EXTENSIONS });
  const shift = text5.charCodeAt(0) === 65279 ? 1 : 0;
  const at = (point3) => (
    /** @type {number} */
    point3.offset + shift
  );
  const map = { text: text5, lineStarts: lineStartsOf(text5) };
  const fix = (node2, maxEnd, block) => {
    const p = (
      /** @type {import('unist').Position} */
      node2.position
    );
    const start = Math.min(at(p.start), maxEnd);
    let end = Math.max(start, Math.min(at(p.end), maxEnd));
    if (block) end = trimEnd(text5, start, end, node2.type === "blockquote" ? SPACE : PREFIX);
    const kids = "children" in node2 ? (
      /** @type {Node[]} */
      node2.children
    ) : [];
    const nextStarts = kids.map((k) => at(
      /** @type {import('unist').Position} */
      k.position.start
    ));
    node2.position = { start: pointAt(map, start), end: pointAt(map, end) };
    const blocks2 = BLOCK_PARENTS.has(node2.type);
    kids.forEach((child, i) => fix(child, i + 1 < kids.length ? Math.min(end, nextStarts[i + 1]) : end, blocks2));
  };
  crlfAfterBox(text5, tree, at);
  fix(tree, text5.length, false);
  if (shift) tree.position = { start: pointAt(map, 0), end: (
    /** @type {any} */
    tree.position.end
  ) };
  return tree;
}
function crlfAfterBox(text5, node2, at) {
  if (node2.type === "listItem" && typeof node2.checked === "boolean" && node2.children[0]?.type === "paragraph") {
    const para = node2.children[0];
    const head = para.children[0];
    const p = (
      /** @type {import('unist').Position} */
      head?.position
    );
    if (head?.type === "text" && head.value.startsWith("\n") && text5[at(p.start) - 1] === "\r") {
      head.value = head.value.slice(1);
      p.start = { ...p.start, offset: (
        /** @type {number} */
        p.start.offset + 1
      ) };
      if (head.value === "") para.children.shift();
      const first = para.children[0];
      if (first) para.position = { start: { .../** @type {import('unist').Position} */
      first.position.start }, end: (
        /** @type {import('unist').Position} */
        para.position.end
      ) };
    }
  }
  if ("children" in node2) for (const child of node2.children) crlfAfterBox(text5, child, at);
}
function trimEnd(text5, start, end, prefix) {
  for (; ; ) {
    let i = end;
    while (i > start && prefix.has(text5[i - 1])) i--;
    if (i === start || text5[i - 1] !== "\n" && text5[i - 1] !== "\r") return end;
    end = i - 1;
  }
}

// src/diagnostics.js
function distance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}
var NEAR = 2;
function suggest(name, candidates) {
  let best;
  let bestDistance = NEAR + 1;
  for (const c of candidates) {
    const d = distance(name, c);
    if (d < bestDistance) {
      best = c;
      bestDistance = d;
    }
  }
  return best;
}
function sortErrors(errors) {
  return errors.sort(
    (a, b) => a.range.start.offset - b.range.start.offset || a.range.end.offset - b.range.end.offset || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0) || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)
  );
}

// src/read.js
var FAIL = /* @__PURE__ */ Symbol("fail");
var ABSENT = /* @__PURE__ */ Symbol("absent");
var startOf = (n) => (
  /** @type {number} */
  n.position?.start.offset
);
var endOf = (n) => (
  /** @type {number} */
  n.position?.end.offset
);
var Context = class {
  /**
   * @param {import('./source.js').Source} source
   * @param {{ file?: string }} opts
   */
  constructor(source, opts) {
    this.source = source;
    this.text = source.text;
    this.file = opts.file;
    this.errors = [];
    this.regions = [];
    this.links = [];
    this.corruptRuns = runs(source.issues.map((i) => i.offset));
    this.suspicious = new Map(source.suspicious.map((s) => [s.offset, s.codePoint]));
  }
  /** @param {number} offset */
  point(offset) {
    return pointAt(this.source, offset);
  }
  /**
   * @param {string} code
   * @param {string} path
   * @param {number} start
   * @param {number} end
   * @param {string} message
   * @param {ErrorExtra} [extra]
   */
  error(code4, path3, start, end, message, extra = {}) {
    const err = { code: code4, range: { start: this.point(start), end: this.point(end) }, path: path3, message };
    if (this.file !== void 0) err.file = this.file;
    if (extra.expected !== void 0) err.expected = extra.expected;
    if (extra.found !== void 0) err.found = extra.found;
    if (extra.fix) {
      const f = extra.fix;
      err.fix = { range: { start: this.point(f.start ?? start), end: this.point(f.end ?? end) }, replacement: f.replacement };
    }
    this.errors.push(err);
  }
  /**
   * @param {Region | undefined} parent
   * @param {string} path
   * @param {number} start
   * @param {number} end
   * @param {boolean} [free]
   * @returns {Region}
   */
  region(parent, path3, start, end, free = false) {
    const r = { path: path3, start, end, free, swallowed: false, parent };
    this.regions.push(r);
    return r;
  }
  /** An unclosed fence or comment ate the rest of `region` and of every region around it. @param {Region} region */
  swallow(region2) {
    let r = region2;
    for (; r; r = r.parent) r.swallowed = true;
  }
  /** The range holds a U+FFFD; the M-35 error is raised once for the whole file, so the caller just stops. */
  corrupt(start, end) {
    return this.corruptRuns.some(([s, e]) => s < end && e > start);
  }
  /** @param {number} start @param {number} end */
  slice(start, end) {
    return this.text.slice(start, end);
  }
  /** The file's dominant line ending, for fixes that insert lines (M-02). */
  get eol() {
    return this.source.eol;
  }
};
function runs(offsets) {
  const out = [];
  for (const o of offsets) {
    const last = out[out.length - 1];
    if (last && last[1] === o) last[1] = o + 1;
    else out.push([o, o + 1]);
  }
  return out;
}
var SPACE_LIKE = (cp) => cp === 160 || cp >= 8192 && cp <= 8202 || cp === 8239 || cp === 8287 || cp === 12288;
function reportSuspicious(ctx, path3, start, end) {
  let n = 0;
  for (let o = start; o < end; o++) {
    const cp = ctx.suspicious.get(o);
    if (cp === void 0) continue;
    n++;
    const hex = cp.toString(16).toUpperCase().padStart(4, "0");
    const space = SPACE_LIKE(cp);
    ctx.error("suspicious-char", path3, o, o + 1, `U+${hex} looks like ${space ? "a space" : "nothing"} but does not match`, {
      found: `U+${hex}`,
      fix: { replacement: space ? " " : "" }
    });
  }
  return n;
}
function normalizeName(s) {
  let out = "";
  for (const ch of s) {
    const cp = (
      /** @type {number} */
      ch.codePointAt(0)
    );
    if (SPACE_LIKE(cp)) out += " ";
    else if (!isInvisible(cp)) out += ch;
  }
  return out.trim();
}
function isInvisible(cp) {
  return cp === 173 || cp === 6158 || cp >= 8203 && cp <= 8207 || cp >= 8232 && cp <= 8238 || cp >= 8288 && cp <= 8303 || cp === 65279;
}
function plainOf(nodes) {
  let out = "";
  for (const n of nodes) {
    if (n.type === "text" || n.type === "inlineCode") out += n.value;
    else if (n.type === "break") out += "\n";
    else if (n.type === "image" || n.type === "imageReference") out += n.alt ?? "";
    else if ("children" in n) out += plainOf(n.children);
  }
  return out.replace(/\r\n?/g, "\n");
}
function inlineMd(ctx, start, end) {
  return ctx.slice(start, end).replace(/\r\n?/g, "\n").replace(/\n[ \t]+/g, "\n");
}
function blockMd(ctx, start, end) {
  return ctx.slice(start, end).replace(/\r\n?/g, "\n");
}
function dropLeading(ctx, part, n) {
  const start = startOf(part) + n;
  return { type: "text", value: part.value.slice(n), position: { start: ctx.point(start), end: ctx.point(endOf(part)) } };
}
function afterSpace(ctx, rest, at, end) {
  const first = rest[0];
  if (!first) return { span: { parts: [], start: at, end: Math.max(at, end) }, gap: null };
  if (first.type !== "text") return { span: { parts: rest, start: at, end }, gap: [at, at] };
  const s = startOf(first);
  let k = 0;
  while (k < first.value.length && first.value[k] === " " && ctx.text[s + k] === " ") k++;
  const parts = k === first.value.length ? rest.slice(1) : k > 0 ? [dropLeading(ctx, first, k), ...rest.slice(1)] : rest;
  if (parts.length === 0) return { span: { parts, start: s + k, end: Math.max(s + k, end) }, gap: null };
  return { span: { parts, start: startOf(parts[0]), end }, gap: k === 1 ? null : [s, s + k] };
}
function reportSpacing(ctx, path3, gap, after) {
  const [s, e] = gap;
  ctx.error("spacing", path3, s, e, `${after} must be followed by exactly one space`, {
    expected: "one space",
    found: e === s ? "no space" : `${e - s} spaces`,
    fix: { replacement: " " }
  });
}
function reportInlineComments(ctx, span, path3) {
  let found = false;
  for (const p of span.parts) {
    if (p.type === "html" && p.value.startsWith("<!--")) {
      found = true;
      ctx.error("inline-comment", path3, startOf(p), endOf(p), "a comment inside a value is not allowed; put it on a line of its own");
    }
  }
  return found;
}
function spanOf(node2) {
  const kids = node2.children;
  if (kids.length === 0) return { parts: [], start: endOf(node2), end: endOf(node2) };
  return { parts: kids, start: startOf(kids[0]), end: endOf(kids[kids.length - 1]) };
}
function commentKind(ctx, node2) {
  if (node2.type !== "html") return null;
  const s = startOf(node2);
  const src = ctx.slice(s, endOf(node2));
  if (!src.startsWith("<!--")) return null;
  let close;
  if (src.startsWith("<!-->")) close = 5;
  else if (src.startsWith("<!--->")) close = 6;
  else {
    const i = src.indexOf("-->", 4);
    if (i < 0) return { kind: "unclosed" };
    close = i + 3;
  }
  return src.slice(close).trim() === "" ? { kind: "closed" } : { kind: "trailing", at: s + close };
}
var FENCE_OPEN = /^[ \t]*(`{3,}|~{3,})/;
var FENCE_CLOSE = /^[ \t>]*(`{3,}|~{3,})[ \t]*$/;
function fenceKind(ctx, node2) {
  const lines = ctx.slice(startOf(node2), endOf(node2)).split(/\r\n|\r|\n/);
  const open2 = FENCE_OPEN.exec(lines[0]);
  if (!open2) return "indented";
  if (lines.length < 2) return "unclosed";
  const close = FENCE_CLOSE.exec(lines[lines.length - 1]);
  return close && close[1][0] === open2[1][0] && close[1].length >= open2[1].length ? "closed" : "unclosed";
}
var Ledger = class {
  /**
   * @param {Context} ctx
   * @param {Region} region
   */
  constructor(ctx, region2) {
    this.ctx = ctx;
    this.region = region2;
    this.taken = /* @__PURE__ */ new Set();
  }
  /** @param {Node} node */
  take(node2) {
    this.taken.add(node2);
  }
  /**
   * Handles the blocks every structured region treats alike, and returns the others in order. Clean comments are
   * taken with no value; a comment with trailing text, an unclosed comment or fence and an indented code block are
   * reported. `codeLang` is set when the region expects a code block: an indented one then gets a fix (M-26).
   * @param {readonly Node[]} nodes
   * @param {{ codeLang?: string | null }} [opts]
   * @returns {Block[]}
   */
  sift(nodes, opts = {}) {
    const ctx = this.ctx;
    const path3 = this.region.path;
    const out = [];
    for (const node2 of nodes) {
      const c = commentKind(ctx, node2);
      if (c) {
        this.take(node2);
        if (c.kind === "trailing") {
          ctx.error("comment-trailing-text", path3, c.at, endOf(node2), 'text after "-->" is part of the comment, so it is not read', {
            expected: 'nothing after "-->" on its line'
          });
        } else if (c.kind === "unclosed") {
          ctx.error("unclosed-comment", path3, startOf(node2), endOf(node2), "this comment is never closed, so it hides the rest of the document", {
            expected: "-->"
          });
          ctx.swallow(this.region);
        }
        continue;
      }
      if (node2.type === "code") {
        const k = fenceKind(ctx, node2);
        if (k === "unclosed") {
          this.take(node2);
          ctx.error("unclosed-fence", path3, startOf(node2), endOf(node2), "this code fence is never closed, so it swallows the rest of the document");
          ctx.swallow(this.region);
          continue;
        }
        if (k === "indented") {
          this.take(node2);
          const lang = opts.codeLang;
          const eol = ctx.eol;
          ctx.error("indented-code", path3, startOf(node2), endOf(node2), "indented code blocks are not read; use a fenced block", {
            expected: "a fenced code block",
            ...lang !== void 0 && { fix: { replacement: "```" + (lang ?? "") + eol + node2.value.replace(/\n/g, eol) + eol + "```" } }
          });
          continue;
        }
      }
      out.push(
        /** @type {Block} */
        node2
      );
    }
    return out;
  }
  /** @param {Node} node */
  unexpected(node2) {
    this.take(node2);
    const what = describeNode(node2);
    this.ctx.error("unexpected-node", this.region.path, startOf(node2), endOf(node2), `${what} has no place here`, { found: what });
  }
  /** Reports every node not taken. @param {readonly Node[]} nodes */
  close(nodes) {
    for (const n of nodes) if (!this.taken.has(n)) this.unexpected(n);
  }
};
function describeNode(node2) {
  switch (node2.type) {
    case "heading":
      return `a level ${node2.depth} heading`;
    case "paragraph":
      return "a paragraph";
    case "list":
      return node2.ordered ? "a numbered list" : "a bullet list";
    case "code":
      return "a code block";
    case "blockquote":
      return "a blockquote";
    case "html":
      return "raw HTML";
    case "definition":
      return "a link reference definition";
    case "footnoteDefinition":
      return "a footnote definition";
    case "thematicBreak":
      return "a thematic break";
    case "table":
      return "a table";
    default:
      return `a ${node2.type} node`;
  }
}
var join = (parent, key) => parent === "" ? key : `${parent}.${key}`;
var item = (parent, id) => `${parent}[${id}]`;
function read(input, schema, opts = {}) {
  return readWithRegions(input, schema, opts).result;
}
function readWithRegions(input, schema, opts = {}) {
  if (!schema || schema.kind !== "doc") throw new TypeError("read: the schema must be a doc()");
  const source = decode(input);
  const ctx = new Context(source, opts);
  const tree = parse2(source.text);
  const root = ctx.region(void 0, "", 0, source.text.length);
  const value = schema.readDoc(ctx, tree, root);
  for (const [s, e] of ctx.corruptRuns) {
    const n = e - s;
    ctx.error("invalid-utf8", pathAt(ctx, s), s, e, `${n === 1 ? "a replacement character" : `${n} replacement characters`} (U+FFFD): the file's bytes were not valid UTF-8 here, or the text was already damaged`, {
      found: "U+FFFD"
    });
  }
  return { result: { value, errors: sortErrors(ctx.errors) }, regions: ctx.regions, source, tree, ctx };
}
function check(input, schema, opts = {}) {
  return read(input, schema, opts).errors;
}
function pathAt(ctx, offset) {
  let best = ctx.regions[0];
  for (const r of ctx.regions) {
    if (r.start <= offset && offset < r.end && r.end - r.start <= best.end - best.start) best = r;
  }
  return best.path;
}

// src/schema/core.js
function make(kind, props) {
  const node2 = (
    /** @type {Schema & T} */
    { kind, isOptional: false, allowsNone: false, ...props }
  );
  node2.optional = () => make(kind, { ...props, ...flags(node2), isOptional: true });
  node2.none = () => make(kind, { ...props, ...flags(node2), allowsNone: true });
  return node2;
}
var flags = (s) => ({ isOptional: s.isOptional, allowsNone: s.allowsNone });
function expectSchema(s, where) {
  if (!s || typeof s !== "object" || typeof /** @type {any} */
  s.kind !== "string") {
    throw new TypeError(`${where}: expected a schema built with a combinator`);
  }
  return (
    /** @type {Schema} */
    s
  );
}
function expectPattern(p, where) {
  if (p === void 0) return void 0;
  if (!(p instanceof RegExp)) throw new TypeError(`${where}: pattern must be a RegExp`);
  return p;
}
function matchesWhole(pattern, value) {
  const re = new RegExp(pattern.source, pattern.flags.replace(/[gy]/g, ""));
  const m = re.exec(value);
  return m !== null && m.index === 0 && m[0].length === value.length;
}

// src/schema/values.js
function checkCode(ctx, schema, code4, path3) {
  const s = startOf(code4);
  const e = endOf(code4);
  ctx.region(void 0, path3, s, e).kind = "token";
  if (ctx.corrupt(s, e)) return FAIL;
  if (reportSuspicious(ctx, path3, s, e) > 0) return FAIL;
  const value = code4.value.replace(/\r\n?/g, "\n");
  if (value.trim() === "") {
    ctx.error("empty-token", path3, s, e, "the code span holds nothing", { expected: "a value inside the backticks" });
    return FAIL;
  }
  if (schema.pattern && !matchesWhole(schema.pattern, value)) {
    ctx.error("pattern-mismatch", path3, s, e, `\`${value}\` does not match ${schema.pattern}`, {
      expected: String(schema.pattern),
      found: value
    });
    return FAIL;
  }
  if (schema.values && !schema.values.includes(value)) {
    const near = suggest(value, schema.values);
    ctx.error("invalid-choice", path3, s, e, `\`${value}\` is not one of ${schema.values.map((v) => `\`${v}\``).join(", ")}${near ? `. Did you mean \`${near}\`?` : ""}`, {
      expected: schema.values.join(" | "),
      found: value,
      ...near && { fix: { replacement: "`" + near + "`" } }
    });
    return FAIL;
  }
  if (LINKS.has(schema.kind)) ctx.links.push({ schema, value, start: s, end: e, path: path3 });
  return value;
}
var LINKS = /* @__PURE__ */ new Set(["path", "paths", "ref", "refs"]);
function missingToken(ctx, span, path3) {
  const src = ctx.slice(span.start, span.end);
  const word = span.parts.length === 1 && span.parts[0].type === "text" && /^[^\s`]+$/.test(src);
  ctx.error("missing-token", path3, span.start, span.end, "expected a value in backticks", {
    expected: "`value`",
    found: src,
    ...word && { fix: { replacement: "`" + src + "`" } }
  });
  return FAIL;
}
function readToken(ctx, span, path3) {
  const code4 = (
    /** @type {InlineCode | undefined} */
    span.parts.find((p) => p.type === "inlineCode")
  );
  if (!code4) return missingToken(ctx, span, path3);
  let extra = false;
  if (startOf(code4) > span.start) {
    ctx.error("token-extra", path3, span.start, startOf(code4), "text before the code span is not part of the value");
    extra = true;
  }
  if (endOf(code4) < span.end) {
    ctx.error("token-extra", path3, endOf(code4), span.end, "text after the code span is not part of the value");
    extra = true;
  }
  return extra ? FAIL : checkCode(ctx, this, code4, path3);
}
var tokenProps = { tokenLike: true, readSpan: readToken };
function token(opts = {}) {
  return make("token", { ...tokenProps, pattern: expectPattern(opts.pattern, "token"), example: opts.example });
}
function oneOf(values) {
  if (!Array.isArray(values) || values.length === 0 || !values.every((v) => typeof v === "string" && v !== "")) {
    throw new TypeError("oneOf: expected a non-empty array of strings");
  }
  return make("oneOf", { ...tokenProps, values: [...values] });
}
function command(opts = {}) {
  return make("command", { ...tokenProps, example: opts.example });
}
function expectRelativeTo(r, where) {
  if (r === void 0) return "root";
  if (r !== "root" && r !== "file") throw new TypeError(`${where}: relativeTo must be "root" or "file"`);
  return r;
}
function path2(opts = {}) {
  return make("path", { ...tokenProps, exists: opts.exists === true, relativeTo: expectRelativeTo(opts.relativeTo, "path"), example: opts.example });
}
function target(docKind, opts, where) {
  if (typeof docKind !== "string" || docKind === "") throw new TypeError(`${where}: expected a document kind`);
  if (opts.field !== void 0 && (typeof opts.field !== "string" || opts.field === "")) throw new TypeError(`${where}: field must be a schema path`);
  const scope = opts.scope ?? "project";
  if (scope !== "project" && scope !== "directory") throw new TypeError(`${where}: scope must be "project" or "directory"`);
  return { docKind, field: opts.field, scope };
}
function ref(docKind, opts = {}) {
  return make("ref", { ...tokenProps, ...target(docKind, opts, "ref"), example: opts.example });
}
function readTokens(ctx, span, path3) {
  const parts = span.parts;
  const codeAt = parts.flatMap((p, i) => p.type === "inlineCode" ? [i] : []);
  if (codeAt.length === 0) return missingToken(ctx, span, path3);
  let ok3 = true;
  const first = codeAt[0];
  if (first > 0) {
    ctx.error("token-extra", path3, span.start, startOf(parts[first]), "text before the first code span is not part of the value");
    ok3 = false;
  }
  for (let k = 1; k < codeAt.length; k++) {
    const between = parts.slice(codeAt[k - 1] + 1, codeAt[k]);
    const sep = between.length === 1 && between[0].type === "text" ? between[0].value.replace(/\r\n?/g, "\n") : null;
    if (sep !== ", " && sep !== ",\n") {
      const s = endOf(parts[codeAt[k - 1]]);
      const e = startOf(parts[codeAt[k]]);
      ctx.error("token-separator", path3, s, e, 'tokens are separated by ", "', {
        expected: ", ",
        found: ctx.slice(s, e),
        fix: { replacement: ", " }
      });
      ok3 = false;
    }
  }
  const last = codeAt[codeAt.length - 1];
  if (last < parts.length - 1) {
    const s = endOf(parts[last]);
    const tail = parts.slice(last + 1);
    if (tail.length === 1 && tail[0].type === "text" && /^,\s*$/.test(tail[0].value)) {
      ctx.error("token-separator", path3, s, span.end, "the list ends with a separator", { found: ",", fix: { replacement: "" } });
    } else {
      ctx.error("token-extra", path3, s, span.end, "text after the last code span is not part of the value");
    }
    ok3 = false;
  }
  const values = [];
  for (const i of codeAt) {
    const v = checkCode(
      ctx,
      this,
      /** @type {InlineCode} */
      parts[i],
      path3
    );
    if (v === FAIL) ok3 = false;
    else values.push(v);
  }
  if (!ok3) return FAIL;
  const { min, max } = this;
  if (min !== void 0 && values.length < min || max !== void 0 && values.length > max) {
    ctx.error("item-count", path3, span.start, span.end, countMessage(values.length, min, max, "token"), {
      expected: countRange(min, max),
      found: String(values.length)
    });
    return FAIL;
  }
  return values;
}
function countMessage(n, min, max, noun) {
  return `${n} ${n === 1 ? noun : noun.endsWith("y") ? noun.slice(0, -1) + "ies" : noun + "s"}; expected ${countRange(min, max)}`;
}
function countRange(min, max) {
  if (min !== void 0 && max !== void 0) return min === max ? `exactly ${min}` : `${min} to ${max}`;
  return min !== void 0 ? `at least ${min}` : `at most ${max}`;
}
function expectCount(n, where) {
  if (n !== void 0 && !(Number.isInteger(n) && /** @type {number} */
  n >= 0)) {
    throw new TypeError(`${where}: counts must be non-negative integers`);
  }
  return (
    /** @type {number | undefined} */
    n
  );
}
function tokens(opts = {}) {
  return make("tokens", {
    readSpan: readTokens,
    min: expectCount(opts.min, "tokens"),
    max: expectCount(opts.max, "tokens"),
    pattern: expectPattern(opts.pattern, "tokens"),
    example: opts.example
  });
}
function paths(opts = {}) {
  return make("paths", {
    readSpan: readTokens,
    min: expectCount(opts.min, "paths"),
    max: expectCount(opts.max, "paths"),
    exists: opts.exists === true,
    relativeTo: expectRelativeTo(opts.relativeTo, "paths"),
    example: opts.example
  });
}
function refs(docKind, opts = {}) {
  return make("refs", {
    readSpan: readTokens,
    ...target(docKind, opts, "refs"),
    min: expectCount(opts.min, "refs"),
    max: expectCount(opts.max, "refs"),
    example: opts.example
  });
}
function readText(ctx, span, path3) {
  ctx.region(void 0, path3, span.start, span.end);
  const md = inlineMd(ctx, span.start, span.end);
  const plain = plainOf(span.parts);
  if (this.pattern && !matchesWhole(this.pattern, plain)) {
    ctx.error("pattern-mismatch", path3, span.start, span.end, `"${plain}" does not match ${this.pattern}`, {
      expected: String(this.pattern),
      found: plain
    });
    return FAIL;
  }
  return { md, plain };
}
function text4(opts = {}) {
  return make("text", { readSpan: readText, readRegion: readTextRegion, pattern: expectPattern(opts.pattern, "text"), example: opts.example });
}
function readTextRegion(ctx, nodes, region2) {
  const before = ctx.errors.length;
  const led = new Ledger(ctx, region2);
  const rest = led.sift(nodes);
  const first = rest[0];
  if (!first) return ctx.errors.length === before ? ABSENT : FAIL;
  led.close(rest.slice(1));
  if (first.type !== "paragraph") {
    led.unexpected(first);
    return FAIL;
  }
  const span = spanOf(first);
  if (reportInlineComments(ctx, span, region2.path)) return FAIL;
  return this.readSpan(ctx, span, region2.path);
}
function readInline(ctx, span, path3, opts = {}) {
  const value = {};
  let parts = span.parts;
  let at = span.start;
  const entries = (
    /** @type {[string, any][]} */
    Object.entries(this.parts)
  );
  const partPath = opts.partPath ?? ((key) => join(path3, key));
  for (let k = 0; k < entries.length; k++) {
    const [key, sub] = entries[k];
    const rest = { parts, start: at, end: span.end };
    if (parts.length === 0) {
      if (sub.isOptional) continue;
      ctx.error("empty-value", partPath(key), at, span.end, `"${key}" is missing`, { expected: key });
      return FAIL;
    }
    if (!sub.tokenLike) {
      const v2 = sub.readSpan(ctx, rest, partPath(key));
      if (v2 === FAIL) return FAIL;
      value[key] = v2;
      break;
    }
    const code4 = parts[0];
    if (code4.type !== "inlineCode") return opts.onMissingToken ? opts.onMissingToken(rest) : missingToken(ctx, rest, partPath(key));
    const v = checkCode(ctx, sub, code4, partPath(key));
    if (v === FAIL) return FAIL;
    value[key] = v;
    const next = afterSpace(ctx, parts.slice(1), endOf(code4), span.end);
    if (next.span.parts.length > 0 && k === entries.length - 1) {
      ctx.error("token-extra", partPath(key), endOf(code4), span.end, "text after the code span is not part of the value");
      return FAIL;
    }
    if (next.gap) {
      reportSpacing(ctx, partPath(key), next.gap, "a token");
      return FAIL;
    }
    parts = next.span.parts;
    at = next.span.start;
  }
  return value;
}
function inlineParts(parts, where) {
  if (!parts || typeof parts !== "object" || Object.keys(parts).length === 0) {
    throw new TypeError(`${where}: expected an object of parts`);
  }
  const entries = Object.entries(parts).map(([k, s]) => (
    /** @type {[string, any]} */
    [k, expectSchema(s, `${where}.${k}`)]
  ));
  entries.forEach(([k, s], i) => {
    if (!s.readSpan) throw new TypeError(`${where}.${k}: expected an inline combinator`);
    if (!s.tokenLike && i !== entries.length - 1) throw new TypeError(`${where}.${k}: only the last part may be a text`);
  });
  return Object.fromEntries(entries);
}
function inline(parts) {
  return make("inline", { parts: inlineParts(parts, "inline"), readSpan: readInline });
}

// src/card.js
var code2 = (v) => "`" + v + "`";
var relative = (s) => `relative to ${s.relativeTo === "file" ? "this file's directory" : "the project root"}`;
function counted(s) {
  return s.min === void 0 && s.max === void 0 ? "" : ` (${countRange(s.min, s.max)})`;
}
function describeValue(s) {
  const pattern = s.pattern ? ` matching ${s.pattern}` : "";
  switch (s.kind) {
    case "token":
      return `a value in backticks${pattern}`;
    case "oneOf":
      return `one of ${s.values.map(code2).join(", ")}, in backticks`;
    case "command":
      return "a shell command in backticks";
    case "path":
      return `a file path in backticks, ${relative(s)}`;
    case "ref":
      return `the id of a ${s.docKind} entry, in backticks`;
    case "tokens":
      return `values in backticks${pattern}, separated by ", "${counted(s)}`;
    case "paths":
      return `file paths in backticks, ${relative(s)}, separated by ", "${counted(s)}`;
    case "refs":
      return `ids of ${s.docKind} entries in backticks, separated by ", "${counted(s)}`;
    case "text":
      return s.pattern ? `text${pattern}` : "text";
    default:
      return Object.values(s.parts).map(describeValue).join(", then ");
  }
}
function fieldLines(f, ind) {
  return Object.entries(f.fields).map(
    ([label, sub]) => `${ind}- ${code2(`**${label}:**`)} then ${describeValue(sub)}${sub.allowsNone ? ", or \u2014 when there is none" : ""}${sub.isOptional ? " (optional)" : ""}.`
  );
}
function region(s, ind) {
  switch (s.kind) {
    case "prose":
      return ["free Markdown."];
    case "text":
      return [`one paragraph of ${describeValue(s)}.`];
    case "fields":
      return ["a bullet list of fields, one per line, in this order:", ...fieldLines(s, ind)];
    case "list":
      return [`a bullet list${counted(s)}; each item is ${describeValue(s.item)}.`];
    case "checklist":
      return [
        `a task list${counted(s)}; each task is "- [ ] " ("- [x] " when done), then ${describeValue(s.item)}.`,
        ...s.fields ? [`${ind}- Under each task, indented by two spaces${s.fields.isOptional ? " (optional)" : ""}: a bullet list of fields, in this order:`, ...fieldLines(s.fields, ind + "  ")] : []
      ];
    case "steps":
      return [`paragraphs, one per step, each starting with one of ${s.keywords.map((k) => `**${k}**`).join(", ")}, then text.`];
    case "table":
      return [
        `a table with exactly these columns: | ${Object.keys(s.columns).join(" | ")} |. One row per item:`,
        ...Object.entries(s.columns).map(([col, c]) => `${ind}- ${col}: ${describeValue(c)}${c.isOptional ? " (may be empty)" : ""}.`)
      ];
    case "code":
      return [`one fenced code block${s.lang ? ` with the language ${code2(s.lang)}` : ""}.`];
    default:
      return [`entries${counted(s)}, each:`, ...sectionLines(s.section, ind)];
  }
}
function sectionLines(sec, ind) {
  const out = [`${ind}- A ${code2("#".repeat(sec.heading.depth))} heading: ${describeValue(sec.heading.inline)}.`];
  if (sec.fields) {
    out.push(`${ind}- Then${sec.fields.isOptional ? " (optional)" : ""} a bullet list of fields, in this order:`, ...fieldLines(sec.fields, ind + "  "));
  }
  if (sec.body) {
    const [head, ...more] = region(sec.body, ind + "  ");
    out.push(`${ind}- Then${sec.body.isOptional ? " (optional)" : ""}: ${head}`, ...more);
  }
  return out;
}
function describeRegion(s) {
  return region(s, "").map((l) => l.trim().replace(/^- /, "")).join(" ");
}
function describe(schema) {
  const out = [`- The first line is the title: ${code2("# ")} then ${describeValue(schema.title)}.`];
  const part = (label, s) => {
    const [head, ...more] = region(s, "  ");
    out.push(`- ${label}${s.isOptional ? " (optional)" : ""}: ${head}`, ...more);
  };
  if (schema.intro) part("Then the intro", schema.intro);
  if (schema.sections) {
    out.push("- Then these sections, in this order, with exactly these titles:");
    for (const [name, sub] of schema.sections.entries) {
      const [head, ...more] = region(sub, "    ");
      out.push(`  - ${code2("## " + name)}${sub.isOptional ? " (optional)" : ""}: ${head}`, ...more);
    }
  }
  if (schema.body) part("Then", schema.body);
  return out.join("\n");
}
function allowsNone(s) {
  if (!s || typeof s !== "object") return false;
  return s.allowsNone === true || Object.values(s).some(allowsNone);
}
function card(schema, opts = {}) {
  const doc2 = example(schema);
  let n = 3;
  for (const m of doc2.matchAll(/`+/g)) n = Math.max(n, m[0].length + 1);
  const fence = "`".repeat(n);
  const rules = [
    '- Write ids, choices, paths, commands and references in backticks, as in `AC-01`. Separate several with ", ".',
    '- Write a field as a list item "- **Label:** value": the label in bold with the colon inside, then one space.',
    "- A heading with an id starts with the id in backticks, then one space and the title.",
    "- Put one blank line between blocks. An HTML comment on a line of its own is ignored.",
    "- When you edit a document, change only what you were asked to change, and copy every other line as it is.",
    ...allowsNone(schema) ? ["- Where a field allows none, write \u2014 (an em dash) as its whole value."] : []
  ];
  return [
    `# Format${opts.name ? `: ${opts.name}` : ""}`,
    'Write the document in plain GitHub Markdown with this structure. Only the parts marked "free Markdown" may hold anything else.',
    "## Structure",
    describe(schema),
    "## Rules",
    rules.join("\n"),
    "## Example",
    `${fence}markdown
${doc2}${fence}`
  ].join("\n\n") + "\n";
}

// src/print.js
var DocumentError = class extends Error {
  /**
   * @param {string} message
   * @param {import('./diagnostics.js').TmdError[]} errors
   */
  constructor(message, errors) {
    super(message);
    this.name = "DocumentError";
    this.errors = errors;
  }
};
function sameValue(got, want) {
  if (typeof want === "string" && isObject(got) && typeof got.md === "string") return got.md === want;
  if (Array.isArray(want)) return Array.isArray(got) && got.length === want.length && want.every((w, i) => sameValue(got[i], w));
  if (isObject(want)) {
    if (!isObject(got)) return false;
    const keys = Object.keys(want).filter((k) => want[k] !== void 0);
    return keys.length === Object.keys(got).length && keys.every((k) => k in got && sameValue(got[k], want[k]));
  }
  return got === want;
}
var isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
function pick(v, keys) {
  const out = {};
  for (const k of keys) if (v?.[k] !== void 0) out[k] = v[k];
  return out;
}
function tokenMd(v, cell = false) {
  if (typeof v !== "string") throw new TypeError(`expected a token value (a string), got ${JSON.stringify(v)}`);
  const runs2 = new Set((v.match(/`+/g) ?? []).map((r) => r.length));
  let n = 1;
  while (runs2.has(n)) n++;
  const fence = "`".repeat(n);
  const pad = /^`|`$/.test(v) || v.startsWith(" ") && v.endsWith(" ") && v.trim() !== "" ? " " : "";
  return fence + pad + (cell ? v.replaceAll("|", "\\|") : v) + pad + fence;
}
function textMd(v) {
  if (typeof v === "string") return v;
  if (isObject(v) && typeof v.md === "string") return v.md;
  throw new TypeError(`expected Markdown (a string or { md }), got ${JSON.stringify(v)}`);
}
var indent2 = (s, ind) => ind === "" ? s : s.replace(/\n/g, "\n" + ind);
function spanMd(schema, v, ind, cell = false) {
  switch (schema.kind) {
    case "tokens":
    case "paths":
    case "refs":
      if (!Array.isArray(v)) throw new TypeError(`expected a list of tokens, got ${JSON.stringify(v)}`);
      return v.map((t) => tokenMd(t, cell)).join(", ");
    case "text":
      return indent2(textMd(v), ind);
    case "inline":
      return Object.entries(schema.parts).filter(([k]) => v?.[k] !== void 0).map(([k, s]) => spanMd(s, v[k], ind, cell)).join(" ");
    default:
      return tokenMd(v, cell);
  }
}
var fieldValueMd = (schema, v, ind) => v === null ? "\u2014" : spanMd(schema, v, ind);
function fieldsMd(schema, v, ind) {
  const lines = [];
  for (const [label, sub] of Object.entries(schema.fields)) {
    if (v[label] !== void 0) lines.push(`- **${label}:** ${fieldValueMd(sub, v[label], ind + "  ")}`);
  }
  return lines.join("\n" + ind);
}
function taskMd(schema, t, ind) {
  let s = `- [${t.done ? "x" : " "}] ` + spanMd(schema.item, pick(t, Object.keys(schema.item.parts)), ind + "  ");
  if (schema.fields) {
    const f = pick(t, Object.keys(schema.fields.fields));
    if (Object.keys(f).length > 0) s += "\n" + ind + "  " + fieldsMd(schema.fields, f, ind + "  ");
  }
  return s;
}
var stepMd = (kw, t) => `**${kw}** ${textMd(t)}`;
var ALIGN = { left: ":---", right: "---:", center: ":---:", none: "---" };
var rowLine = (cells) => "| " + cells.join(" | ") + " |";
function rowMd(schema, row) {
  return rowLine(Object.entries(schema.columns).map(([col, sub]) => row[col] === void 0 ? "" : spanMd(sub, row[col], "", true)));
}
function tableMd(schema, rows, align = []) {
  const cols = Object.keys(schema.columns);
  const delim = cols.map((_, i) => ALIGN[
    /** @type {keyof typeof ALIGN} */
    align[i] ?? "none"
  ]);
  return [rowLine(cols), rowLine(delim), ...rows.map((r) => rowMd(schema, r))].join("\n");
}
function codeMd(v) {
  if (!isObject(v) || typeof v.code !== "string") throw new TypeError(`expected { lang, code }, got ${JSON.stringify(v)}`);
  let n = 3;
  for (const m of v.code.matchAll(/`+/g)) n = Math.max(n, m[0].length + 1);
  const fence = "`".repeat(n);
  return fence + (v.lang ?? "") + "\n" + (v.code === "" ? "" : v.code + "\n") + fence;
}
function entryMd(sec, v) {
  const head = pick(v, Object.keys(sec.heading.inline.parts));
  const out = ["#".repeat(sec.heading.depth) + " " + spanMd(sec.heading.inline, head, "")];
  if (sec.fields) {
    const f = pick(v, Object.keys(sec.fields.fields));
    if (Object.keys(f).length > 0) out.push(fieldsMd(sec.fields, f, ""));
  }
  if (sec.body && v.body !== void 0) out.push(regionMd(sec.body, v.body));
  return blocks(out);
}
function regionMd(schema, v) {
  switch (schema.kind) {
    case "prose":
    case "text":
      return textMd(v);
    case "fields":
      return fieldsMd(schema, v, "");
    case "list":
      return list2(v).map((x) => "- " + spanMd(schema.item, x, "  ")).join("\n");
    case "checklist":
      return list2(v).map((t) => taskMd(schema, t, "")).join("\n");
    case "steps":
      return list2(v).map(([kw, t]) => stepMd(kw, t)).join("\n\n");
    case "table":
      return tableMd(schema, list2(v));
    case "code":
      return codeMd(v);
    default:
      return list2(v).map((e) => entryMd(schema.section, e)).join("\n\n");
  }
}
function list2(v) {
  if (!Array.isArray(v)) throw new TypeError(`expected an array, got ${JSON.stringify(v)}`);
  return v;
}
var blocks = (parts) => parts.filter((p) => p !== "").join("\n\n");
function docMd(schema, v) {
  if (!isObject(v)) throw new TypeError(`expected a document value (an object), got ${JSON.stringify(v)}`);
  const out = ["# " + textMd(v.title)];
  if (schema.intro && v.intro !== void 0) out.push(regionMd(schema.intro, v.intro));
  if (schema.sections) {
    for (const [name, sub] of schema.sections.entries) {
      if (v[name] !== void 0) out.push(blocks(["## " + name, regionMd(sub, v[name])]));
    }
  }
  if (schema.body && v.body !== void 0) out.push(regionMd(schema.body, v.body));
  return blocks(out) + "\n";
}
function verify(text5, schema, want, who) {
  const r = read(text5, schema);
  if (r.errors.length > 0) throw new DocumentError(`${who}: the result does not read cleanly`, r.errors);
  if (!sameValue(r.value, want)) throw new DocumentError(`${who}: the result reads back as a different value`, []);
}
function expectDoc(schema, who) {
  if (!schema || /** @type {any} */
  schema.kind !== "doc") throw new TypeError(`${who}: the schema must be a doc()`);
}
function print(schema, value) {
  expectDoc(schema, "print");
  const text5 = docMd(schema, value);
  verify(text5, schema, value, "print");
  return text5;
}
var DEFAULTS = (
  /** @type {Record<string, string>} */
  {
    token: "value",
    command: "command",
    path: "path/to/file",
    ref: "id",
    tokens: "value",
    paths: "path/to/file",
    refs: "id",
    text: "Text"
  }
);
function noPattern(s, where) {
  if (s.pattern) throw new TypeError(`example: ${where} has a pattern, so it needs an example (the "example" option)`);
}
function exampleOf(s, where) {
  switch (s.kind) {
    case "token":
    case "command":
    case "path":
    case "ref":
    case "text":
      if (s.example !== void 0) return s.example;
      noPattern(s, where);
      return DEFAULTS[s.kind];
    case "oneOf":
      return s.values[0];
    case "tokens":
    case "paths":
    case "refs":
      if (s.example !== void 0) return s.example;
      noPattern(s, where);
      return Array(count(s)).fill(DEFAULTS[s.kind]);
    case "inline":
      return Object.fromEntries(Object.entries(s.parts).map(([k, p]) => [k, exampleOf(p, `${where}.${k}`)]));
    case "prose":
      return s.example ?? "Text.";
    case "code":
      return { lang: s.lang ?? null, code: s.example ?? "code" };
    case "fields":
      return Object.fromEntries(
        Object.entries(s.fields).map(([k, f]) => [k, f.allowsNone && f.example === void 0 ? null : exampleOf(f, `${where}.${k}`)])
      );
    case "list":
      return Array.from({ length: count(s) }, () => exampleOf(s.item, `${where}[]`));
    case "checklist":
      return distinct(
        Array.from({ length: count(s) }, () => ({
          done: false,
          ...exampleOf(s.item, `${where}[]`),
          ...s.fields ? exampleOf(s.fields, `${where}[]`) : {}
        })),
        (t) => t[Object.keys(s.item.parts)[0]],
        where,
        "the id part"
      );
    case "steps":
      return s.keywords.map((k) => [k, DEFAULTS.text]);
    case "table":
      return [Object.fromEntries(Object.entries(s.columns).map(([k, c]) => [k, exampleOf(c, `${where}.${k}`)]))];
    default:
      return repeatExample(s, where);
  }
}
var count = (s) => Math.min(Math.max(1, s.min ?? 0), s.max ?? Infinity);
function sectionExample(sec, where) {
  return {
    ...exampleOf(sec.heading.inline, where),
    ...sec.fields ? exampleOf(sec.fields, where) : {},
    ...sec.body ? { body: exampleOf(sec.body, `${where}.body`) } : {}
  };
}
function repeatExample(s, where) {
  const sec = s.section;
  const given = sec.example === void 0 ? [] : [sec.example].flat();
  const n = Math.min(Math.max(count(s), given.length), s.max ?? Infinity);
  const out = given.slice(0, n);
  while (out.length < n) out.push(sectionExample(sec, `${where}[]`));
  const [idKey] = Object.keys(sec.heading.inline.parts);
  return distinct(out, (e) => e[idKey], where, "its entries");
}
function distinct(items, id, where, what) {
  const ids = items.map((t) => JSON.stringify(id(t)));
  if (new Set(ids).size !== ids.length) {
    throw new TypeError(`example: ${where} needs ${items.length} items with distinct ids; give ${what} examples (section({ example: [...] }) for a repeat)`);
  }
  return items;
}
function exampleValue(schema) {
  expectDoc(schema, "example");
  const v = { title: schema.title.example ?? (noPattern(schema.title, "title"), "Title") };
  if (schema.intro) v.intro = exampleOf(schema.intro, "intro");
  if (schema.sections) for (const [name, sub] of schema.sections.entries) v[name] = exampleOf(sub, name);
  if (schema.body) v.body = exampleOf(schema.body, "body");
  return v;
}
function example(schema) {
  return print(schema, exampleValue(schema));
}
var comment = (s) => `<!-- ${s.replace(/--/g, "- -")} -->`;
function templateRegion(s) {
  if (s.kind !== "fields") return comment(describeRegion(s));
  const entries = Object.entries(s.fields);
  const required = entries.filter(([, f]) => !f.isOptional).map(([k]) => `- **${k}:**`);
  const optional = entries.filter(([, f]) => f.isOptional).map(([k]) => `**${k}:**`);
  return blocks([required.join("\n"), optional.length ? comment(`optional fields: ${optional.join(", ")}`) : ""]);
}
function template(schema) {
  expectDoc(schema, "template");
  const out = ["#"];
  if (schema.intro) out.push(comment(`intro: ${describeRegion(schema.intro)}`));
  if (schema.sections) for (const [name, sub] of schema.sections.entries) out.push("## " + name, templateRegion(sub));
  if (schema.body) out.push(templateRegion(schema.body));
  return blocks(out) + "\n";
}

// src/schema/blocks.js
var atEnd = (r) => (
  /** @type {const} */
  [r.end, r.end]
);
function checkCount(ctx, region2, n, limits, noun, range) {
  const { min, max } = limits;
  if (region2.swallowed) return;
  if (min !== void 0 && n < min || max !== void 0 && n > max) {
    ctx.error("item-count", region2.path, range[0], range[1], countMessage(n, min, max, noun), {
      expected: countRange(min, max),
      found: String(n)
    });
  }
}
function readProse(ctx, nodes, region2) {
  region2.free = true;
  if (nodes.every((n) => commentKind(ctx, n)?.kind === "closed")) return ABSENT;
  return { md: blockMd(ctx, startOf(nodes[0]), endOf(nodes[nodes.length - 1])) };
}
function prose(opts = {}) {
  return make("prose", { readRegion: readProse, example: opts.example });
}
var PLAIN_LABEL = /^([^\s:`*_\\[][^:`*_\\[\n]{0,40}?):(?=[ \t]|$)/;
function parseLabel(ctx, para) {
  const [c0, c1] = para.children;
  const rest = para.children.slice(1);
  if (c0.type === "strong") {
    const inner = plainOf(c0.children);
    if (inner.endsWith(":")) return { name: inner.slice(0, -1), start: startOf(c0), end: endOf(c0), rest, wellFormed: true };
    if (c1?.type === "text" && c1.value.startsWith(":")) {
      const after = c1.value.length === 1 ? rest.slice(1) : [dropLeading(ctx, c1, 1), ...rest.slice(1)];
      return { name: inner, start: startOf(c0), end: endOf(c0) + 1, rest: after, wellFormed: false };
    }
    return void 0;
  }
  if (c0.type === "emphasis") {
    const inner = plainOf(c0.children);
    if (inner.endsWith(":")) return { name: inner.slice(0, -1), start: startOf(c0), end: endOf(c0), rest, wellFormed: false };
    return void 0;
  }
  if (c0.type === "text") {
    const m = PLAIN_LABEL.exec(c0.value);
    const s = startOf(c0);
    if (!m || ctx.slice(s, s + m[0].length) !== m[0]) return void 0;
    const after = m[0].length === c0.value.length ? rest : [dropLeading(ctx, c0, m[0].length), ...rest];
    return { name: m[1], start: s, end: s + m[0].length, rest: after, wellFormed: false };
  }
  return void 0;
}
function readFieldItems(ctx, list4, region2, led, seen) {
  const labels = Object.keys(this.fields);
  const value = {};
  let sawField = false;
  for (const it of list4.children) {
    const [para, ...more] = it.children;
    for (const m of more) led.unexpected(m);
    const label = para?.type === "paragraph" ? parseLabel(ctx, para) : void 0;
    if (!label) {
      if (sawField) {
        ctx.error("list-merged", region2.path, startOf(it), endOf(it), "this item joined the fields list above it; put a paragraph between a fields list and a bullet list");
      } else {
        ctx.error("label-format", region2.path, startOf(it), endOf(it), 'expected a field written as "**Label:** value"', {
          expected: "**Label:** value"
        });
      }
      continue;
    }
    sawField = true;
    if (ctx.corrupt(label.start, label.end)) {
      region2.swallowed = true;
      continue;
    }
    const odd = reportSuspicious(ctx, region2.path, label.start, label.end);
    const name = normalizeName(label.name);
    let key = labels.includes(name) ? name : void 0;
    const near = key ? void 0 : suggest(name, labels.filter((l) => !seen.has(l)));
    if (!label.wellFormed) {
      const target2 = key ?? near;
      ctx.error("label-format", region2.path, label.start, label.end, 'a label is written as "**Label:**", with the colon inside the bold', {
        expected: `**${target2 ?? name}:**`,
        found: ctx.slice(label.start, label.end),
        ...target2 && { fix: { replacement: `**${target2}:**` } }
      });
      key = target2;
    } else if (!key && odd === 0) {
      ctx.error("unknown-field", region2.path, label.start, label.end, `unknown field "${name}"${near ? `. Did you mean "${near}"?` : ""}`, {
        expected: labels.join(", "),
        found: name,
        ...near && { fix: { replacement: `**${near}:**` } }
      });
      key = near;
    }
    if (!key) continue;
    const path3 = join(region2.path, key);
    if (seen.has(key)) {
      ctx.error("duplicate-field", path3, label.start, label.end, `"${key}" appears twice`);
      continue;
    }
    seen.add(key);
    if (odd > 0) continue;
    const { span, gap } = afterSpace(ctx, label.rest, label.end, endOf(
      /** @type {Paragraph} */
      para
    ));
    ctx.region(region2, path3, span.start, span.end);
    if (span.parts.length === 0) {
      ctx.error("empty-value", path3, label.start, label.end, `"${key}" has no value`, { expected: "a value after the label" });
      continue;
    }
    if (gap) {
      reportSpacing(ctx, path3, gap, "a label");
      continue;
    }
    if (reportInlineComments(ctx, span, path3)) continue;
    const sub = this.fields[key];
    const only = span.parts.length === 1 ? span.parts[0] : void 0;
    if (only?.type === "text" && only.value === "\u2014") {
      if (sub.allowsNone) value[key] = null;
      else ctx.error("none-not-allowed", path3, span.start, span.end, `"${key}" cannot be empty`, { expected: "a value", found: "\u2014" });
      continue;
    }
    const v = sub.readSpan(ctx, span, path3);
    if (v !== FAIL) value[key] = v;
  }
  return value;
}
function readFields(ctx, nodes, region2) {
  const led = new Ledger(ctx, region2);
  const rest = led.sift(nodes);
  const list4 = (
    /** @type {List | undefined} */
    rest.find((n) => n.type === "list")
  );
  const seen = /* @__PURE__ */ new Set();
  let value = {};
  if (list4) {
    led.take(list4);
    if (list4.ordered) {
      ctx.error("ordered-list", region2.path, startOf(list4), endOf(list4), 'fields are a bullet list ("- "), not a numbered list', {
        expected: "- **Label:** value"
      });
      led.close(rest);
      return FAIL;
    }
    value = readFieldItems.call(this, ctx, list4, region2, led, seen);
  }
  led.close(rest);
  if (!region2.swallowed) {
    for (const [label, sub] of Object.entries(this.fields)) {
      if (seen.has(label) || sub.isOptional) continue;
      ctx.error("missing-field", join(region2.path, label), ...atEnd(region2), `the required field "${label}" is missing`, {
        expected: `- **${label}:** \u2026`
      });
    }
  }
  const ordered = {};
  for (const label of Object.keys(this.fields)) if (label in value) ordered[label] = value[label];
  return ordered;
}
function fields(map) {
  if (!map || typeof map !== "object" || Object.keys(map).length === 0) throw new TypeError("fields: expected an object of fields");
  const checked = {};
  for (const [label, s] of Object.entries(map)) {
    const sub = expectSchema(s, `fields.${label}`);
    if (!sub.readSpan) throw new TypeError(`fields.${label}: expected an inline combinator`);
    checked[label] = sub;
  }
  return make("fields", { fields: checked, readRegion: readFields });
}
function theList(ctx, nodes, region2, led) {
  const before = ctx.errors.length;
  const rest = led.sift(nodes);
  const list4 = (
    /** @type {List | undefined} */
    rest.find((n) => n.type === "list")
  );
  led.close(rest.filter((n) => n !== list4));
  if (!list4) return rest.length === 0 && ctx.errors.length === before ? ABSENT : FAIL;
  led.take(list4);
  if (list4.ordered) {
    ctx.error("ordered-list", region2.path, startOf(list4), endOf(list4), 'expected a bullet list ("- "), not a numbered list');
    return FAIL;
  }
  return list4;
}
function readList(ctx, nodes, region2) {
  const led = new Ledger(ctx, region2);
  const list4 = theList(ctx, nodes, region2, led);
  if (list4 === FAIL || list4 === ABSENT) return list4;
  const out = [];
  for (const it of list4.children) {
    const [para, ...more] = it.children;
    for (const m of more) led.unexpected(m);
    if (para?.type !== "paragraph") {
      if (para) led.unexpected(para);
      else ctx.error("empty-value", region2.path, startOf(it), endOf(it), "this list item is empty");
      continue;
    }
    const span = spanOf(para);
    if (reportInlineComments(ctx, span, region2.path)) continue;
    const v = this.item.readSpan(ctx, span, region2.path);
    if (v !== FAIL) out.push(v);
  }
  checkCount(ctx, region2, list4.children.length, this, "item", [startOf(list4), endOf(list4)]);
  return out;
}
function list3(itemSchema, opts = {}) {
  const it = expectSchema(itemSchema, "list");
  if (!it.readSpan) throw new TypeError("list: the item must be an inline combinator");
  return make("list", { item: it, min: expectCount(opts.min, "list"), max: expectCount(opts.max, "list"), readRegion: readList });
}
function readChecklist(ctx, nodes, region2) {
  const led = new Ledger(ctx, region2);
  const list4 = theList(ctx, nodes, region2, led);
  if (list4 === FAIL || list4 === ABSENT) return list4;
  const out = [];
  const ids = /* @__PURE__ */ new Set();
  for (const it of list4.children) {
    const [para, ...more] = it.children;
    if (typeof it.checked !== "boolean" || para?.type !== "paragraph") {
      ctx.error("task-format", region2.path, startOf(it), endOf(it), 'expected a task item: "- [ ] " or "- [x] "', {
        expected: "- [ ] \u2026"
      });
      continue;
    }
    const span = spanOf(para);
    if (reportInlineComments(ctx, span, region2.path)) continue;
    const head = this.item.readSpan(ctx, span, region2.path);
    if (head === FAIL) continue;
    const id = (
      /** @type {string} */
      Object.values(head)[0]
    );
    if (ids.has(id)) {
      const idNode = span.parts[0];
      ctx.error("duplicate-id", item(region2.path, id), startOf(idNode), endOf(idNode), `the id "${id}" is used twice`);
      continue;
    }
    ids.add(id);
    const path3 = item(region2.path, id);
    const sub = ctx.region(region2, path3, startOf(it), endOf(it));
    let fieldsValue = {};
    const nested = more[0]?.type === "list" ? more[0] : void 0;
    if (this.fields && (nested || !this.fields.isOptional)) {
      const v = this.fields.readRegion(ctx, nested ? [nested] : [], sub);
      if (v !== FAIL) fieldsValue = v;
    }
    for (const m of more) if (m !== nested || !this.fields) led.unexpected(m);
    out.push({ done: it.checked, ...head, ...fieldsValue });
  }
  checkCount(ctx, region2, list4.children.length, this, "task", [startOf(list4), endOf(list4)]);
  return out;
}
function checklist(itemParts, opts = {}) {
  const f = opts.fields === void 0 ? void 0 : expectSchema(opts.fields, "checklist.fields");
  if (f && f.kind !== "fields") throw new TypeError("checklist: opts.fields must be a fields() schema");
  const parts = inlineParts(itemParts, "checklist");
  if (!Object.values(parts)[0].tokenLike) throw new TypeError("checklist: the first part must be a token (the id)");
  return make("checklist", {
    item: inline(parts),
    fields: f,
    min: expectCount(opts.min, "checklist"),
    max: expectCount(opts.max, "checklist"),
    readRegion: readChecklist
  });
}
function readSteps(ctx, nodes, region2) {
  const before = ctx.errors.length;
  const led = new Ledger(ctx, region2);
  const rest = led.sift(nodes);
  if (rest.length === 0) return ctx.errors.length === before ? ABSENT : FAIL;
  const out = [];
  const keywords = (
    /** @type {string[]} */
    this.keywords
  );
  for (const node2 of rest) {
    if (node2.type !== "paragraph") continue;
    led.take(node2);
    const [c0] = node2.children;
    const kw = c0.type === "strong" ? plainOf(c0.children) : void 0;
    if (kw === void 0 || !keywords.includes(kw)) {
      const near = kw === void 0 ? void 0 : suggest(kw, keywords);
      const end = c0.type === "strong" ? endOf(c0) : endOf(node2);
      ctx.error("step-keyword", region2.path, startOf(node2), end, `a step starts with one of ${keywords.map((k) => `**${k}**`).join(", ")}`, {
        expected: keywords.join(" | "),
        found: kw ?? ctx.slice(startOf(node2), end),
        ...near && { fix: { replacement: `**${near}**` } }
      });
      continue;
    }
    let merged = false;
    for (let j = 1; j < node2.children.length; j++) {
      const prev = node2.children[j - 1];
      const cur = node2.children[j];
      if (cur.type !== "strong" || prev.type !== "text" || !/\n$/.test(prev.value)) continue;
      if (!keywords.includes(plainOf(cur.children))) continue;
      const between = ctx.slice(startOf(prev), startOf(cur));
      const nl = between.search(/\r?\n[ \t]*$|\r[ \t]*$/);
      const at = startOf(prev) + nl;
      ctx.error("steps-merged", region2.path, startOf(cur), endOf(cur), "each step needs a paragraph of its own; put a blank line before it", {
        fix: { replacement: ctx.eol + ctx.eol, start: at, end: startOf(cur) }
      });
      merged = true;
    }
    if (merged) continue;
    const { span, gap } = afterSpace(ctx, node2.children.slice(1), endOf(c0), endOf(node2));
    if (span.parts.length === 0) {
      ctx.error("empty-value", region2.path, startOf(c0), endOf(c0), `the step "${kw}" has no text`);
      continue;
    }
    if (gap) {
      reportSpacing(ctx, region2.path, gap, "a keyword");
      continue;
    }
    const v = this.text.readSpan(ctx, span, region2.path);
    if (v !== FAIL) out.push([kw, v]);
  }
  led.close(rest);
  return out;
}
function steps(keywords) {
  if (!Array.isArray(keywords) || keywords.length === 0 || !keywords.every((k) => typeof k === "string" && k !== "")) {
    throw new TypeError("steps: expected a non-empty array of keywords");
  }
  return make("steps", { keywords: [...keywords], text: text4(), readRegion: readSteps });
}
function readTable(ctx, nodes, region2) {
  const before = ctx.errors.length;
  const led = new Ledger(ctx, region2);
  const rest = led.sift(nodes);
  const table2 = (
    /** @type {import('mdast').Table | undefined} */
    rest.find((n) => n.type === "table")
  );
  led.close(rest.filter((n) => n !== table2));
  if (!table2) return rest.length === 0 && ctx.errors.length === before ? ABSENT : FAIL;
  led.take(table2);
  const columns = Object.keys(this.columns);
  const [header, ...rows] = table2.children;
  const names = header.children.map((c) => normalizeName(plainOf(c.children)));
  if (names.length !== columns.length || names.some((n, i) => n !== columns[i])) {
    ctx.error("table-header", region2.path, startOf(header), endOf(header), `the table's columns are ${columns.join(", ")}`, {
      expected: `| ${columns.join(" | ")} |`,
      found: `| ${names.join(" | ")} |`
    });
    return FAIL;
  }
  const out = [];
  for (const row of rows) {
    if (row.children.length !== columns.length) {
      ctx.error("table-cells", region2.path, startOf(row), endOf(row), `this row has ${row.children.length} cells; the header has ${columns.length}`, {
        expected: String(columns.length),
        found: String(row.children.length)
      });
      continue;
    }
    const value = {};
    let ok3 = true;
    row.children.forEach((cell, i) => {
      const col = columns[i];
      const sub = this.columns[col];
      const span = spanOf(cell);
      if (span.parts.length === 0) {
        if (!sub.isOptional) {
          ctx.error("empty-value", region2.path, startOf(cell), endOf(cell), `the "${col}" cell is empty`);
          ok3 = false;
        }
        return;
      }
      if (reportInlineComments(ctx, span, region2.path)) {
        ok3 = false;
        return;
      }
      const v = sub.readSpan(ctx, span, region2.path);
      if (v === FAIL) ok3 = false;
      else value[col] = v;
    });
    if (ok3) out.push(value);
  }
  return out;
}
function table(columns) {
  if (!columns || typeof columns !== "object" || Object.keys(columns).length === 0) throw new TypeError("table: expected an object of columns");
  const checked = {};
  for (const [name, s] of Object.entries(columns)) {
    const sub = expectSchema(s, `table.${name}`);
    if (!sub.readSpan) throw new TypeError(`table.${name}: expected an inline combinator`);
    checked[name] = sub;
  }
  return make("table", { columns: checked, readRegion: readTable });
}
function readCode(ctx, nodes, region2) {
  const before = ctx.errors.length;
  const led = new Ledger(ctx, region2);
  const rest = led.sift(nodes, { codeLang: this.lang ?? null });
  const code4 = (
    /** @type {import('mdast').Code | undefined} */
    rest.find((n) => n.type === "code")
  );
  led.close(rest.filter((n) => n !== code4));
  if (!code4) return rest.length === 0 && ctx.errors.length === before ? ABSENT : FAIL;
  led.take(code4);
  const lang = code4.lang ?? null;
  if (this.lang !== void 0 && lang !== this.lang) {
    const s = startOf(code4);
    const firstLine = ctx.slice(s, endOf(code4)).split(/\r\n|\r|\n/)[0];
    const fence = (
      /** @type {RegExpExecArray} */
      /^[ \t]*(`{3,}|~{3,})/.exec(firstLine)
    );
    ctx.error("code-lang", region2.path, s, s + firstLine.length, `the code block's language must be "${this.lang}"`, {
      expected: this.lang,
      found: lang ?? "",
      fix: { replacement: fence[0] + this.lang }
    });
    return FAIL;
  }
  return { lang, code: code4.value.replace(/\r\n?/g, "\n") };
}
function code3(opts = {}) {
  if (opts.lang !== void 0 && (typeof opts.lang !== "string" || !/^\S+$/.test(opts.lang))) {
    throw new TypeError("code: lang must be a word");
  }
  return make("code", { lang: opts.lang, example: opts.example, readRegion: readCode });
}

// src/schema/structure.js
var isSetext = (ctx, h) => !/^ {0,3}#/.test(ctx.slice(startOf(h), endOf(h)));
function headingMd(ctx, h) {
  const span = spanOf(h);
  return inlineMd(ctx, span.start, span.end);
}
var atx = (depth, content3) => "#".repeat(depth) + " " + content3;
function checkDepth(ctx, h, depth, path3, content3 = headingMd(ctx, h)) {
  if (isSetext(ctx, h)) {
    ctx.error("setext-heading", path3, startOf(h), endOf(h), `write this heading as "${atx(depth, content3)}"`, {
      expected: atx(depth, content3),
      fix: { replacement: atx(depth, content3) }
    });
  } else if (h.depth !== depth) {
    ctx.error("heading-depth", path3, startOf(h), endOf(h), `this heading belongs at level ${depth}`, {
      expected: "#".repeat(depth),
      found: "#".repeat(h.depth),
      fix: { replacement: atx(depth, content3) }
    });
  }
}
var isComment = (ctx, n) => commentKind(ctx, n) !== null;
var endOfNodes = (nodes, fallback) => nodes.length ? endOf(nodes[nodes.length - 1]) : fallback;
function claims(ctx, h) {
  const [, first] = (
    /** @type {[string, any]} */
    Object.entries(this.inline.parts)[0]
  );
  if (!first.pattern) return false;
  if (first.tokenLike) {
    const c = h.children[0];
    return c?.type === "inlineCode" && matchesWhole(first.pattern, c.value);
  }
  return matchesWhole(first.pattern, plainOf(h.children));
}
function readHeading(ctx, h, parentPath) {
  const span = spanOf(h);
  const value = this.inline.readSpan(ctx, span, parentPath, {
    partPath: () => parentPath,
    onMissingToken: () => headingToken(ctx, h, this, parentPath)
  });
  if (value === FAIL) return FAIL;
  const [key] = Object.keys(this.inline.parts);
  const first = value[key];
  const idNode = h.children[0];
  const isToken = typeof first === "string";
  return {
    value,
    id: isToken ? first : first.plain,
    idStart: isToken ? startOf(idNode) : span.start,
    idEnd: isToken ? endOf(idNode) : span.end
  };
}
function headingToken(ctx, h, spec, path3) {
  const [, idSchema] = (
    /** @type {[string, any]} */
    Object.entries(spec.inline.parts)[0]
  );
  const md = headingMd(ctx, h);
  const m = /^([^\s`*_[\]<>]+?)[:.,;]*\s+(?:[-–—:]\s+)?(\S[\s\S]*)$/.exec(md);
  const fixable = m && (!idSchema.pattern || matchesWhole(idSchema.pattern, m[1]));
  ctx.error("heading-token", path3, startOf(h), endOf(h), "the heading must start with its id in backticks", {
    expected: "`id` Title",
    found: md,
    ...fixable && { fix: { replacement: atx(spec.depth, "`" + m[1] + "` " + m[2]) } }
  });
  return FAIL;
}
function heading(depth, parts) {
  if (!Number.isInteger(depth) || depth < 2 || depth > 6) throw new TypeError("heading: depth must be 2 to 6");
  return make("heading", { depth, inline: inline(parts), claims, read: readHeading });
}
function readSectionBody(ctx, h, head, nodes, parent) {
  const before = ctx.errors.length;
  const path3 = item(parent.path, head.id);
  const end = endOfNodes(nodes, endOf(h));
  const region2 = ctx.region(parent, path3, startOf(h), end);
  checkDepth(ctx, h, this.heading.depth, path3);
  const { hasList, fieldNodes, bodyNodes } = splitEntry.call(this, ctx, nodes);
  const value = { ...head.value };
  if (this.fields && (hasList || !this.fields.isOptional)) {
    const v = this.fields.readRegion(ctx, fieldNodes, ctx.region(region2, path3, startOf(h), end));
    if (v !== FAIL) Object.assign(value, v);
  }
  if (this.body) {
    const bodyPath = join(path3, "body");
    const bodyRegion = ctx.region(region2, bodyPath, bodyNodes.length ? startOf(bodyNodes[0]) : end, end);
    const v = this.body.readRegion(ctx, bodyNodes, bodyRegion);
    if (v === ABSENT) {
      if (!this.body.isOptional && !region2.swallowed) {
        ctx.error("empty-value", bodyPath, end, end, "this section has no body", { expected: describeBody(this.body) });
      }
    } else if (v !== FAIL) {
      value.body = v;
    }
  } else {
    const led = new Ledger(ctx, region2);
    led.close(led.sift(bodyNodes));
  }
  if (this.check && ctx.errors.length === before) {
    const problems = this.check(value);
    for (const msg of [problems].flat()) {
      if (typeof msg === "string" && msg !== "") ctx.error("check-failed", path3, startOf(h), endOf(h), msg);
    }
  }
  return value;
}
function splitEntry(ctx, nodes) {
  let k = 0;
  while (k < nodes.length && isComment(ctx, nodes[k])) k++;
  const hasList = this.fields && nodes[k]?.type === "list";
  return { hasList: Boolean(hasList), fieldNodes: hasList ? nodes.slice(0, k + 1) : [], bodyNodes: hasList ? nodes.slice(k + 1) : nodes };
}
function describeBody(body) {
  return body.kind === "steps" ? `steps starting with ${body.keywords.map((k) => `**${k}**`).join(", ")}` : body.kind;
}
function section(spec) {
  if (!spec || typeof spec !== "object") throw new TypeError("section: expected { heading, fields?, body? }");
  const h = expectSchema(spec.heading, "section.heading");
  if (h.kind !== "heading") throw new TypeError("section: heading must be a heading() schema");
  const f = spec.fields === void 0 ? void 0 : expectSchema(spec.fields, "section.fields");
  if (f && f.kind !== "fields") throw new TypeError("section: fields must be a fields() schema");
  const b = spec.body === void 0 ? void 0 : expectSchema(spec.body, "section.body");
  if (b && !b.readRegion) throw new TypeError("section: body must be a block combinator");
  if (spec.check !== void 0 && typeof spec.check !== "function") throw new TypeError("section: check must be a function");
  return make("section", { heading: h, fields: f, body: b, check: spec.check, example: spec.example, readBody: readSectionBody });
}
function readRepeat(ctx, nodes, region2) {
  const sec = this.section;
  const { lead, groups } = groupEntries.call(this, ctx, nodes);
  const led = new Ledger(ctx, region2);
  led.close(led.sift(lead));
  const out = [];
  const ids = /* @__PURE__ */ new Set();
  for (const g of groups) {
    const head = sec.heading.read(ctx, g.h, region2.path);
    if (head === FAIL) continue;
    if (ids.has(head.id)) {
      ctx.error("duplicate-id", item(region2.path, head.id), head.idStart, head.idEnd, `the id "${head.id}" is used twice`);
      continue;
    }
    ids.add(head.id);
    out.push(sec.readBody(ctx, g.h, head, g.nodes, region2));
  }
  const n = groups.length;
  const extra = this.max !== void 0 && n > this.max ? groups[this.max].h : void 0;
  checkCount(ctx, region2, n, this, "entry", extra ? [startOf(extra), endOf(extra)] : [region2.end, region2.end]);
  return out;
}
function groupEntries(ctx, nodes) {
  const sec = this.section;
  const depth = sec.heading.depth;
  const isEntry = (n) => n.type === "heading" && (n.depth === depth || sec.heading.claims(ctx, n));
  const first = nodes.findIndex(isEntry);
  const lead = first < 0 ? nodes : nodes.slice(0, first);
  const groups = [];
  for (const n of first < 0 ? [] : nodes.slice(first)) {
    if (isEntry(n)) groups.push({ h: (
      /** @type {Heading} */
      n
    ), nodes: [] });
    else groups[groups.length - 1].nodes.push(n);
  }
  return { lead, groups };
}
function repeat(sectionSchema, opts = {}) {
  const s = (
    /** @type {any} */
    expectSchema(sectionSchema, "repeat")
  );
  if (s.kind !== "section") throw new TypeError("repeat: expected a section() schema");
  return make("repeat", {
    section: s,
    min: expectCount(opts.min, "repeat"),
    max: expectCount(opts.max, "repeat"),
    readRegion: readRepeat,
    /** @param {Context} ctx @param {Heading} h */
    claims: (ctx, h) => s.heading.claims(ctx, h)
  });
}
function sections(map) {
  if (!map || typeof map !== "object" || Object.keys(map).length === 0) throw new TypeError("sections: expected an object of sections");
  const entries = Object.entries(map).map(([name, s]) => {
    const sub = expectSchema(s, `sections.${name}`);
    if (!sub.readRegion) throw new TypeError(`sections.${name}: expected a block combinator`);
    return (
      /** @type {[string, any]} */
      [name, sub]
    );
  });
  return make("sections", { entries });
}
function splitSections(ctx, nodes, named) {
  const zone = [];
  const groups = [];
  for (const n of nodes) {
    const cur = groups[groups.length - 1];
    if (n.type === "heading") {
      const name = normalizeName(plainOf(n.children));
      const sub = cur && named.get(cur.name);
      let boundary;
      if (n.depth <= 2) boundary = named.has(name) || !(n.depth === 2 && sub?.claims?.(ctx, n));
      else boundary = named.has(name) && sub?.kind !== "prose";
      if (boundary) {
        groups.push({ h: n, name, nodes: [] });
        continue;
      }
    }
    ;
    (cur ? cur.nodes : zone).push(n);
  }
  return { zone, groups };
}
function readNamedSections(ctx, groups, root, value, docEnd) {
  const named = new Map(this.sections.entries);
  const names = [...named.keys()];
  const seen = /* @__PURE__ */ new Set();
  let last = -1;
  let unreadable = false;
  for (const g of groups) {
    const h = g.h;
    if (ctx.corrupt(startOf(h), endOf(h))) {
      unreadable = true;
      continue;
    }
    const odd = reportSuspicious(ctx, "", startOf(h), endOf(h));
    let name = g.name;
    if (!named.has(name)) {
      if (h.depth === 1) {
        ctx.error("unexpected-node", "", startOf(h), endOf(h), 'a document has one "#" heading, its title', { found: "#" });
        continue;
      }
      const near = suggest(name, names.filter((n) => !seen.has(n)));
      if (odd === 0) {
        ctx.error("unknown-section", "", startOf(h), endOf(h), `unknown section "${name}"${near ? `. Did you mean "${near}"?` : ""}`, {
          expected: names.join(", "),
          found: name,
          ...near && { fix: { replacement: atx(2, near) } }
        });
      }
      if (!near) continue;
      name = near;
    } else {
      checkDepth(ctx, h, 2, name);
    }
    if (seen.has(name)) {
      ctx.error("duplicate-section", name, startOf(h), endOf(h), `the section "${name}" appears twice`);
      continue;
    }
    seen.add(name);
    const idx = names.indexOf(name);
    if (idx < last) {
      ctx.error("section-order", name, startOf(h), endOf(h), `"${name}" comes before "${names[last]}"`, { expected: names.join(", ") });
      continue;
    }
    last = idx;
    const sub = named.get(name);
    const end = endOfNodes(g.nodes, endOf(h));
    const region2 = ctx.region(root, name, g.nodes.length ? startOf(g.nodes[0]) : end, end);
    const v = sub.readRegion(ctx, g.nodes, region2);
    if (v === ABSENT) {
      if (!sub.isOptional && !region2.swallowed) ctx.error("empty-value", name, startOf(h), endOf(h), `the section "${name}" is empty`);
    } else if (v !== FAIL) {
      value[name] = v;
    }
  }
  if (!root.swallowed && !unreadable) {
    for (const [name, sub] of named) {
      if (seen.has(name) || sub.isOptional) continue;
      ctx.error("missing-section", name, docEnd, docEnd, `the required section "## ${name}" is missing`, { expected: `## ${name}` });
    }
  }
}
function readDoc(ctx, tree, root) {
  const kids = (
    /** @type {Block[]} */
    tree.children
  );
  const docEnd = endOfNodes(kids, 0);
  root.end = Math.max(root.end, docEnd);
  const value = {};
  const led = new Ledger(ctx, root);
  let i = 0;
  while (i < kids.length && isComment(ctx, kids[i])) i++;
  const lead = kids.slice(0, i);
  const t = kids[i];
  let titleEnd = 0;
  if (t?.type === "heading" && t.depth === 1) {
    i++;
    titleEnd = endOf(t);
    readTitle.call(this, ctx, t, value);
  } else {
    ctx.error("missing-section", "title", 0, 0, 'the document starts with its "# Title" heading', { expected: "# Title" });
  }
  led.close(led.sift(lead));
  const body = this.body;
  const blockBody = body && body.kind !== "repeat";
  const split = splitDoc.call(this, ctx, kids.slice(i));
  const groups = split.groups;
  let rest = split.rest;
  const after = readIntro.call(this, ctx, split.zone, root, value, titleEnd);
  if (blockBody) rest = after;
  else led.close(led.sift(after));
  if (this.sections) readNamedSections.call(this, ctx, groups, root, value, docEnd);
  if (body) {
    const end = endOfNodes(rest, docEnd);
    const region2 = ctx.region(root, "body", rest.length ? startOf(rest[0]) : end, end);
    const v = body.readRegion(ctx, rest, region2);
    if (v === ABSENT) {
      if (!body.isOptional && !region2.swallowed) ctx.error("empty-value", "body", end, end, "the document has no body");
    } else if (v !== FAIL) {
      value.body = v;
    }
  }
  return value;
}
function readTitle(ctx, t, value) {
  checkDepth(ctx, t, 1, "title");
  if (ctx.corrupt(startOf(t), endOf(t))) return;
  if (reportSuspicious(ctx, "", startOf(t), endOf(t)) > 0) return;
  const span = spanOf(t);
  if (span.parts.length === 0) {
    ctx.error("empty-value", "title", startOf(t), endOf(t), "the title is empty");
    return;
  }
  const v = this.title.readSpan(ctx, span, "title");
  if (v !== FAIL) value.title = v;
}
function readIntro(ctx, zone, root, value, titleEnd) {
  const intro = this.intro;
  if (!intro) return zone;
  const taken = introNodes.call(this, ctx, zone);
  const end = endOfNodes(taken, titleEnd);
  const region2 = ctx.region(root, "intro", taken.length ? startOf(taken[0]) : end, end);
  const v = taken.length ? intro.readRegion(ctx, taken, region2) : ABSENT;
  if (v === ABSENT) {
    if (!intro.isOptional) ctx.error("missing-section", "intro", titleEnd, titleEnd, "the document needs an intro paragraph after its title");
  } else if (v !== FAIL) {
    value.intro = v;
  }
  return zone.slice(taken.length);
}
function splitDoc(ctx, rest) {
  if (this.sections) return { ...splitSections(ctx, rest, new Map(this.sections.entries)), rest: [] };
  if (this.body && this.body.kind !== "repeat") return { zone: rest, groups: [], rest: [] };
  const first = rest.findIndex((n) => n.type === "heading");
  return { zone: first < 0 ? rest : rest.slice(0, first), groups: [], rest: first < 0 ? [] : rest.slice(first) };
}
function introNodes(ctx, zone) {
  const intro = this.intro;
  if (!intro) return [];
  let taken = zone;
  if (intro.kind === "text") {
    let k = 0;
    while (k < zone.length && isComment(ctx, zone[k])) k++;
    taken = zone[k]?.type === "paragraph" ? zone.slice(0, k + 1) : [];
  } else if (this.body && this.body.kind !== "repeat") {
    const k = zone.findIndex((n) => n.type !== "paragraph" && !isComment(ctx, n));
    taken = k < 0 ? zone : zone.slice(0, k);
  }
  return taken;
}
function doc(spec) {
  if (!spec || typeof spec !== "object") throw new TypeError("doc: expected { title, intro?, sections?, body? }");
  const title = expectSchema(spec.title, "doc.title");
  if (title.kind !== "text") throw new TypeError("doc: title must be text()");
  const intro = spec.intro === void 0 ? void 0 : expectSchema(spec.intro, "doc.intro");
  if (intro && intro.kind !== "text" && intro.kind !== "prose") throw new TypeError("doc: intro must be text() or prose()");
  const secs = spec.sections === void 0 ? void 0 : expectSchema(spec.sections, "doc.sections");
  if (secs && secs.kind !== "sections") throw new TypeError("doc: sections must be a sections() schema");
  const body = spec.body === void 0 ? void 0 : expectSchema(spec.body, "doc.body");
  if (body && !body.readRegion) throw new TypeError("doc: body must be a block combinator");
  if (secs && body) throw new TypeError("doc: give sections or body, not both");
  return make("doc", { title, intro, sections: secs, body, readDoc });
}

// src/edit.js
function open(input, schema, who) {
  if (!schema || schema.kind !== "doc") throw new TypeError(`${who}: the schema must be a doc()`);
  const r = readWithRegions(input, schema);
  if (r.result.errors.length > 0) throw new DocumentError(`${who}: the document has errors; fix them first`, r.result.errors);
  return { ctx: r.ctx, tree: r.tree, value: r.result.value, source: r.source, regions: r.regions };
}
var withEol = (text5, eol) => eol === "\n" ? text5 : text5.replace(/\n/g, eol);
var verbatim = (ctx, n) => blockMd(ctx, startOf(n), endOf(n));
var endOfNodes2 = (nodes, fallback) => nodes.length ? endOf(nodes[nodes.length - 1]) : fallback;
function docLayout(ctx, schema, tree) {
  const kids = (
    /** @type {Block[]} */
    tree.children
  );
  let i = 0;
  while (commentKind(ctx, kids[i])) i++;
  const title = (
    /** @type {Heading} */
    kids[i]
  );
  const split = splitDoc.call(schema, ctx, kids.slice(i + 1));
  const intro = introNodes.call(schema, ctx, split.zone);
  const zoneRest = split.zone.slice(intro.length);
  const blockBody = schema.body && schema.body.kind !== "repeat";
  return {
    lead: kids.slice(0, i),
    title,
    intro,
    /** comments between the intro and the sections or a repeat body */
    between: blockBody ? [] : zoneRest,
    groups: split.groups,
    bodyNodes: blockBody ? zoneRest : split.rest
  };
}
function format(input, schema) {
  const o = open(input, schema, "format");
  const { ctx, value } = o;
  const L = docLayout(ctx, schema, o.tree);
  const out = L.lead.map((n) => verbatim(ctx, n));
  out.push("# " + textMd(value.title));
  if (L.intro.length) out.push(formatRegion(ctx, schema.intro, L.intro, value.intro));
  out.push(...L.between.map((n) => verbatim(ctx, n)));
  for (const g of L.groups) {
    const sub = schema.sections.entries.find(([n]) => n === g.name)[1];
    out.push(blocks(["## " + g.name, g.nodes.length ? formatRegion(ctx, sub, g.nodes, value[g.name]) : ""]));
  }
  if (L.bodyNodes.length) out.push(formatRegion(ctx, schema.body, L.bodyNodes, value.body));
  return encode(o.source, withEol(blocks(out) + "\n", o.source.eol));
}
function formatRegion(ctx, s, nodes, v) {
  if (s.kind === "prose") return blockMd(ctx, startOf(nodes[0]), endOf(nodes[nodes.length - 1]));
  if (s.kind === "repeat") {
    const { lead, groups } = groupEntries.call(s, ctx, nodes);
    return blocks([...lead.map((n) => verbatim(ctx, n)), ...groups.map((g, i) => formatEntry(ctx, s.section, g, v[i]))]);
  }
  let step2 = 0;
  return blocks(
    nodes.map((n) => {
      if (commentKind(ctx, n)) return verbatim(ctx, n);
      if (s.kind === "steps") return stepMd(v[step2][0], v[step2++][1]);
      if (s.kind === "table") return tableMd(
        s,
        v,
        /** @type {any[]} */
        /** @type {import('mdast').Table} */
        n.align
      );
      return regionMd(s, v);
    })
  );
}
function formatEntry(ctx, sec, g, v) {
  const out = [headingMd2(sec, v)];
  const { fieldNodes, bodyNodes } = splitEntry.call(sec, ctx, g.nodes);
  if (fieldNodes.length) out.push(formatRegion(ctx, sec.fields, fieldNodes, pick(v, Object.keys(sec.fields.fields))));
  if (bodyNodes.length) out.push(sec.body ? formatRegion(ctx, sec.body, bodyNodes, v.body) : blocks(bodyNodes.map((n) => verbatim(ctx, n))));
  return blocks(out);
}
var headingMd2 = (sec, v) => "#".repeat(sec.heading.depth) + " " + headMd(sec, v);
var headMd = (sec, v) => spanMd(sec.heading.inline, pick(v, Object.keys(sec.heading.inline.parts)), "");
function parsePath(path3) {
  if (typeof path3 !== "string") throw new TypeError("path: expected a string");
  const out = [];
  let i = 0;
  while (i < path3.length) {
    if (path3[i] === "[") {
      const j = path3.indexOf("]", i);
      if (j < 0) throw new TypeError(`path: "[" without "]" in ${JSON.stringify(path3)}`);
      out.push({ id: path3.slice(i + 1, j) });
      i = j + 1;
    } else {
      let j = i;
      while (j < path3.length && path3[j] !== "." && path3[j] !== "[") j++;
      if (j === i) throw new TypeError(`path: an empty name in ${JSON.stringify(path3)}`);
      out.push({ key: path3.slice(i, j) });
      i = j;
    }
    if (path3[i] === ".") {
      i++;
      if (i === path3.length || path3[i] === "." || path3[i] === "[") throw new TypeError(`path: an empty name in ${JSON.stringify(path3)}`);
    } else if (i < path3.length && path3[i] !== "[") {
      throw new TypeError(`path: expected "." or "[" after "]" in ${JSON.stringify(path3)}`);
    }
  }
  return out;
}
var prop = (key) => (v) => v === null || typeof v !== "object" ? void 0 : v[key];
var setProp = (key) => (v, x) => {
  const out = { ...v ?? {} };
  if (x === void 0) delete out[key];
  else out[key] = x;
  return out;
};
function idOf(parts, v) {
  const first = v?.[Object.keys(parts)[0]];
  return first !== null && typeof first === "object" ? first.plain : first;
}
function step(s, seg, path3) {
  const bad = () => new TypeError(`path ${JSON.stringify(path3)}: no ${"key" in seg ? `"${seg.key}"` : `[${seg.id}]`} here`);
  if ("key" in seg) {
    const k = seg.key;
    const keyed = (child2) => ({ s: child2, get: prop(k), put: setProp(k) });
    if (s === null) return keyed(null);
    const kids = childKeys(s);
    if (kids === null) {
      if (s.kind === "steps" || s.kind === "list" || s.kind === "tokens" || s.kind === "paths" || s.kind === "refs" || s.kind === "table" || s.kind === "repeat" || s.kind === "checklist") throw bad();
      return keyed(null);
    }
    if (!(k in kids)) throw bad();
    return keyed(kids[k]);
  }
  if (s?.kind === "repeat" || s?.kind === "checklist") {
    const parts = s.kind === "repeat" ? s.section.heading.inline.parts : s.item.parts;
    const child2 = s.kind === "repeat" ? s.section : { kind: "task", of: s };
    const at = (v) => v.findIndex((e) => idOf(parts, e) === seg.id);
    return {
      s: child2,
      get: (v) => Array.isArray(v) ? v[at(v)] : void 0,
      put: (v, x) => {
        const arr = [...v ?? []];
        const i2 = at(arr);
        if (i2 < 0) {
          if (x !== void 0) arr.push(x);
        } else if (x === void 0) arr.splice(i2, 1);
        else arr[i2] = x;
        return arr;
      }
    };
  }
  const index2 = { list: "item", steps: null, tokens: null, paths: null, refs: null, table: "row" };
  if (!s || !(s.kind in index2) || !/^\d+$/.test(seg.id)) throw bad();
  const i = Number(seg.id);
  const child = s.kind === "list" ? s.item : s.kind === "table" ? { kind: "row", of: s } : null;
  return {
    s: child,
    get: (v) => Array.isArray(v) ? v[i] : void 0,
    put: (v, x) => {
      const arr = [...v ?? []];
      if (i > arr.length || i === arr.length && x === void 0) throw new TypeError(`path ${JSON.stringify(path3)}: index ${i} is past the end`);
      if (x === void 0) arr.splice(i, 1);
      else arr[i] = x;
      return arr;
    }
  };
}
function childKeys(s) {
  switch (s.kind) {
    case "doc": {
      const out = { title: s.title };
      if (s.intro) out.intro = s.intro;
      if (s.sections) for (const [name, sub] of s.sections.entries) out[name] = sub;
      if (s.body) out.body = s.body;
      return out;
    }
    case "section":
      return { ...s.heading.inline.parts, ...s.fields ? s.fields.fields : {}, ...s.body ? { body: s.body } : {} };
    case "fields":
      return s.fields;
    case "inline":
      return s.parts;
    case "task":
      return { done: null, ...s.of.item.parts, ...s.of.fields ? s.of.fields.fields : {} };
    case "row":
      return s.of.columns;
    default:
      return null;
  }
}
function resolve(schema, value, segs, path3) {
  let s = schema;
  let v = value;
  for (const seg of segs) {
    const st = step(s, seg, path3);
    v = st.get(v);
    s = st.s;
  }
  return v;
}
function assign(s, v, segs, x, path3) {
  if (segs.length === 0) return x;
  const st = step(s, segs[0], path3);
  return st.put(v, assign(st.s, st.get(v), segs.slice(1), x, path3));
}
function get(input, schema, path3) {
  const segs = parsePath(path3);
  const { value } = open(input, schema, "get");
  return resolve(schema, value, segs, path3);
}
function set(input, schema, path3, value) {
  const segs = parsePath(path3);
  const o = open(input, schema, "set");
  const after = assign(schema, o.value, segs, value, path3);
  const edits = [];
  patchDoc(o, schema, o.value, after, edits);
  edits.sort((a, b) => a.start - b.start || a.end - b.end);
  const eol = o.source.eol;
  let text5 = "";
  let at = 0;
  for (const e of edits) {
    text5 += o.source.text.slice(at, e.start) + withEol(e.text, eol);
    at = e.end;
  }
  text5 += o.source.text.slice(at);
  const full = encode(o.source, text5);
  const back = readWithRegions(full, schema).result;
  if (back.errors.length > 0) throw new DocumentError(`set: the result would not read cleanly`, back.errors);
  if (!sameValue(back.value, after)) throw new DocumentError(`set: the result would not read back as the value given`, []);
  return {
    text: full,
    edits: edits.map((e) => ({ range: { start: o.ctx.point(e.start), end: o.ctx.point(e.end) }, replacement: withEol(e.text, eol) }))
  };
}
var replace2 = (E, start, end, text5) => E.push({ start, end, text: text5 });
var insertAfter = (E, at, text5) => E.push({ start: at, end: at, text: "\n\n" + text5 });
function removeBlock(o, E, start, end) {
  let s = start;
  while (s > 0 && /[ \t\r\n]/.test(o.ctx.text[s - 1])) s--;
  E.push({ start: s, end, text: "" });
}
function patchDoc(o, schema, a, b, E) {
  const { ctx } = o;
  const L = docLayout(ctx, schema, o.tree);
  if (!sameValue(a.title, b.title)) {
    const sp = spanOf(L.title);
    replace2(E, sp.start, sp.end, b.title === void 0 ? "" : textMd(b.title));
  }
  let last = endOf(L.title);
  if (schema.intro) patchSlot(o, schema.intro, L.intro, a.intro, b.intro, last, E);
  last = endOfNodes2(L.between, endOfNodes2(L.intro, last));
  if (schema.sections) {
    const byName = new Map(L.groups.map((g) => [g.name, g]));
    for (const [name, sub] of schema.sections.entries) {
      const g = byName.get(name);
      if (!g) {
        if (b[name] !== void 0) insertAfter(E, last, blocks(["## " + name, regionMd(sub, b[name])]));
        continue;
      }
      const end = endOfNodes2(g.nodes, endOf(g.h));
      if (b[name] === void 0 && a[name] !== void 0) removeBlock(o, E, startOf(g.h), end);
      else patchSlot(o, sub, g.nodes, a[name], b[name], endOf(g.h), E);
      last = end;
    }
  }
  if (schema.body) patchSlot(o, schema.body, L.bodyNodes, a.body, b.body, last, E);
}
function patchSlot(o, s, nodes, a, b, anchor, E) {
  if (sameValue(a, b)) return;
  if (b === void 0) {
    if (nodes.length) removeBlock(o, E, startOf(nodes[0]), endOf(nodes[nodes.length - 1]));
  } else if (a === void 0) insertAfter(E, endOfNodes2(nodes, anchor), regionMd(s, b));
  else patchRegion(o, s, nodes, a, b, anchor, E);
}
function patchRegion(o, s, nodes, a, b, anchor, E) {
  const ctx = o.ctx;
  const main = nodes.filter((n) => !commentKind(ctx, n));
  switch (s.kind) {
    case "prose":
      return replace2(E, startOf(nodes[0]), endOf(nodes[nodes.length - 1]), textMd(b));
    case "text": {
      const sp = spanOf(
        /** @type {import('mdast').Paragraph} */
        main[0]
      );
      return replace2(E, sp.start, sp.end, textMd(b));
    }
    case "code":
      return replace2(E, startOf(main[0]), endOf(main[0]), codeMd(b));
    case "fields":
      if (main.length === 0) return insertAfter(E, endOfNodes2(nodes, anchor), fieldsMd(s, b, ""));
      return patchFields(
        o,
        s,
        /** @type {List} */
        main[0],
        a,
        b,
        void 0,
        E
      );
    case "list":
      return patchItems(
        o,
        s,
        /** @type {List} */
        main[0],
        a,
        b,
        E
      );
    case "checklist":
      return patchTasks(
        o,
        s,
        /** @type {List} */
        main[0],
        a,
        b,
        E
      );
    case "steps":
      return patchSteps(o, main, a, b, E);
    case "table":
      return patchRows(
        o,
        s,
        /** @type {import('mdast').Table} */
        main[0],
        a,
        b,
        E
      );
    default:
      return patchRepeat(o, s, nodes, a, b, anchor, E);
  }
}
function unitOf(ctx, it, key, i) {
  const start = startOf(it);
  let ls = start;
  while (ls > 0 && ctx.text[ls - 1] !== "\n" && ctx.text[ls - 1] !== "\r") ls--;
  const prefix = ctx.text.slice(ls, start);
  const next = (c2, ch) => ch === "	" ? c2 + 4 - c2 % 4 : c2 + 1;
  const at = [...prefix].reduce(next, 0);
  let c = at + 1;
  for (let k = start + 1; ctx.text[k] === " " || ctx.text[k] === "	"; k++) c = next(c, ctx.text[k]);
  const content3 = c - at - 1 >= 1 && c - at - 1 <= 4 ? c : at + 2;
  return { key, start, end: endOf(it), ls, prefix, marker: ctx.text[start], ind: prefix + " ".repeat(content3 - at), i };
}
function patchCollection(E, units, keys, how) {
  if (how.ordered) {
    const before2 = new Set(units.map((u) => u.key));
    const now = new Set(keys);
    keys = keys.map((k, j) => !before2.has(k) && units[j] && !now.has(units[j].key) ? units[j].key : k);
  }
  const at = new Map(keys.map((k, j) => [k, j]));
  const kept = units.filter((u) => at.has(u.key));
  const order = kept.map((u) => (
    /** @type {number} */
    at.get(u.key)
  ));
  if (kept.length === 0) return how.whole(false);
  if (how.ordered && order.some((j, i) => i > 0 && j < order[i - 1])) return how.whole(true);
  for (let i = 0; i < units.length; ) {
    if (at.has(units[i].key)) {
      i++;
      continue;
    }
    let j = i;
    while (j < units.length && !at.has(units[j].key)) j++;
    if (j < units.length) E.push({ start: how.lines ? units[i].ls : units[i].start, end: how.lines ? units[j].ls : units[j].start, text: "" });
    else E.push({ start: units[i - 1].end, end: units[j - 1].end, text: "" });
    i = j;
  }
  for (const u of kept) how.patch(
    u,
    /** @type {number} */
    at.get(u.key)
  );
  const old = new Map(kept.map((u) => [u.key, u]));
  const first = units.find((u) => at.has(u.key));
  let near;
  let before = [];
  keys.forEach((k, j) => {
    const u = old.get(k);
    if (u) {
      near = u;
      return;
    }
    const text5 = how.make(j, near ?? /** @type {Unit} */
    first);
    if (near) {
      E.push({ start: near.end, end: near.end, text: how.lines ? "\n" + near.prefix + near.marker + " " + text5 : "\n\n" + text5 });
    } else {
      before.push(text5);
    }
  });
  if (before.length > 0 && first) {
    const sep = how.lines ? "\n" + first.prefix : "\n\n";
    const text5 = before.map((t) => how.lines ? first.marker + " " + t : t).join(sep) + sep;
    E.push({ start: first.start, end: first.start, text: text5 });
  }
}
function patchFields(o, fs, list4, a, b, nestedAfter, E) {
  const ctx = o.ctx;
  const keys = Object.keys(fs.fields).filter((k) => b[k] !== void 0);
  if (keys.length === 0) {
    if (nestedAfter === void 0) removeBlock(o, E, startOf(list4), endOf(list4));
    else E.push({ start: nestedAfter, end: endOf(list4), text: "" });
    return;
  }
  const spans = /* @__PURE__ */ new Map();
  const units = list4.children.map((it, i) => {
    const para = (
      /** @type {import('mdast').Paragraph} */
      it.children[0]
    );
    const label = (
      /** @type {import('./schema/blocks.js').Label} */
      parseLabel(ctx, para)
    );
    const key = normalizeName(label.name);
    spans.set(key, afterSpace(ctx, label.rest, label.end, endOf(para)).span);
    return unitOf(ctx, it, key, i);
  });
  patchCollection(E, units, keys, {
    lines: true,
    ordered: false,
    patch: (u) => {
      if (sameValue(a[u.key], b[u.key])) return;
      const sp = spans.get(u.key);
      replace2(E, sp.start, sp.end, fieldValueMd(fs.fields[u.key], b[u.key], u.ind));
    },
    make: (j, near) => `**${keys[j]}:** ${fieldValueMd(fs.fields[keys[j]], b[keys[j]], near.prefix + "  ")}`,
    whole: () => replace2(E, startOf(list4), endOf(list4), fieldsMd(fs, b, unitOf(ctx, list4.children[0], "", 0).prefix))
  });
}
function patchItems(o, s, list4, a, b, E) {
  const units = list4.children.map((it, i) => unitOf(o.ctx, it, String(i), i));
  byIndex(E, units, a, b, {
    patch: (u, v) => {
      const sp = spanOf(
        /** @type {import('mdast').Paragraph} */
        list4.children[u.i].children[0]
      );
      replace2(E, sp.start, sp.end, spanMd(s.item, v, u.ind));
    },
    make: (v, u) => "\n" + u.prefix + u.marker + " " + spanMd(s.item, v, u.prefix + "  ")
  });
}
function byIndex(E, units, a, b, how) {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (!sameValue(a[i], b[i])) how.patch(units[i], b[i]);
  const last = units[units.length - 1];
  if (b.length > a.length) E.push({ start: last.end, end: last.end, text: b.slice(a.length).map((v) => how.make(v, last)).join("") });
  if (b.length < a.length) E.push({ start: units[b.length - 1]?.end ?? units[0].start, end: last.end, text: "" });
}
function patchSteps(o, paras, a, b, E) {
  const units = paras.map((p) => ({ start: startOf(p), end: endOf(p) }));
  byIndex(E, units, a, b, {
    patch: (u, v) => replace2(E, u.start, u.end, stepMd(v[0], v[1])),
    make: (v) => "\n\n" + stepMd(v[0], v[1])
  });
}
function patchRows(o, s, table2, a, b, E) {
  const rows = table2.children.slice(1);
  const units = rows.length ? rows.map((r) => ({ start: startOf(r), end: endOf(r) })) : [{ start: endOf(table2), end: endOf(table2) }];
  if (rows.length && b.length === 0) {
    let s0 = startOf(rows[0]);
    while (/[ \t\r\n]/.test(o.ctx.text[s0 - 1])) s0--;
    return replace2(E, s0, endOf(rows[rows.length - 1]), "");
  }
  byIndex(E, units, a, b, {
    patch: (u, v) => replace2(E, u.start, u.end, rowMd(s, v)),
    make: (v) => "\n" + rowMd(s, v)
  });
}
function patchTasks(o, s, list4, a, b, E) {
  const ctx = o.ctx;
  const parts = s.item.parts;
  const units = list4.children.map((it, i) => unitOf(ctx, it, String(idOf(parts, a[i])), i));
  const keys = b.map((t) => String(idOf(parts, t)));
  patchCollection(E, units, keys, {
    lines: true,
    ordered: true,
    patch: (u, j) => patchTask(o, s, list4.children[u.i], u, a[u.i], b[j], E),
    make: (j, near) => taskMd(s, b[j], near.prefix).slice(2),
    whole: () => replace2(E, startOf(list4), endOf(list4), b.map((t) => taskMd(s, t, units[0].prefix)).join("\n" + units[0].prefix))
  });
}
function patchTask(o, s, it, u, a, b, E) {
  const para = (
    /** @type {import('mdast').Paragraph} */
    it.children[0]
  );
  if (a.done !== b.done) {
    const box = u.start + /** @type {RegExpExecArray} */
    /^[-*+][ \t]+\[/.exec(o.ctx.text.slice(u.start))[0].length;
    replace2(E, box, box + 1, b.done ? "x" : " ");
  }
  const pk = Object.keys(s.item.parts);
  if (!sameValue(pick(a, pk), pick(b, pk))) {
    const sp = spanOf(para);
    replace2(E, sp.start, sp.end, spanMd(s.item, pick(b, pk), u.ind));
  }
  if (!s.fields) return;
  const fk = Object.keys(s.fields.fields);
  const fa = pick(a, fk);
  const fb = pick(b, fk);
  if (sameValue(fa, fb)) return;
  const nested = it.children[1];
  if (nested?.type === "list") patchFields(o, s.fields, nested, fa, fb, endOf(para), E);
  else E.push({ start: endOf(para), end: endOf(para), text: "\n" + u.ind + fieldsMd(s.fields, fb, u.ind) });
}
function patchRepeat(o, s, nodes, a, b, anchor, E) {
  const ctx = o.ctx;
  const sec = s.section;
  const parts = sec.heading.inline.parts;
  const { groups } = groupEntries.call(s, ctx, nodes);
  const units = groups.map((g, i) => {
    const start = startOf(g.h);
    return { key: String(idOf(parts, a[i])), start, end: endOfNodes2(g.nodes, endOf(g.h)), ls: start, prefix: "", marker: "", ind: "", i };
  });
  const keys = b.map((e) => String(idOf(parts, e)));
  patchCollection(E, units, keys, {
    lines: false,
    ordered: true,
    patch: (u, j) => patchEntry(o, sec, groups[u.i], a[u.i], b[j], E),
    make: (j) => entryMd(sec, b[j]),
    // Entries replaced together take their comments with them, as a removed entry does; comments before the first
    // entry stay. Entries that only change order would lose theirs, so set refuses (keepsComments).
    whole: (moved) => {
      if (b.length === 0) return removeBlock(o, E, startOf(nodes[0]), endOf(nodes[nodes.length - 1]));
      if (units.length === 0) return insertAfter(E, endOfNodes2(nodes, anchor), regionMd(s, b));
      const start = units[0].start;
      const end = units[units.length - 1].end;
      if (moved) keepsComments(o, start, end);
      replace2(E, start, end, regionMd(s, b));
    }
  });
}
function keepsComments(o, start, end) {
  const free = o.regions.filter((r) => r.free);
  for (
    const n of
    /** @type {Block[]} */
    o.tree.children
  ) {
    const s = startOf(n);
    if (s < start || s >= end || !commentKind(o.ctx, n) || free.some((r) => r.start <= s && s < r.end)) continue;
    throw new DocumentError("set: this change rewrites a part of the document that holds an HTML comment, which would be lost; edit it by hand", []);
  }
}
function patchEntry(o, sec, g, a, b, E) {
  const hk = Object.keys(sec.heading.inline.parts);
  if (!sameValue(pick(a, hk), pick(b, hk))) {
    const sp = spanOf(g.h);
    replace2(E, sp.start, sp.end, headMd(sec, b));
  }
  const { hasList, fieldNodes, bodyNodes } = splitEntry.call(sec, o.ctx, g.nodes);
  if (sec.fields) {
    const fk = Object.keys(sec.fields.fields);
    const fa = pick(a, fk);
    const fb = pick(b, fk);
    if (sameValue(fa, fb)) {
    } else if (!hasList) insertAfter(E, endOf(g.h), fieldsMd(sec.fields, fb, ""));
    else if (Object.keys(fb).length === 0) removeBlock(o, E, startOf(fieldNodes[0]), endOf(fieldNodes[fieldNodes.length - 1]));
    else patchFields(
      o,
      sec.fields,
      /** @type {List} */
      fieldNodes[fieldNodes.length - 1],
      fa,
      fb,
      void 0,
      E
    );
  }
  if (sec.body) patchSlot(o, sec.body, bodyNodes, a.body, b.body, endOfNodes2(fieldNodes, endOf(g.h)), E);
}

// src/schema/index.js
var schema_exports = {};
__export(schema_exports, {
  checklist: () => checklist,
  code: () => code3,
  command: () => command,
  doc: () => doc,
  fields: () => fields,
  heading: () => heading,
  inline: () => inline,
  list: () => list3,
  oneOf: () => oneOf,
  path: () => path2,
  paths: () => paths,
  prose: () => prose,
  ref: () => ref,
  refs: () => refs,
  repeat: () => repeat,
  section: () => section,
  sections: () => sections,
  steps: () => steps,
  table: () => table,
  text: () => text4,
  token: () => token,
  tokens: () => tokens
});

// src/project.js
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join as join2, posix } from "node:path";
import { pathToFileURL } from "node:url";
var CONFIG_NAME = "typed-markdown.config.js";
var CONFIG_NAMES = [CONFIG_NAME, "typed-markdown.config.mjs"];
var ConfigError = class extends Error {
  /** @param {string} message */
  constructor(message) {
    super(message);
    this.name = "ConfigError";
  }
};
var Project = class {
  /** @param {Kind[]} kinds */
  constructor(kinds) {
    this.kinds = kinds;
  }
  /** @param {string} name */
  kind(name) {
    return this.kinds.find((k) => k.name === name);
  }
  /** The names of the kinds whose globs match a file. @param {string} file  relative to the root, with "/" */
  kindsOf(file) {
    return this.kinds.filter((k) => k.res.some((re) => re.test(file))).map((k) => k.name);
  }
};
function findConfig(dir) {
  let d = dir;
  for (; ; ) {
    const found = CONFIG_NAMES.filter((n) => existsSync(join2(d, n)));
    if (found.length > 1) throw new ConfigError(`${d} has both ${found.join(" and ")}; keep one`);
    if (found.length === 1) return join2(d, found[0]);
    if (dirname(d) === d) return void 0;
    d = dirname(d);
  }
}
async function loadConfig(file) {
  if (!existsSync(file)) throw new ConfigError(`no config file at ${file}`);
  let mod;
  try {
    mod = await import(pathToFileURL(file).href);
  } catch (e) {
    throw new ConfigError(`${file}: ${/** @type {Error} */
    e.message}`);
  }
  if (!("default" in mod)) throw new ConfigError(`${file}: the config has no default export`);
  return { project: normalizeConfig(mod.default), root: dirname(file) };
}
function normalizeConfig(config) {
  if (config instanceof Project) return config;
  let raw = (
    /** @type {any} */
    config
  );
  if (typeof raw === "function") {
    try {
      raw = raw(schema_exports);
    } catch (e) {
      throw new ConfigError(`the config function threw: ${/** @type {Error} */
      e.message}`);
    }
  }
  if (!raw || typeof raw !== "object" || !raw.kinds || typeof raw.kinds !== "object" || Array.isArray(raw.kinds)) {
    throw new ConfigError("the config must be { kinds: { <name>: { match, schema } } }");
  }
  const kinds = [];
  for (const [name, k] of Object.entries(raw.kinds)) {
    if (name === "") throw new ConfigError("a kind needs a name");
    if (!k || typeof k !== "object") throw new ConfigError(`kind "${name}": expected { match, schema }`);
    const match = typeof k.match === "string" ? [k.match] : k.match;
    if (!Array.isArray(match) || match.length === 0 || !match.every((m) => typeof m === "string" && m !== "")) {
      throw new ConfigError(`kind "${name}": match must be a glob or a non-empty array of globs`);
    }
    if (!k.schema || k.schema.kind !== "doc") throw new ConfigError(`kind "${name}": schema must be a doc()`);
    kinds.push({ name, match, res: match.map((m) => globToRegExp(m, name)), schema: k.schema });
  }
  const project = new Project(kinds);
  for (const k of kinds) {
    for (const s of schemaNodes(k.schema)) {
      if (s.kind !== "ref" && s.kind !== "refs") continue;
      const t = project.kind(s.docKind);
      if (!t) throw new ConfigError(`kind "${k.name}": a ${s.kind}() names the unknown kind "${s.docKind}"`);
      collection(t, s.field);
    }
  }
  return project;
}
function schemaNodes(schema) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  const walk = (x) => {
    if (!x || typeof x !== "object" || seen.has(x)) return;
    seen.add(x);
    if (typeof x.kind === "string") out.push(x);
    for (const v of Object.values(x)) walk(v);
  };
  walk(schema);
  return out;
}
function collection(kind, field) {
  const isColl = (s) => s?.kind === "repeat" || s?.kind === "checklist";
  if (field !== void 0) {
    let s = kind.schema;
    let segs;
    try {
      segs = parsePath(field);
      for (const seg of segs) s = step(s, seg, field).s;
    } catch {
      segs = void 0;
    }
    if (!segs || !isColl(s)) throw new ConfigError(`kind "${kind.name}" has no repeat or checklist at "${field}"`);
    return { segs, coll: s };
  }
  const found = Object.entries(
    /** @type {Record<string, any>} */
    childKeys(kind.schema)
  ).filter(([, c]) => isColl(c)).map(([k]) => k);
  if (found.length !== 1) {
    throw new ConfigError(`kind "${kind.name}" has ${found.length === 0 ? "no repeat or checklist" : `several (${found.join(", ")})`}: give the ref a field`);
  }
  return collection(kind, found[0]);
}
function globToRegExp(glob, kind = "") {
  if (glob.startsWith("/") || glob.split("/").some((seg) => seg === "" || seg === "." || seg === "..")) {
    throw new ConfigError(`kind "${kind}": the glob "${glob}" must be a relative path without empty, "." or ".." segments`);
  }
  const segs = glob.split("/");
  let re = "";
  segs.forEach((seg, i) => {
    const last = i === segs.length - 1;
    if (seg === "**") {
      re += last ? ".*" : "(?:[^/]+/)*";
      return;
    }
    if (seg.includes("**")) throw new ConfigError(`kind "${kind}": "**" must be a whole segment in "${glob}"`);
    for (const c of seg) re += c === "*" ? "[^/]*" : c === "?" ? "[^/]" : c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (!last) re += "/";
  });
  return new RegExp(`^${re}$`);
}
function listFiles(root) {
  const out = [];
  const walk = (rel) => {
    for (const d of readdirSync(join2(root, rel), { withFileTypes: true })) {
      if (d.name.startsWith(".") || d.name === "node_modules") continue;
      const p = rel ? `${rel}/${d.name}` : d.name;
      if (d.isDirectory()) walk(p);
      else if (d.isFile()) out.push(p);
    }
  };
  walk("");
  return out.sort((a, b) => a < b ? -1 : 1);
}
function projectFiles(config, root) {
  const project = normalizeConfig(config);
  return listFiles(root).map((file) => ({ file, kinds: project.kindsOf(file) })).filter((f) => f.kinds.length > 0);
}
function existsExact(root, rel) {
  if (rel === ".") return true;
  let dir = root;
  for (const seg of rel.split("/")) {
    let names;
    try {
      names = readdirSync(dir);
    } catch {
      return false;
    }
    if (!names.includes(seg)) return false;
    dir = join2(dir, seg);
  }
  return true;
}
var START = { line: 1, column: 1, offset: 0 };
function checkProject(config, root, opts = {}) {
  const project = normalizeConfig(config);
  const docs = readProject(project, root);
  for (const d of docs) checkLinks(project, root, docs, d);
  const only = opts.files && new Set(opts.files);
  return docs.filter((d) => !only || only.has(d.file)).flatMap((d) => sortErrors(d.errors));
}
function readProject(project, root) {
  return projectFiles(project, root).map(({ file, kinds }) => {
    if (kinds.length > 1) {
      const err = {
        code: "ambiguous-match",
        file,
        range: { start: START, end: START },
        path: "",
        message: `the file is matched by ${kinds.length} kinds: ${kinds.map((k) => `"${k}"`).join(", ")}; each file needs exactly one`,
        found: kinds.join(", ")
      };
      return { file, kinds, errors: [err], clean: false, links: [] };
    }
    const kind = (
      /** @type {Kind} */
      project.kind(kinds[0])
    );
    const { result, ctx } = readWithRegions(readFileSync(join2(root, file)), kind.schema, { file });
    return { file, kinds, value: result.value, errors: result.errors, clean: result.errors.length === 0, links: ctx.links, ctx };
  });
}
function checkLinks(project, root, docs, d) {
  const ctx = d.ctx;
  if (!ctx) return;
  const report = (code4, l, message, extra = {}) => {
    const err = { code: code4, file: d.file, range: { start: ctx.point(l.start), end: ctx.point(l.end) }, path: l.path, message };
    if (extra.found !== void 0) err.found = extra.found;
    if (extra.fix !== void 0) err.fix = { range: err.range, replacement: extra.fix };
    d.errors.push(err);
  };
  const dir = posix.dirname(d.file);
  for (const l of d.links) {
    const s = l.schema;
    if (s.kind === "path" || s.kind === "paths") {
      if (!s.exists) continue;
      const base = s.relativeTo === "file" ? dir : ".";
      const rel = posix.normalize(posix.join(base, l.value));
      if (l.value.startsWith("/") || /^[A-Za-z]:/.test(l.value) || rel === ".." || rel.startsWith("../")) {
        report("missing-path", l, `"${l.value}" is outside the project`, { found: l.value });
      } else if (!existsExact(root, rel)) {
        const where = s.relativeTo === "file" ? `in ${dir}/` : "in the project";
        report("missing-path", l, `"${l.value}" does not exist ${where}`, { found: l.value });
      }
      continue;
    }
    const kind = (
      /** @type {Kind} */
      project.kind(s.docKind)
    );
    const targets = docs.filter((t) => t.kinds.includes(kind.name) && (s.scope === "project" || posix.dirname(t.file) === dir));
    if (targets.some((t) => !t.clean)) {
      continue;
    }
    const ids = new Set(targets.flatMap((t) => idsOf(kind, s.field, t.value)));
    if (ids.has(l.value)) continue;
    const scope = s.scope === "directory" ? ` in ${dir}/` : "";
    if (targets.length === 0) {
      report("dangling-ref", l, `no "${kind.name}" document${scope} to hold "${l.value}"`, { found: l.value });
      continue;
    }
    const near = suggest(l.value, ids);
    report("dangling-ref", l, `no "${kind.name}" entry${scope} has the id "${l.value}"${near ? `. Did you mean "${near}"?` : ""}`, {
      found: l.value,
      ...near !== void 0 && { fix: tokenMd(near) }
    });
  }
}
function idsOf(kind, field, value) {
  const { segs, coll } = collection(kind, field);
  const parts = coll.kind === "repeat" ? coll.section.heading.inline.parts : coll.item.parts;
  const entries = resolve(kind.schema, value, segs, field ?? "") ?? [];
  return entries.map((e) => idOf(parts, e));
}
export {
  CONFIG_NAME,
  CONFIG_NAMES,
  ConfigError,
  DocumentError,
  Project,
  card,
  check,
  checkProject,
  checklist,
  code3 as code,
  command,
  decode,
  doc,
  encode,
  example,
  fields,
  findConfig,
  format,
  get,
  globToRegExp,
  heading,
  inline,
  isSuspicious,
  lineStartsOf,
  list3 as list,
  listFiles,
  loadConfig,
  normalizeConfig,
  oneOf,
  parse2 as parse,
  path2 as path,
  paths,
  pointAt,
  print,
  projectFiles,
  prose,
  read,
  ref,
  refs,
  repeat,
  section,
  sections,
  set,
  steps,
  table,
  template,
  text4 as text,
  token,
  tokens
};
