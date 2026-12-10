/// <reference types="jest" />
// Long words on the tickets, the invitation, the late invitation, the telegram and the home envelope (0.1.1):
// the words flow down, the paper grows with them (never cut), a stamp never lies over words.
jest.mock("@react-native-async-storage/async-storage", () => require("@react-native-async-storage/async-storage/jest/async-storage-mock"));
jest.mock("react-native-reanimated", () => ({
  ...require("react-native-reanimated/mock"),
  useSharedValue: (init: unknown) => require("react").useRef({ value: init }).current,
  withTiming: (to: unknown) => to, withSpring: (to: unknown) => to, withDelay: (_d: number, a: unknown) => a, withRepeat: (a: unknown) => a,
  withSequence: (...a: unknown[]) => a[a.length - 1],
}));
jest.mock("@shopify/react-native-skia", () => {
  const { View } = require("react-native");
  const Pass = ({ children }: { children?: unknown }) => <View>{children as never}</View>;
  const stub: object = new Proxy(function () {}, { get: (_t, k) => (k === "then" ? undefined : stub), apply: () => stub });
  return new Proxy({ Skia: stub, vec: (x: number, y: number) => ({ x, y }), useImage: () => null, useFont: () => null }, { get: (t: Record<string, unknown>, k: string) => (k in t ? t[k] : k === "__esModule" ? true : Pass) });
});
jest.mock("expo-linear-gradient", () => ({ LinearGradient: () => null }));
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
jest.mock("../../fonts", () => ({ F: new Proxy({}, { get: (_t, k) => String(k) }), usePosterFonts: () => ({ ready: true, error: null }) }));
jest.mock("../../lib/storage", () => ({ storage: { getBase: async () => "http://gw.test", getToken: async () => "tok" } }));
jest.mock("react-native-gesture-handler", () => {
  const chain: object = new Proxy(function () {}, { get: (_t, k) => (k === "then" ? undefined : () => chain), apply: () => chain });
  return { Gesture: new Proxy({}, { get: () => () => chain }), GestureDetector: ({ children }: { children: unknown }) => children };
});

import TestRenderer, { act, type ReactTestInstance } from "react-test-renderer";
import { StyleSheet, Text } from "react-native";
import type { Plan, Stop } from "../../lib/ephemeraApi";
import { ticketNeed } from "./DayScreen";
import { envelopeNameBox } from "./HiddenPlans";
import { inviteLayout, INVITE_STAMP, INVITE_TABLE_TOP } from "./InviteScreen";
import { lateLayout, LATE_H } from "./LateInvite";
import { DateEventCard, SEAL_ROOM, sealRoom } from "./TelegramCard";
import { grownH, PAPER_SIZES, paperFoot, Ticket, TicketFoot } from "./Tickets";
import { SKINS } from "./theme";
import { ENVELOPE } from "./SealScreen";

global.fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => ({ empty: true, attribution: "" }) })) as unknown as typeof fetch;

const NOTE = "票在我口袋里，座位是 H 排 7 号和 8 号。电影有点长，中途想去洗手间就捏一下我的手。散场以后别急着开灯，我们坐到字幕放完再走，然后沿着河慢慢走回去，路上我想听你讲今天最喜欢的一个瞬间，讲多久都可以，我都在听，一直都在。";
const ADDR = "东京都涩谷区神南一丁目19番11号 2楼 从涩谷站八公口出来过马路直走到第二个路口右转看到红色灯笼就是这一家店";
const placed = (title: string) => ({ title, address: ADDR, lat: 35.66, lng: 139.7, how_to_get: "从涩谷站八公口出来过马路直走到第二个路口右转", walk_path: null,
  leg: { mode: "train", minutes: 25, summary: "坐丸之内线", depart_time: "15:02", fare: 210, ticket_note: "用交通卡就行，不够的话在检票口旁边的机器充值",
    steps: [{ line: "东京地铁副都心线（往和光市方向）各站停车", direction: "和光市方向", board: "涩谷站 地下五层站台", alight: "新宿三丁目站 E 出口", stops: 2 }] } });
const stop = (o: Partial<Stop>): Stop => ({ n: 1, stop_id: 11, kind: "cinema", time: "14:20", stay_until: "16:00", clue: null, note: NOTE, her_line: null,
  place: placed("老电影院 二号厅 靠河那一边的小放映室"), ...o } as Stop);
const plan = (o: Partial<Plan> = {}): Plan => ({ id: 13, paper_no: "1208", title_en: "Under the Lanterns\nOn a Rainy Day", date: "2026-12-08", color: "rose",
  status: "live", stops: [stop({})], prep: [], contract: null, card: null, quote: null, sent_at: null, closed_at: null, cancelled_at: null, invite: null, ...o } as Plan);
const P = SKINS.ivory;
const flat = (x: ReactTestInstance) => (StyleSheet.flatten(x.props.style) ?? {}) as Record<string, unknown>;
const byId = (r: TestRenderer.ReactTestRenderer, id: string) => r.root.findAll((x: ReactTestInstance) => x.props.testID === id && typeof x.type !== "string", { deep: false });
/** renderers to take down after each test (FitText re-measures on timers; unmounted, it stops) */
const mounted: TestRenderer.ReactTestRenderer[] = [];
afterEach(async () => { await act(async () => { mounted.splice(0).forEach((r) => r.unmount()); }); });
const layout = (height: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width: 300, height } } });

describe("a paper grows with its words, never shorter than it is drawn", () => {
  test("at its drawn size the sheet asks for what it always did (the table's need)", () => {
    expect(ticketNeed("cinema", paperFoot(18 + PAPER_SIZES.cinema.min + 100))).toBe(ticketNeed("cinema"));
    expect(ticketNeed("dinner", paperFoot(30 + PAPER_SIZES.dinner.min))).toBe(ticketNeed("dinner"));
    expect(ticketNeed("train", paperFoot(40 + PAPER_SIZES.train.min))).toBe(ticketNeed("train"));
    expect(ticketNeed("shop", paperFoot(18 + PAPER_SIZES.shop.min))).toBe(ticketNeed("shop"));
  });
  test("a longer paper asks for exactly its growth", () => {
    expect(ticketNeed("dinner", paperFoot(30 + 550))).toBe(ticketNeed("dinner") + 80);
  });
  test("grownH: drawn size until measured or while the words are short; the words' foot + margin when longer", () => {
    expect(grownH(470, 40, null, 30)).toBe(470);
    expect(grownH(470, 40, 400, 30)).toBe(470);
    expect(grownH(470, 40, 480.2, 30)).toBe(551);
  });
});

describe("tickets with long words (rendered): nothing cut, the paper follows the measured words", () => {
  async function mount(paper: "cinema" | "dinner" | "train" | "shop", s: Stop, done = false) {
    const feet: number[] = [];
    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      r = TestRenderer.create(
        <TicketFoot.Provider value={(f) => feet.push(f)}>
          <Ticket plan={plan({ stops: [s] })} s={s} i={0} done={done} P={P} skin="ivory" onCheck={() => {}} paper={paper} />
        </TicketFoot.Provider>);
    });
    mounted.push(r);
    return { r, feet };
  }
  test.each(["cinema", "dinner", "shop"] as const)("%s: his note has no line limit; the title folds to two lines", async (paper) => {
    const { r } = await mount(paper, stop({ kind: paper === "dinner" ? "dinner" : paper === "shop" ? "shopping" : "cinema" }));
    const note = byId(r, "ticket-note-text")[0];
    expect(note.props.children).toBe(NOTE);
    expect(note.props.numberOfLines).toBeUndefined();
    expect(byId(r, "ticket-title")[0].props.numberOfLines).toBe(2);
  });
  test("cinema: the paper (and the stub under it) grows when the words reach further; the sheet is told", async () => {
    const { r, feet } = await mount("cinema", stop({}));
    expect(feet[feet.length - 1]).toBe(paperFoot(18 + 590 + 100));
    await act(async () => { byId(r, "ticket-col")[0].props.onLayout(layout(700)); });
    const H = 30 + 700 + 18;
    expect(feet[feet.length - 1]).toBe(paperFoot(18 + H + 100));
    expect(r.root.findAll((x) => x.props.accessibilityLabel === "往下撕副券" && typeof x.type !== "string", { deep: false }).map((x) => flat(x).top)).toContain(H);
  });
  test("menu: BON APPÉTIT sits under all the words (in the column, after his note), not pinned over them", async () => {
    const { r, feet } = await mount("dinner", stop({ kind: "dinner" }), true);
    const col = byId(r, "ticket-col")[0];
    const stamp = byId(r, "ticket-stamp")[0];
    expect(flat(stamp).position).toBeUndefined();                       // in the flow, not pinned to a corner
    expect(col.findAll((x) => x.props.testID === "ticket-stamp").length).toBeGreaterThan(0);
    expect(col.findAll((x) => x.props.testID === "ticket-note").length).toBeGreaterThan(0);
    await act(async () => { col.props.onLayout(layout(520)); });
    expect(feet[feet.length - 1]).toBe(paperFoot(30 + 40 + 520 + 30));
  });
  test("train: FROM / TO wrap, the arrow keeps its width; the ticket grows and his note follows under it", async () => {
    const s = stop({ kind: "train" });
    const { r } = await mount("train", s);
    const arrow = r.root.findAll((x) => x.props.testID === "ticket-arrow")[0];
    expect(flat(arrow).flexShrink).toBe(0);
    for (const id of ["ticket-from", "ticket-to"]) expect(byId(r, id)[0].props.numberOfLines).toBeUndefined();
    await act(async () => { byId(r, "ticket-col")[0].props.onLayout(layout(460)); });
    const H = 30 + 460 + 24;
    expect(flat(r.root.findAll((x) => x.props.accessibilityLabel === "检票" && typeof x.type !== "string", { deep: false })[0]).height).toBe(H);
    const noteBox = r.root.findAll((x) => typeof x.type === "string" && flat(x).position === "absolute" && flat(x).top === 40 + H + 28);
    expect(noteBox.length).toBeGreaterThan(0);
  });
});

describe("invitation: the table grows, TOP SECRET follows under it, the paper and the buttons move down", () => {
  test("a usual table: everything where it was drawn", () => {
    expect(inviteLayout(null, true)).toEqual({ stampTop: INVITE_STAMP.top, ch: 640, shift: 0 });
    expect(inviteLayout(181, true)).toEqual({ stampTop: INVITE_STAMP.top, ch: 640, shift: 0 });
  });
  test("four short things to bring: the stamp goes under the table (it covered them), the paper grows", () => {
    const l = inviteLayout(247, true);
    expect(l.stampTop).toBe(INVITE_TABLE_TOP + 247 + INVITE_STAMP.gap);
    expect(l.ch).toBe(l.stampTop + INVITE_STAMP.h + 96);
    expect(l.shift).toBe(l.ch - 640);
  });
  test("an open itinerary (no stamp): the paper only grows when the table needs it", () => {
    expect(inviteLayout(250, false).ch).toBe(640);
    expect(inviteLayout(400, false).ch).toBe(INVITE_TABLE_TOP + 400 + 96);
  });
});

describe("late invitation: a tall head pushes the words down", () => {
  test("a short head: the drawn positions (the paper as it always was: the rows' foot under 340)", () => {
    expect(lateLayout(160, 60)).toEqual({ bodyTop: 230, rowsTop: 340, h: Math.max(LATE_H, 340 + 3 * 34 + 150) });
  });
  test("an English name on three lines: the body starts under the head, the rows and the paper follow", () => {
    const l = lateLayout(240, 120);
    expect(l.bodyTop).toBe(44 + 240 + 24);
    expect(l.rowsTop).toBe(l.bodyTop + 120 + 20);
    expect(l.h).toBe(l.rowsTop + 3 * 34 + 150);
  });
});

describe("telegram kept in the box: the seal never lies over the words; 「去看看 ›」 stays one line", () => {
  test("room only where there is a seal", () => {
    expect(sealRoom("close")).toBe(SEAL_ROOM);
    expect(sealRoom("cancel")).toBe(0);
    expect(322 - 12 - SEAL_ROOM).toBeLessThanOrEqual(322 - 12 - 56 - 4);   // the words' right edge is left of the seal
  });
  test("rendered: the name line and the message keep clear, the link does not shrink", async () => {
    let r!: TestRenderer.ReactTestRenderer;
    const ev = { id: 1, plan_id: 13, kind: "close", text: "收进纪念盒了", created_at: 1796000000 } as never;
    await act(async () => { r = TestRenderer.create(<DateEventCard ev={ev} plan={{ id: 13, paper_no: "1208-4", title_en: "A Remarkably Unhurried\nSaturday By The Seaside", date: "2026-12-08" }} />); });
    mounted.push(r);
    const line = r.root.findAll((x) => x.props.testID === "tele-line" && x.type === Text)[0];
    expect(flat(line).marginRight).toBe(12 + SEAL_ROOM);
    const link = r.root.findAll((x) => x.props.testID === "tele-link" && x.type === Text)[0];
    expect(flat(link).flexShrink).toBe(0);
    expect(flat(r.root.findAll((x) => x.props.testID === "tele-foot" && x.type === Text)[0]).flexShrink).toBe(1);
  });
});

describe("home envelope: the name is set inside the envelope, clear of the NEW tag", () => {
  const sc = 124 / ENVELOPE.h, ew = ENVELOPE.w * sc, x0 = (168 - ew) / 2;
  test("both lines inside the envelope, centred on it", () => {
    for (const b of envelopeNameBox(false)) {
      expect(b.left).toBeGreaterThanOrEqual(x0);
      expect(b.left + b.width).toBeLessThanOrEqual(x0 + ew);
      expect(b.left + b.width / 2).toBeCloseTo(84, 5);
    }
  });
  test("with the tag: the second line ends left of the tag, still centred", () => {
    const [a, b] = envelopeNameBox(true);
    expect(a).toEqual(envelopeNameBox(false)[0]);
    expect(b.left + b.width).toBeLessThanOrEqual((168 + ew) / 2 - 12 - 2 + 0.001);
    expect(b.left + b.width / 2).toBeCloseTo(84, 5);
  });
});
