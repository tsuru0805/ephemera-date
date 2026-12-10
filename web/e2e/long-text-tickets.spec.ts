// Long words on the tickets, the invitation, the late invitation, the telegrams and the home envelope (a report from
// someone using the web package): with the engine's longest words (place 30, address 80, how 80, note 120, ticket note
// 40, prep items 30) and with ordinary ones, at 390×844 and 390×610, against a real engine. Each paper: nothing cut,
// no two lines of words laid over each other, no stamp over words, the words inside their paper, the paper on screen
// (the ticket sheet scales to show it whole; the invitation's page scrolls to its last control).
import { type Page, test } from "@playwright/test";
import { ai, clearActive, ENGINE, HER_TOKEN, TZ, wall } from "./engine";
import { drag, expect, RUNS, settle, tapLabel } from "./helpers";

test.skip(!process.env.EPHEMERA_ENGINE, "needs a running engine (EPHEMERA_ENGINE)");

const AUTH = { Authorization: `Bearer ${HER_TOKEN}` };
const idOf = (text: string) => Number(/#(\d+)/.exec(text)?.[1] ?? NaN);
/** a Chinese run of exactly n characters */
const zh = (seed: string, n: number) => seed.repeat(Math.ceil(n / seed.length)).slice(0, n);

const LONG = {
  title_en: "Remarkably Unhurried Day\nBy The Quiet Riverside",
  place: zh("转角那家有一面旧书墙的咖啡馆二楼靠窗的那一桌", 30),
  address: zh("东京都涩谷区神南一丁目十九番十一号二楼从涩谷站八公口出来过马路直走到第二个路口右转", 80),
  how: zh("从涩谷站八公口出来过马路沿着坡道一直往上走到第二个路口右转看到红色灯笼就是", 80),
  note: zh("票在我口袋里座位是H排七号和八号电影有点长中途想去洗手间就捏一下我的手散场以后别急着开灯我们坐到字幕放完再走", 120),
  clue: zh("门口有一棵银杏叶子黄的时候最好看推门进去先别回头", 40),
  ticketNote: zh("用交通卡就行不够的话在检票口旁边的机器充值记得留好收据", 40),
  summary: zh("出面馆右转沿着坡道走到十字路口再左转过两个红绿灯", 60),
};
const PREP_LONG = [
  ...["一双走得久的鞋最好是上次试过的米白色帆布鞋", "那件浅灰色的毛衣和一条软一点的围巾", "薄一点的外套以防傍晚河边风大", "头发扎起来不然戴帽子会乱", "手套"]
    .map((text) => ({ section: "wear", text: text.slice(0, 30) })),
  ...["相机和一卷还没拍完的胶卷记得看电池", "一把折叠伞放在包的侧袋里", "充电宝和数据线", "一件薄外套和一点零钱坐公交用", "上次说好要还我的那本书"]
    .map((text) => ({ section: "bring", text: text.slice(0, 30) })),
];

async function open(title: string, open_itinerary = false): Promise<number> {
  const m = await ai();
  const plan = idOf(await m.call("date_open", { title_en: title, title_zh: "沿河慢慢走", date: wall(0).day, color: "rose", open_itinerary }));
  if (!Number.isFinite(plan)) throw new Error("no plan id");
  return plan;
}
/** stop ids of a draft (not hers to read yet: from the AI's view) */
async function stopIds(plan: number): Promise<number[]> {
  const v = await (await ai()).call("date_view", { plan });
  return [...v.matchAll(/\[stop (\d+)\]/g)].map((x) => Number(x[1]));
}
/** the long date: a menu (cafe), a train, a cinema, a receipt (shopping), a walk — all arrived (can be checked) */
async function writeLong(): Promise<number> {
  const m = await ai();
  if (wall(-120).day !== wall(0).day) throw new Error(`too close to midnight in ${TZ}`);
  const plan = await open(LONG.title_en);
  const S = [
    { kind: "cafe", t: -100 }, { kind: "train", t: -80 }, { kind: "cinema", t: -60 }, { kind: "shopping", t: -40 }, { kind: "walk", t: -20 },
  ];
  for (const [k, s] of S.entries()) {
    await m.call("date_edit", { plan, op: "add_stop", kind: s.kind, time: wall(s.t).hm, stay_until: k === 0 ? wall(s.t + 15).hm : undefined,
      title: LONG.place, address: LONG.address, how_to_get: LONG.how, clue: LONG.clue, note: LONG.note,
      lat: 51.5 + k * 0.002, lng: -0.12 - k * 0.002, ...(k === 0 ? { reveal_at: wall(s.t - 5).hm } : {}) });
  }
  const ids = await stopIds(plan);
  await m.call("date_edit", { plan, op: "set_leg", to_stop: ids[1], mode: "train", minutes: 25, depart_time: wall(-84).hm, fare: 210, needs_ticket: true,
    ticket_note: LONG.ticketNote, summary: LONG.summary,
    steps: [{ line: "东京地铁副都心线往和光市方向各站停车", direction: "和光市方向", board: "涩谷站地下五层副都心线站台", alight: "新宿三丁目站东口出口", stops: 2 }] });
  await m.call("date_edit", { plan, op: "set_leg", to_stop: ids[2], mode: "walk", minutes: 12, summary: LONG.summary });
  await m.call("date_edit", { plan, op: "set_prep", items: PREP_LONG });
  const sent = await m.call("date_send", { plan });
  if (!/寄出/.test(sent)) throw new Error(`not sent: ${sent}`);
  return plan;
}
/** an ordinary date: a 47-character note on the menu, a 57-character one on the cinema ticket, four short things to bring */
async function writeNormal(): Promise<number> {
  const m = await ai();
  const plan = await open("Tea\nAt Five");
  const S = [
    { kind: "dinner", t: -90, title: "巷子里的小面馆", address: "桥头街 6 号", note: "先点两碗招牌面，我已经跟老板说过不要葱了。吃完别急着走，等我一下，我去对面买点东西。" },
    { kind: "cinema", t: -70, title: "老电影院 二号厅", address: "宇田川町 32-12", note: "票在我口袋里，座位是 H 排 7 号和 8 号。电影有点长，中途想去洗手间就捏一下我的手。散场慢慢走。" },
  ];
  for (const [k, s] of S.entries()) {
    await m.call("date_edit", { plan, op: "add_stop", kind: s.kind, time: wall(s.t).hm, title: s.title, address: s.address, note: s.note, clue: "窗边会有一盏小灯",
      lat: 51.51 + k * 0.002, lng: -0.11, ...(k === 0 ? { reveal_at: wall(s.t - 5).hm } : {}) });
  }
  await m.call("date_edit", { plan, op: "set_prep", items: [{ section: "wear", text: "走得久的平底鞋" },
    ...["一把折叠伞", "充电宝", "一件薄外套", "零钱"].map((text) => ({ section: "bring", text }))] });
  const sent = await m.call("date_send", { plan });
  if (!/寄出/.test(sent)) throw new Error(`not sent: ${sent}`);
  return plan;
}

async function signIn(page: Page) {
  await page.goto("/app/?demo=0");
  await settle(page, 800);
  await page.getByTestId("login-token").fill(HER_TOKEN);
  await page.getByTestId("login-enter").click();
  await settle(page, 1200);
}

type R = { x: number; y: number; w: number; h: number };
type Shape = { kind: "circle"; cx: number; cy: number; r: number } | { kind: "rect"; r: R };
type Measure = { texts: Array<{ t: string; r: R }>; clipped: string[]; paper: R; stamps: Shape[]; screenH: number };

/** In the page: every run of words under `root` (as line boxes, from a Range — not the element's full width), the
 *  elements that cut their words (ellipsis / clamp / overflow), the paper, the stamps (round stamps as circles). */
const MEASURE = (args: { root: string; paperFoot?: number; skip?: string[] }) => {
  const root = document.querySelector(args.root) as HTMLElement | null;
  if (!root) throw new Error(`no ${args.root}`);
  const k = root.getBoundingClientRect().height / root.offsetHeight || 1;
  const pr = root.getBoundingClientRect();
  const paper = { x: pr.left, y: pr.top, w: pr.width, h: pr.height - (args.paperFoot ?? 0) * k };
  const skip = (n: Node) => {
    for (let e = n.parentElement; e && e !== root.parentElement; e = e.parentElement) {
      if (e.tagName.toLowerCase() === "svg") return true;
      const id = e.getAttribute("data-testid") ?? "";
      if ((args.skip ?? []).includes(id)) return true;
      const cs = getComputedStyle(e);
      if (cs.opacity === "0" || cs.visibility === "hidden" || cs.display === "none") return true;
    }
    return false;
  };
  const texts: Array<{ t: string; r: R }> = [];
  const clipped: string[] = [];
  const seen = new Set<Element>();
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const t = (n.textContent ?? "").trim();
    if (!t || skip(n)) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    for (const q of Array.from(range.getClientRects())) if (q.width > 0.5 && q.height > 0.5) texts.push({ t: t.slice(0, 24), r: { x: q.left, y: q.top, w: q.width, h: q.height } });
    const el = n.parentElement!;
    if (seen.has(el)) continue;
    seen.add(el);
    const cs = getComputedStyle(el);
    const clamp = (cs as unknown as { webkitLineClamp?: string }).webkitLineClamp;
    const cuts = cs.textOverflow === "ellipsis" || (clamp && clamp !== "none") || cs.overflow === "hidden";
    if (cuts && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)) clipped.push(`${t.slice(0, 24)} ${el.scrollWidth}/${el.clientWidth} ${el.scrollHeight}/${el.clientHeight}`);
  }
  const stamps: Shape[] = [];
  for (const s of Array.from(document.querySelectorAll("[data-testid=ticket-stamp],[data-testid=tele-seal]"))) {
    if (!root.contains(s)) continue;
    const el = s as HTMLElement, b = el.getBoundingClientRect();
    if (getComputedStyle(el).opacity === "0" || b.width === 0) continue;
    stamps.push({ kind: "circle", cx: b.left + b.width / 2, cy: b.top + b.height / 2, r: (el.offsetWidth / 2) * k * 0.97 });
  }
  for (const s of Array.from(document.querySelectorAll("[data-testid=invite-stamp],[data-testid=hidden-tag]"))) {
    if (!root.contains(s)) continue;
    const b = (s as HTMLElement).getBoundingClientRect();
    if (b.width) stamps.push({ kind: "rect", r: { x: b.left, y: b.top, w: b.width, h: b.height } });
  }
  return { texts, clipped, paper, stamps, screenH: window.innerHeight };
};

/** the ink of a line, not its font box: a Range rect is the face's whole ascent-to-descent (a script face's is ~1.5× its
 *  size, taller than the line it is set in), so two lines set tight touch by box; a fifth off top and bottom is the ink */
const core = (r: R): R => ({ x: r.x, y: r.y + r.h * 0.2, w: r.w, h: r.h * 0.6 });
const meet = (a: R, b: R, tol = 1) => a.x + tol < b.x + b.w && b.x + tol < a.x + a.w && a.y + tol < b.y + b.h && b.y + tol < a.y + a.h;
const hits = (s: Shape, r: R) => s.kind === "rect" ? meet(s.r, r) : (() => {
  const nx = Math.max(r.x, Math.min(s.cx, r.x + r.w)), ny = Math.max(r.y, Math.min(s.cy, r.y + r.h));
  return Math.hypot(nx - s.cx, ny - s.cy) < s.r - 1;
})();

/** the checks every paper gets; returns the measure for paper-specific ones */
async function checkPaper(page: Page, name: string, root: string, o: { paperFoot?: number; skip?: string[]; onScreen?: boolean; notMine?: string[] } = {}) {
  const m: Measure = await page.evaluate(MEASURE, { root, paperFoot: o.paperFoot, skip: o.skip });
  expect(m.texts.length, `${name}: has words`).toBeGreaterThan(3);
  // notMine: the invitation's big title lines are one-line FitLines (their box is the line height, 34, the glyphs
  // 40 tall: a "cut" by the font's metrics, not by its ink — checked at 2×: the capitals are whole). Their width is
  // checked by the fitting itself (components.tsx FitText)
  const cut = m.clipped.filter((c) => !(o.notMine ?? []).some((t) => c.startsWith(`${t} `)));
  if (cut.length !== m.clipped.length) console.log(`[${name}] left to the FitText fix: ${m.clipped.filter((c) => !cut.includes(c)).join(" | ")}`);
  expect(cut, `${name}: nothing cut short`).toEqual([]);
  // (those title lines are set tight on purpose — line height 34 for 34-size capitals — so their glyph boxes touch)
  const texts = m.texts.filter((x) => !(o.notMine ?? []).some((t) => x.t === t.slice(0, 24)));
  for (const [i, a] of texts.entries()) {
    for (const b of texts.slice(i + 1)) expect(meet(core(a.r), core(b.r), 1.5), `${name}: 「${a.t}」 and 「${b.t}」 are not laid over each other`).toBe(false);
    for (const s of m.stamps) expect(hits(s, a.r), `${name}: no stamp over 「${a.t}」`).toBe(false);
    const p = m.paper;
    expect(a.r.x >= p.x - 1 && a.r.x + a.r.w <= p.x + p.w + 1 && a.r.y >= p.y - 1 && a.r.y + a.r.h <= p.y + p.h + 1,
      `${name}: 「${a.t}」 inside its paper (${JSON.stringify(a.r)} in ${JSON.stringify(p)})`).toBe(true);
  }
  if (o.onScreen) expect(m.paper.y >= -1 && m.paper.y + m.paper.h <= m.screenH + 1, `${name}: the paper is on the screen (${JSON.stringify(m.paper)})`).toBe(true);
  return m;
}

/** open stop n's ticket on the day page, check it in with its gesture, check the paper */
async function ticket(page: Page, plan: number, n: number, paper: "menu" | "train" | "cinema" | "shop" | "walk", tag: string) {
  await page.goto(`/app/ephemera-day?id=${plan}`);
  await settle(page, 2200);
  await tapLabel(page, `第 ${n} 站`);
  await settle(page, 1500);
  await page.screenshot({ path: `${RUNS}/tk-${tag}-${paper}-open.png` });
  const quick = { timeout: 1500 };   // checked before: no cover, nothing to tap
  if (paper === "menu") await tapLabel(page, "翻开菜单", quick).catch(() => {});
  if (paper === "train") await tapLabel(page, "检票", quick).catch(() => {});
  if (paper === "shop") await tapLabel(page, "扫一下", quick).catch(() => {});
  if (paper === "walk") await tapLabel(page, /^展开/, quick).catch(() => {});
  if (paper === "cinema") {
    const stub = page.getByLabel("往下撕副券").filter({ visible: true }).first();
    const b = (await stub.count()) ? await stub.boundingBox({ timeout: 2000 }).catch(() => null) : null;   // checked before: torn off
    if (b) await drag(page, { x: b.x + b.width / 2, y: b.y + 20 }, { x: b.x + b.width / 2, y: b.y + 140 });
  }
  await settle(page, 3000);
  // checking in closes the sheet on the day page: open it again (checked: the stamp is on it from the start)
  if (!(await page.getByTestId(paper === "walk" ? "walk-nomap" : "ticket-paper").filter({ visible: true }).count())) {
    await tapLabel(page, `第 ${n} 站`);
    await settle(page, 2500);
  }
  await page.screenshot({ path: `${RUNS}/tk-${tag}-${paper}.png` });
  if (paper === "walk") {
    // the folded map draws its face three times (one per fold, each clipped): check the first face — the name whole,
    // the walk stamp not over it (with no real route there is a face; with one, a map and no name)
    const face = await page.evaluate(() => {
      const f = document.querySelector("[data-testid=walk-nomap]");
      if (!f) return null;
      const t = f.querySelector("[data-testid=ticket-title]") as HTMLElement, s = f.querySelector("[data-testid=ticket-stamp]") as HTMLElement;
      const r = document.createRange(); r.selectNodeContents(t);
      const b = s.getBoundingClientRect(), k = f.getBoundingClientRect().height / (f as HTMLElement).offsetHeight;
      const c = { cx: b.left + b.width / 2, cy: b.top + b.height / 2, r: (s.offsetWidth / 2) * k };
      const over = Array.from(r.getClientRects()).some((q) => {
        const nx = Math.max(q.left, Math.min(c.cx, q.right)), ny = Math.max(q.top, Math.min(c.cy, q.bottom));
        return Math.hypot(nx - c.cx, ny - c.cy) < c.r - 1;
      });
      return { whole: t.scrollHeight <= t.clientHeight + 1 && t.scrollWidth <= t.clientWidth + 1, over };
    });
    if (face) {
      expect(face.whole, `${tag} walk: the name is whole`).toBe(true);
      expect(face.over, `${tag} walk: the stamp is not over the name`).toBe(false);
    }
    return null;
  }
  // the cinema ticket's root still holds the stub's 100 under the paper (torn: empty)
  const m = await checkPaper(page, `${tag} ${paper}`, "[data-testid=ticket-paper]", { paperFoot: paper === "cinema" ? 100 : 0, onScreen: true });
  const title = page.getByTestId("ticket-title").filter({ visible: true }).first();
  expect(await title.evaluate((e) => e.scrollHeight <= e.clientHeight + 1 && e.scrollWidth <= e.clientWidth + 1), `${tag} ${paper}: the title is whole`).toBe(true);
  return m;
}

test("long words on the papers: tickets, invitation, telegrams, home envelope, late invitation (390×844, 390×610)", async ({ page }, info) => {
  test.skip(info.project.name !== "phone-390", "one size is enough");
  test.setTimeout(15 * 60_000);   // five tickets, two invitations, the telegrams, the home page and the late invitation, twice
  page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 300)));
  const m = await ai();
  await clearActive(m);
  const plan = await writeLong();
  await signIn(page);

  // home: the next date's name on the envelope, inside it and clear of the NEW tag
  for (const [w, h] of [[390, 844], [390, 610]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto("/app/ephemera");
    await settle(page, 2500);
    const env = page.getByLabel(/^电报/).filter({ visible: true }).first();
    await env.scrollIntoViewIfNeeded();
    await settle(page, 600);
    await page.screenshot({ path: `${RUNS}/tk-home-${h}.png` });
    const got = await env.evaluate((e) => {
      const b = e.getBoundingClientRect(), k = b.width / 168, sc = 124 / 440, ew = 334 * sc * k, x0 = b.left + (b.width - ew) / 2;
      const lines = ["hidden-name-1", "hidden-name-2"].map((id) => e.querySelector(`[data-testid=${id}]`) as HTMLElement | null).filter(Boolean) as HTMLElement[];
      const rects = lines.flatMap((l) => { const r = document.createRange(); r.selectNodeContents(l); return Array.from(r.getClientRects()).map((q) => ({ x: q.left, y: q.top, w: q.width, h: q.height })); });
      const tag = e.querySelector("[data-testid=hidden-tag]")?.getBoundingClientRect();
      const whole = lines.map((l) => l.scrollWidth <= l.clientWidth + 1);
      return { x0, x1: x0 + ew, rects, tag: tag ? { x: tag.left, y: tag.top, w: tag.width, h: tag.height } : null, whole, text: lines.map((l) => l.textContent) };
    });
    expect(got.text.join(" ").replace(/\s+/g, " ").trim()).toBe(LONG.title_en.replace("\n", " "));
    expect(got.whole, "the name lines are whole").toEqual(got.whole.map(() => true));
    expect(got.tag, "the NEW tag hangs on the envelope").not.toBeNull();
    for (const r of got.rects) {
      expect(r.x >= got.x0 - 1 && r.x + r.w <= got.x1 + 1, `the name inside the envelope (${JSON.stringify(r)} in ${got.x0}..${got.x1})`).toBe(true);
      expect(meet(r, got.tag!), `the NEW tag is not over the name (${JSON.stringify(r)} / ${JSON.stringify(got.tag)})`).toBe(false);
    }
  }

  // the invitation: every thing to wear and bring written whole, TOP SECRET under them, the page reaches its foot
  for (const h of [844, 610]) {
    await page.setViewportSize({ width: 390, height: h });
    await page.goto(`/app/ephemera-invite?id=${plan}`);
    await settle(page, 3000);
    await page.screenshot({ path: `${RUNS}/tk-invite-long-${h}.png` });
    await page.evaluate(() => document.querySelector("[data-testid=invite-table]")!.parentElement!.setAttribute("data-tk-inv", "1"));
    await checkPaper(page, `invite long ${h}`, "[data-tk-inv]", { notMine: ["REMARKABLY UNHURRIED DAY", "BY THE QUIET RIVERSIDE"] });
    const inv = await page.evaluate(() => {
      const t = document.querySelector("[data-testid=invite-table]") as HTMLElement, p = t.parentElement!;
      const r = (e: Element) => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; };
      return { table: r(t), paper: r(p), stamp: r(document.querySelector("[data-testid=invite-stamp]")!), foot: r(document.querySelector("[data-testid=invite-foot]")!) };
    });
    expect(inv.stamp.y, "TOP SECRET under the table").toBeGreaterThanOrEqual(inv.table.y + inv.table.h - 1);
    expect(inv.foot.y, "「Good company…」 under the stamp").toBeGreaterThanOrEqual(inv.stamp.y + inv.stamp.h - 1);
    expect(inv.foot.y + inv.foot.h, "「Good company…」 on the paper").toBeLessThanOrEqual(inv.paper.y + inv.paper.h);
    const begin = page.getByLabel("开始今天").filter({ visible: true }).first();
    expect((await begin.boundingBox())!.y, "「开始今天」 under the paper").toBeGreaterThanOrEqual(inv.paper.y + inv.paper.h - 1);
    const last = page.getByLabel("先收进邀请盒").filter({ visible: true }).first();
    await last.scrollIntoViewIfNeeded();
    await settle(page, 500);
    const lb = (await last.boundingBox())!;
    expect(lb.y + lb.height, "the page scrolls to 「先收进邀请盒」").toBeLessThanOrEqual(h + 1);
    await page.screenshot({ path: `${RUNS}/tk-invite-long-${h}-foot.png` });
  }

  // the tickets, at both sizes (the second time each is already checked: the stamps are there from the start)
  for (const h of [844, 610]) {
    await page.setViewportSize({ width: 390, height: h });
    const tag = `long-${h}`;
    await ticket(page, plan, 1, "menu", tag);
    const tr = await ticket(page, plan, 2, "train", tag);
    void tr;
    const arrow = await page.evaluate(() => {
      const r = (id: string) => { const b = document.querySelector(`[data-testid=${id}]`)!.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; };
      const f = document.querySelector("[data-testid=ticket-fields]")!.getBoundingClientRect(), fr = document.querySelector("[data-testid=ticket-frame]")!.getBoundingClientRect();
      const pp = document.querySelector("[data-testid=ticket-paper]") as HTMLElement, k = pp.getBoundingClientRect().height / pp.offsetHeight;
      return { arrow: r("ticket-arrow"), from: r("ticket-from"), to: r("ticket-to"), fieldsBottom: f.bottom, frameBottom: fr.bottom, k };
    });
    expect(arrow.arrow.w / arrow.k, "the arrow keeps its width (70, at the sheet's scale)").toBeGreaterThan(69);
    expect(arrow.from.x + arrow.from.w, "FROM ends left of the arrow").toBeLessThanOrEqual(arrow.arrow.x + 1);
    expect(arrow.to.x, "TO starts right of the arrow").toBeGreaterThanOrEqual(arrow.arrow.x + arrow.arrow.w - 1);
    expect(arrow.fieldsBottom, "the last line of the train ticket is inside its frame").toBeLessThanOrEqual(arrow.frameBottom - 4);
    const note = await page.evaluate(() => {
      const t = [...document.querySelectorAll("div")].find((e) => e.textContent?.startsWith("from ") && getComputedStyle(e).position === "absolute");
      return t ? { bottom: t.getBoundingClientRect().bottom, screen: window.innerHeight, card: document.querySelector("[data-testid=ticket-paper]")!.getBoundingClientRect().bottom, top: t.getBoundingClientRect().top } : null;
    });
    expect(note, "his note under the train ticket").not.toBeNull();
    expect(note!.top, "his note under the train ticket, not over it").toBeGreaterThanOrEqual(note!.card);
    expect(note!.bottom, "his note under the train ticket is on the screen").toBeLessThanOrEqual(note!.screen + 1);
    await ticket(page, plan, 3, "cinema", tag);
    await ticket(page, plan, 4, "shop", tag);
    await ticket(page, plan, 5, "walk", tag);
  }

  // an ordinary date: a 47-character note on the menu is not under BON APPÉTIT; four short things to bring not under TOP SECRET
  const normal = await writeNormal();
  for (const h of [844, 610]) {
    await page.setViewportSize({ width: 390, height: h });
    await ticket(page, normal, 1, "menu", `normal-${h}`);
    await ticket(page, normal, 2, "cinema", `normal-${h}`);
    await page.goto(`/app/ephemera-invite?id=${normal}`);
    await settle(page, 3000);
    await page.screenshot({ path: `${RUNS}/tk-invite-normal-${h}.png` });
    await page.evaluate(() => document.querySelector("[data-testid=invite-table]")!.parentElement!.setAttribute("data-tk-inv", "1"));
    await checkPaper(page, `invite normal ${h}`, "[data-tk-inv]", { notMine: ["TEA", "AT FIVE"] });
    const inv = await page.evaluate(() => {
      const t = document.querySelector("[data-testid=invite-table]")!.getBoundingClientRect(), s = document.querySelector("[data-testid=invite-stamp]")!.getBoundingClientRect();
      return { tableBottom: t.bottom, stampTop: s.top };
    });
    expect(inv.stampTop, "TOP SECRET is under four short things to bring").toBeGreaterThanOrEqual(inv.tableBottom - 1);
  }

  // telegrams: a manual telegram (his long name at the foot) and the two "kept in the box" ones
  await m.call("date_live", { plan, op: "telegram", text: "改一下：第三站换到隔壁那一家，门口有灯笼的那家" });
  await m.call("date_close", { plan, quote: "Good company, a good day" });
  await m.call("date_close", { plan: normal, quote: "Good company, a good day" });
  for (const h of [844, 610]) {
    await page.setViewportSize({ width: 390, height: h });
    await page.goto("/app/ephemera-telegrams");
    await settle(page, 2500);
    await page.screenshot({ path: `${RUNS}/tk-telegrams-${h}.png` });
    const ids = await page.evaluate(() => [...document.querySelectorAll("[data-testid^=date-telegram-]")].map((e, k) => { e.setAttribute("data-tk", String(k)); return e.getAttribute("data-testid"); }));
    expect(ids.filter((x) => x === "date-telegram-close").length, "two kept-in-the-box telegrams").toBeGreaterThanOrEqual(2);
    for (const [k, id] of ids.entries()) {
      await page.locator(`[data-tk="${k}"]`).scrollIntoViewIfNeeded();
      await checkPaper(page, `telegram ${id} ${k} ${h}`, `[data-tk="${k}"]`);
      const link = await page.locator(`[data-tk="${k}"] [data-testid=tele-link]`).evaluate((e) => {
        const r = document.createRange(); r.selectNodeContents(e);
        return new Set(Array.from(r.getClientRects()).map((q) => Math.round(q.top))).size;
      });
      expect(link, `${id}: 「去看看 ›」 on one line`).toBe(1);
    }
    await page.screenshot({ path: `${RUNS}/tk-telegrams-${h}-end.png` });
  }

  // the late invitation (a date she wrote in afterwards, with the invitation): an English name on three lines, a long body
  const r = await fetch(`${ENGINE}/api/dates/backfill`, { method: "POST", headers: { ...AUTH, "Content-Type": "application/json" },
    body: JSON.stringify({ client_id: `tk-${Date.now()}`, date: "2026-11-20", title_en: "Remarkably Unhurried Day\nBy The Quiet Riverside", color: "rose",
      invite_text: zh("那天你说想去看海我就把整个周末都空出来了这张请柬迟到了一点但我想正式地邀请你一次", 200),
      stops: [{ kind: "cafe", time: "14:00", title: "转角咖啡" }] }) });
  if (!r.ok) throw new Error(`backfill: ${r.status} ${await r.text()}`);
  const late = (await r.json()).id as number;
  for (const h of [844, 610]) {
    await page.setViewportSize({ width: 390, height: h });
    await page.goto(`/app/ephemera-box?id=${late}`);
    await settle(page, 2000);
    await tapLabel(page, "打开纪念盒").catch(() => {});
    await settle(page, 2500);
    await page.getByTestId("flat-invite-late").filter({ visible: true }).first().click();
    await settle(page, 2000);
    await page.screenshot({ path: `${RUNS}/tk-late-${h}.png` });
    const lt = await page.evaluate(() => {
      const pop = document.querySelector("[data-testid=late-invite-pop]")!;
      const head = pop.querySelector("[data-testid=late-head]")!.getBoundingClientRect(), body = pop.querySelector("[data-testid=late-body]")!.getBoundingClientRect();
      return { headBottom: head.bottom, bodyTop: body.top };
    });
    expect(lt.bodyTop, "the body starts under the head (the date is not over it)").toBeGreaterThanOrEqual(lt.headBottom);
    await page.evaluate(() => { const h = document.querySelector("[data-testid=late-invite-pop] [data-testid=late-head]")!; h.parentElement!.setAttribute("data-tk-late", "1"); });
    await checkPaper(page, `late invitation ${h}`, "[data-tk-late]");
  }
});
