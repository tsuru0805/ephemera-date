// Long words on the papers (0.1.1): the pure layout rules — bookshelf spine, route rows, the box's first page.
// 回忆式约会(App):一叠照片只认不挂站的、两种摆法的判定、平时零加号/编辑态才有空位、「我先写一样」只列她能写的三样、
// 信页与回信、拆开报引擎(本机拆过引擎没记=补报)、补记页「这次的照片」进草稿。
jest.mock("@react-native-async-storage/async-storage", () => require("@react-native-async-storage/async-storage/jest/async-storage-mock"));
jest.mock("react-native-reanimated", () => ({
  ...require("react-native-reanimated/mock"),
  useSharedValue: (init: unknown) => require("react").useRef({ value: init }).current,
  withTiming: (to: unknown) => to, withSpring: (to: unknown) => to, withDelay: (_d: number, a: unknown) => a, withRepeat: (a: unknown) => a,
}));
jest.mock("@shopify/react-native-skia", () => {
  const { View } = require("react-native");
  const Pass = ({ children }: { children?: unknown }) => <View>{children as never}</View>;
  const stub: object = new Proxy(function () {}, { get: (_t, k) => (k === "then" ? undefined : stub), apply: () => stub });
  return new Proxy({ Skia: stub, vec: (x: number, y: number) => ({ x, y }), useImage: () => null, useFont: () => null }, { get: (t: Record<string, unknown>, k: string) => (k in t ? t[k] : k === "__esModule" ? true : Pass) });
});
jest.mock("expo-linear-gradient", () => ({ LinearGradient: () => null }));
jest.mock("react-native-keyboard-controller", () => ({ useReanimatedKeyboardAnimation: () => ({ height: { value: 0 }, progress: { value: 0 } }) }));
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
jest.mock("../../fonts", () => ({ F: new Proxy({}, { get: (_t, k) => String(k) }), usePosterFonts: () => ({ ready: true, error: null }) }));
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true };
jest.mock("expo-router", () => ({ useFocusEffect: (fn: () => void) => require("react").useEffect(fn, []),
  useLocalSearchParams: () => ({ id: "7" }), useRouter: () => mockRouter }));
jest.mock("../../lib/storage", () => ({ storage: { getBase: async () => "http://gw.test", getToken: async () => "tok" } }));

import { flatLayout, BOX_PAGE_MIN_H, FLAT_QUOTE_MIN_TOP, quoteSize, contractLayout, CONTRACT_H } from "./BoxScreen";
import { replyTilt } from "./Keepsakes";
import { shownText } from "./components";
import { spineLayout, SPINE_EN_MIN } from "./ShelfScreen";
import { routeRowH, RT_ROW, RT_GAP, stampRevealed, sleeveSlideT } from "./boxMotion";
import { prepHeightFor } from "./PrepCard";

describe("bookshelf spine: the Chinese title is set whole, the English script gets the rest", () => {
  test("a short spine with a long title in both: Chinese whole, English box = what is left, never wider than its room", () => {
    const h = 346, en = "Two Hundred and Fifty".length * 30 * 0.38;
    const l = spineLayout("第二百五十天", en, h);
    expect(l.zh).toBe("第二百五十天");
    expect(l.enBox).toBe(h - 52 - 94 - 8 - 6 * 12);
    expect(l.enBox).toBeGreaterThanOrEqual(en * SPINE_EN_MIN);
  });
  test("no Chinese title: the English has the whole run (as before: h - 140)", () => {
    expect(spineLayout(null, 200, 400)).toEqual({ zh: "", enBox: 260 });
  });
  test("Chinese too long for the English to stay readable: the Chinese is cut, ending in ⋯, and the two never overlap", () => {
    const h = 346, en = 400;
    const l = spineLayout("这是一个非常非常非常长的中文名字一共有二十个字", en, h);
    expect(l.zh.endsWith("⋯")).toBe(true);
    expect([...l.zh].length * 12 + l.enBox).toBeLessThanOrEqual(h - 52 - 94 - 8);
    expect(l.enBox).toBe(Math.ceil(en * SPINE_EN_MIN));
  });
});

describe("route page rows: as tall as the tallest stop's words", () => {
  test("few words: the prototype's 214", () => { expect(routeRowH([120, 0, 140])).toBe(RT_ROW); });
  test("a long place and clue: that stop's column + the gap, for every row", () => { expect(routeRowH([120, 260.4])).toBe(261 + RT_GAP); });
  test("the line and the stamps follow the row height", () => {
    expect(stampRevealed(300 - 2, 1, 300)).toBe(true);
    expect(stampRevealed(300 - 3, 1, 300)).toBe(false);
    expect(sleeveSlideT(0, 600, 214, 1, 300)).toBeCloseTo((600 - 514 - 40) / 230);
  });
});

describe("the box's first page", () => {
  test("the usual prep card (600 tall) keeps the page as it was", () => {
    expect(flatLayout(600, null)).toEqual({ quoteTop: null, need: BOX_PAGE_MIN_H });
    expect(flatLayout(null, null).need).toBe(BOX_PAGE_MIN_H);
  });
  test("a longer prep card makes the page longer by as much", () => {
    expect(flatLayout(800, null).need).toBe(582 + 400 + 12 + 24);   // a longer card: the page reaches its foot (codex: the last rows were under the bar)
    expect(flatLayout(600, null).need).toBe(BOX_PAGE_MIN_H);
  });
  test("the quote (no contract) sits under every paper, and the page reaches below it", () => {
    const l = flatLayout(600, 38);
    expect(l.quoteTop).toBeGreaterThanOrEqual(Math.max(FLAT_QUOTE_MIN_TOP, 582 + 300 + 12));
    expect(l.need).toBeGreaterThanOrEqual(l.quoteTop! + 38);
    const longer = flatLayout(900, 38);
    expect(longer.quoteTop).toBeGreaterThanOrEqual(582 + 450 + 12);
  });
  test("prep paper height from the measured list (never shorter than the usual 600)", () => {
    expect(prepHeightFor(100)).toBe(600);
    expect(prepHeightFor(500)).toBe(116 + 500 + 96);
  });
});

describe("contract page", () => {
  test("a short quote keeps its 44; a long one gets smaller, not under 26", () => {
    expect(quoteSize(["好的同伴", "好的一天"])).toBe(44);
    expect(quoteSize(["雨天", "面", "和你"])).toBe(44);
    const long = quoteSize(["Good company makes a good day and we walked all the way to the end of the river"]);
    expect(long).toBeLessThan(44);
    expect(long).toBeGreaterThanOrEqual(26);
  });
  test("the paper follows the quote, the signature the terms; the page reaches the paper's foot", () => {
    expect(contractLayout(202, 100)).toEqual({ paperTop: 226, sigTop: 322, paperH: 580, need: CONTRACT_H });
    const l = contractLayout(96 + 3 * 56, 460);
    expect(l.paperTop).toBe(96 + 168 + 18);
    expect(l.sigTop).toBe(200 + 460 + 18);
    expect(l.paperH).toBeGreaterThanOrEqual(l.sigTop + 70);
    expect(l.need).toBe(l.paperTop + l.paperH + 44);
  });
});

describe("the reply card stays on the page", () => {
  const reach = (deg: number, h: number, w = 224) => (w / 2) * Math.cos((deg * Math.PI) / 180) + (h / 2) * Math.sin((deg * Math.PI) / 180);
  test("short reply: 4° as designed", () => { expect(replyTilt(176, 150)).toBe(4); });
  test("a long reply leans less, its turned corner inside 390 − 8", () => {
    for (const h of [400, 900, 2400]) {
      const t = replyTilt(h, 150);
      expect(t).toBeLessThan(4);
      expect(150 + 112 + reach(t, h)).toBeLessThanOrEqual(382.01);
    }
  });
});

describe("auto-fit measures the text as drawn", () => {
  test("text-transform", () => {
    expect(shownText("Under the Lanterns", "uppercase")).toBe("UNDER THE LANTERNS");
    expect(shownText("under the lanterns", "capitalize")).toBe("Under The Lanterns");
    expect(shownText("Map", "none")).toBe("Map");
  });
});
