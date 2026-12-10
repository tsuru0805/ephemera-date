// Long words on the date's papers (a report from someone using the web package, 390×844 and a short embedded view):
// a date with a long English/Chinese title, long Chinese clues and place names, a long prep list and no contract,
// closed with a quote, with her letter and photos. Checked on the day page, the box (first page, route page, a photo's
// caption), the map from the box, and the shelf: nothing cut short that has room, nothing laid over the next thing.
import { type Locator, type Page, test } from "@playwright/test";
import { ai, clearActive, ENGINE, HER_TOKEN, TZ, wall } from "./engine";
import { expect, makeJpeg, RUNS, settle, tapLabel } from "./helpers";

test.skip(!process.env.EPHEMERA_ENGINE, "needs a running engine (EPHEMERA_ENGINE)");

const STOPS = [
  { kind: "train", title: "Perdana Botanical Garden 湖边", address: "Jalan Kebun Bunga", clue: "从北门进去以后沿着湖边一直往前走，看到白色的凉亭就停下来等我" },
  { kind: "cafe", title: "转角那家有一面旧书墙的咖啡馆二楼靠窗那一桌", address: "滨河路 18 号", clue: "门口有一棵银杏，叶子黄的时候最好看，推门进去先别回头" },
  { kind: "dinner", title: "小灯餐馆", address: "桥头街 6 号", clue: "窗边会有一盏小灯" },
  { kind: "walk", title: "沿河步道", address: "河堤", clue: "把今天走完" },
];
const PREP = [
  { section: "wear", text: "一双走得久的鞋，最好是上次在商场试过的那双米白色帆布鞋" },
  { section: "wear", text: "薄一点的外套" },
  { section: "bring", text: "相机和一卷还没拍完的胶卷，记得出门前看一下电池还有没有电" },
  { section: "bring", text: "一件薄外套" },
  { section: "weather", text: "下午可能有阵雨，傍晚会凉下来，河边风大，伞放在包的侧袋里" },
];
const QUOTE = "好的同伴，好的一天，下一次也要一起走到河的尽头";
const AUTH = { Authorization: `Bearer ${HER_TOKEN}` };
const idOf = (text: string) => Number(/#(\d+)/.exec(text)?.[1] ?? NaN);

/** A date today; offsets in minutes from now for each stop (past = can be checked in; future = still hidden) */
async function write(offsets: number[]): Promise<number> {
  const m = await ai();
  const today = wall(0).day;
  if (wall(-60).day !== today || wall(Math.max(...offsets) + 10).day !== today) throw new Error(`too close to midnight in ${TZ}`);
  const plan = idOf(await m.call("date_open", { title_en: "Two Hundred and Fifty", title_zh: "第二百五十天", date: today, color: "sky" }));
  for (const [k, s] of STOPS.entries()) {
    await m.call("date_edit", { plan, op: "add_stop", kind: s.kind, time: wall(offsets[k]).hm, title: s.title, address: s.address, clue: s.clue,
      lat: 31.23 + k * 0.001, lng: 121.47 + k * 0.001, ...(k === 0 ? { reveal_at: wall(offsets[k] - 5).hm } : {}) });
  }
  await m.call("date_edit", { plan, op: "set_prep", items: PREP });
  await m.call("date_edit", { plan, op: "set_card", text: "谢谢你陪我走完这一天。" });
  const sent = await m.call("date_send", { plan });
  if (!/寄出/.test(sent)) throw new Error(`not sent: ${sent}`);
  return plan;
}

/** Her side, as the page sends it: a letter and photos (one at the first stop with no caption, three in the stack) */
async function keepsakes(page: Page, plan: number) {
  const p = await (await fetch(`${ENGINE}/api/dates/${plan}`, { headers: AUTH })).json();
  const r = await fetch(`${ENGINE}/api/dates/${plan}/her/letter`, { method: "PUT", headers: { ...AUTH, "Content-Type": "application/json" },
    body: JSON.stringify({ text: "今天很开心。谢谢你把每一站都想好了。" }) });
  if (!r.ok) throw new Error(`letter: ${r.status} ${await r.text()}`);
  for (const [k, stop] of [p.stops[0].stop_id, null, null, null].entries()) {
    const fd = new FormData();
    if (stop != null) fd.append("stop_id", String(stop));
    fd.append("caption", "");
    fd.append("client_id", `lt-${plan}-${k}`);
    fd.append("file", new Blob([new Uint8Array(await makeJpeg(page, 900, 1200))], { type: "image/jpeg" }), "p.jpg");
    const u = await fetch(`${ENGINE}/api/dates/${plan}/her/photo`, { method: "POST", headers: AUTH, body: fd });
    if (!u.ok) throw new Error(`photo: ${u.status} ${await u.text()}`);
  }
  return p.stops.map((s: { stop_id: number }) => s.stop_id) as number[];
}

async function signIn(page: Page) {
  await page.goto("/app/?demo=0");
  await settle(page, 800);
  await page.getByTestId("login-token").fill(HER_TOKEN);
  await page.getByTestId("login-enter").click();
  await settle(page, 1200);
}

const vis = (page: Page, id: string) => page.getByTestId(id).filter({ visible: true }).first();
/** Laid out whole: no ellipsis, nothing clipped inside its own box */
const whole = (l: Locator) => l.evaluate((e) => e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + 1);
const fontPx = (l: Locator) => l.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
/** The topmost thing at the middle of this element is the element itself (nothing laid over it) */
const onTop = (l: Locator) => l.evaluate((e) => {
  const r = e.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return !!hit && (hit === e || e.contains(hit));
});
/** Where an element is inside the flat page's scrolling content (not on the screen) */
const inFlat = (l: Locator) => l.evaluate((e) => {
  const sc = e.closest("[data-testid=box-page-scroll-flat]") as HTMLElement;
  return e.getBoundingClientRect().bottom - sc.getBoundingClientRect().top + sc.scrollTop;
});

test("long words: day page, box, map from the box, shelf", async ({ page }, info) => {
  test.skip(info.project.name !== "phone-390", "one size is enough");
  const m = await ai();
  await clearActive(m);
  // a date still ahead: the stops are hidden; a clue opened shows up to three lines
  const ahead = await write([60, 80, 100, 120]);
  await signIn(page);
  await page.goto(`/app/ephemera-day?id=${ahead}`);
  await settle(page, 2500);
  const p0 = await (await fetch(`${ENGINE}/api/dates/${ahead}`, { headers: AUTH })).json();
  for (let k = 0; k < 2; k++) await tapLabel(page, "看线索", { nth: 0 }).catch(() => {});
  await settle(page, 800);
  await page.screenshot({ path: `${RUNS}/longwords-day-clues.png` });
  for (const k of [0, 1]) {
    const clue = vis(page, `day-sub-${p0.stops[k].stop_id}`);
    expect(await clue.textContent()).toContain(STOPS[k].clue);
    expect(await whole(clue), `the opened clue of stop ${k + 1} is laid out whole (up to three lines)`).toBe(true);
  }
  await m.call("date_edit", { plan: ahead, op: "cancel", reason: "测试结束" }).catch(() => "");

  // the date of the day: long place names shrink to fit their strip, not cut
  const plan = await write([-50, -40, -25, -10]);
  await page.goto(`/app/ephemera-day?id=${plan}`);
  await settle(page, 2500);
  await page.screenshot({ path: `${RUNS}/longwords-day.png` });
  const p1 = await (await fetch(`${ENGINE}/api/dates/${plan}`, { headers: AUTH })).json();
  const place = vis(page, `day-place-${p1.stops[1].stop_id}`);
  expect(await place.textContent()).toBe(STOPS[1].title);
  expect(await whole(place), "a long place name on the day page is not cut").toBe(true);

  await m.call("date_close", { plan, quote: QUOTE });
  // after the date: a place name on two lines pushes 「放一张照片」 down to its own line
  await page.goto(`/app/ephemera-day?id=${plan}`);
  await settle(page, 2500);
  await page.screenshot({ path: `${RUNS}/longwords-day-over.png` });
  const placeFoot = await vis(page, `day-place-${p1.stops[1].stop_id}`).evaluate((e) => e.getBoundingClientRect().bottom);
  const photoTop = await vis(page, `day-photo-${p1.stops[1].stop_id}`).evaluate((e) => e.getBoundingClientRect().top);
  expect(photoTop, "「放一张照片」 is below the two-line place name").toBeGreaterThanOrEqual(placeFoot - 1);
  const ids = await keepsakes(page, plan);
  await page.goto(`/app/ephemera-box?id=${plan}`);
  await settle(page, 2000);
  await tapLabel(page, "打开纪念盒").catch(() => {});
  await settle(page, 2500);
  await page.screenshot({ path: `${RUNS}/longwords-flat.png` });

  // first page: the quote at the foot, nothing over it; the page reaches it and the prep list's foot
  const scroller = vis(page, "box-page-scroll-flat");
  const quote = vis(page, "flat-quote");
  expect(await quote.textContent()).toBe(`“${QUOTE}”`);
  const reach = await scroller.evaluate((e) => e.scrollHeight);
  expect(reach, "the page reaches below the prep list").toBeGreaterThan(await inFlat(vis(page, "prep-list")));
  expect(reach, "the page reaches below the quote").toBeGreaterThan(await inFlat(quote));
  await quote.scrollIntoViewIfNeeded();
  await settle(page, 600);
  await page.screenshot({ path: `${RUNS}/longwords-flat-foot.png` });
  expect(await onTop(quote), "nothing is laid over the quote").toBe(true);
  await scroller.evaluate((e) => { e.scrollTop = 0; });

  // route page: no stop's words run into the next stop; a three-line place name whole
  await tapLabel(page, "路线");
  await settle(page, 1800);
  await page.screenshot({ path: `${RUNS}/longwords-route.png` });
  const cols = await Promise.all(ids.map((id) => vis(page, `route-col-${id}`).evaluate((e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; })));
  for (let i = 0; i + 1 < cols.length; i++) expect(cols[i].bottom, `stop ${i + 1}'s words end above stop ${i + 2}`).toBeLessThan(cols[i + 1].top);
  expect(await whole(page.getByText(STOPS[1].title, { exact: true }).filter({ visible: true }).first()), "a long place name on the route page is whole").toBe(true);

  // a photo's caption (none written: the place name) shrinks to fit, not cut
  await tapLabel(page, "打开第 1 站的卡套");
  await settle(page, 4500);
  await page.screenshot({ path: `${RUNS}/longwords-photo.png` });
  const cap = vis(page, "photo-pop-caption");
  expect(await cap.textContent()).toBe(STOPS[0].title);
  expect(await whole(cap), "the caption is whole").toBe(true);
  expect(await fontPx(cap)).toBeLessThan(23);
  await tapLabel(page, "收回");
  await settle(page, 1200);

  // the map, from the box (after the date there is no day page to come from)
  await vis(page, "box-route-map").click();
  await settle(page, 2500);
  await page.screenshot({ path: `${RUNS}/longwords-map.png` });
  await expect(page.getByText("THE ROUTE WE TOOK").filter({ visible: true }).first()).toBeVisible();

  // shelf: the Chinese title whole, the English script inside the spine and not cut
  await page.goto(`/app/ephemera-shelf`);
  await settle(page, 2500);
  await page.screenshot({ path: `${RUNS}/longwords-shelf.png` });
  const spine = page.getByLabel("Two Hundred and Fifty", { exact: true }).filter({ visible: true }).first();
  expect((await spine.getByTestId("spine-zh").textContent())?.replace(/\s/g, "")).toBe("第二百五十天");
  const en = spine.getByTestId("spine-en");
  expect(await whole(en), "the English on the spine is not cut").toBe(true);
  const [sp, eb] = await Promise.all([spine.boundingBox(), en.boundingBox()]);
  expect(eb!.x).toBeGreaterThanOrEqual(sp!.x - 1);
  expect(eb!.x + eb!.width).toBeLessThanOrEqual(sp!.x + sp!.width + 1);
});

test("short embedded view (390×610): the box's first page scrolls to the quote; nothing is laid over it", async ({ page }, info) => {
  test.skip(info.project.name !== "phone-390", "one size is enough");
  await page.setViewportSize({ width: 390, height: 610 });
  page.on("console", (msg) => { if (msg.type() === "error" || msg.type() === "warning") console.log("[page]", msg.type(), msg.text().slice(0, 300)); });
  page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 500)));
  const m = await ai();
  await clearActive(m);
  const plan = await write([-50, -40, -25, -10]);
  await m.call("date_close", { plan, quote: QUOTE });
  await signIn(page);
  await keepsakes(page, plan);
  await page.goto(`/app/ephemera-box?id=${plan}`);
  await settle(page, 2000);
  await tapLabel(page, "打开纪念盒").catch(() => {});
  await settle(page, 2500);
  await page.screenshot({ path: `${RUNS}/longwords-flat-610.png` });
  const quote = vis(page, "flat-quote");
  await quote.scrollIntoViewIfNeeded();
  await settle(page, 600);
  await page.screenshot({ path: `${RUNS}/longwords-flat-610-foot.png` });
  expect(await onTop(quote), "nothing is laid over the quote").toBe(true);
});

const TERMS = [
  "今天不看工作消息，手机调成静音放进包里，除非是家里人打来的电话",
  "散步要走到河的尽头，看完最后一点晚霞再回去，路上不许说累",
  "Playlist: https://example.com/playlists/a-very-long-shared-name-river-walk",
  "晚饭你点菜，我不挑，但是最后一道甜点要两个人分着吃完",
  "回家以后各自写一句今天最喜欢的瞬间，交换着看，不许偷看对方的",
];
const REPLY = "收到你的信了。".repeat(1) + "那天从车站出来的时候，风很大，你把围巾往我这边拉了一下。".repeat(14);

test("contract page and his reply: the quote above the paper, the signature below the terms, the reply on the page", async ({ page }, info) => {
  test.skip(info.project.name !== "phone-390", "one size is enough");
  const m = await ai();
  await clearActive(m);
  const plan = await write([-50, -40, -25, -10]);
  await m.call("date_edit", { plan, op: "set_contract", items: TERMS });
  await m.call("date_close", { plan, quote: "雨天，面，和你" });
  await signIn(page);
  await keepsakes(page, plan);
  const r = await m.call("date_edit", { plan, op: "write_reply", text: REPLY });
  expect(r).not.toMatch(/错|不能|失败/);
  await page.goto(`/app/ephemera-box?id=${plan}`);
  await settle(page, 2000);
  await tapLabel(page, "打开纪念盒").catch(() => {});
  await settle(page, 2500);

  // the contract lies under the letter on the first page (as designed): turn the box's pages to it, as a swipe would
  // (pages: first, route, photos, letter, contract, card)
  const turnTo = async (i: number) => {
    await page.evaluate((k) => {
      const book = [...document.querySelectorAll<HTMLElement>("div")].find((d) => /(auto|scroll)/.test(getComputedStyle(d).overflowX) && d.scrollWidth > d.clientWidth + 100);
      book!.scrollLeft = k * book!.clientWidth;
    }, i);
    await settle(page, 1800);
  };
  await turnTo(4);
  await page.screenshot({ path: `${RUNS}/longwords-contract.png` });
  const rect = (id: string) => vis(page, id).evaluate((e) => { const b = e.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right }; });
  // the quote's last glyphs end above the paper's header line (the paper is turned -3°: compare with its text, not its box)
  const quoteBottom = (await rect("contract-quote")).bottom;
  const header = await page.getByText(/BETWEEN THE TWO OF US/).filter({ visible: true }).first().evaluate((e) => e.getBoundingClientRect().top);
  expect(quoteBottom, "the quote ends above the paper's first line").toBeLessThan(header);
  // the signature under the terms
  const terms = await rect("contract-terms");
  const sig = await page.getByText("甲方 · 签字").filter({ visible: true }).first().evaluate((e) => e.getBoundingClientRect().top);
  expect(sig, "the signature is below the terms").toBeGreaterThan(terms.bottom);
  // 「第三条」 is not squeezed by the long address in its clause
  const label = await page.getByText("第三条").filter({ visible: true }).first().evaluate((e) => e.getBoundingClientRect().width);
  expect(label).toBeGreaterThan(40);
  // the page reaches the paper's foot
  const sc = vis(page, "box-page-scroll-contract");
  expect(await sc.evaluate((e) => e.scrollHeight)).toBeGreaterThan(await vis(page, "contract-paper").evaluate((e) => {
    const s = e.closest("[data-testid=box-page-scroll-contract]") as HTMLElement; return e.getBoundingClientRect().bottom - s.getBoundingClientRect().top + s.scrollTop; }));

  // his reply: the turned card stays inside the page's width
  await turnTo(3);
  await settle(page, 1200);
  await page.screenshot({ path: `${RUNS}/longwords-reply.png` });
  const card = await rect("reply-card");
  expect(card.right, "the reply card's turned corner stays on the page").toBeLessThanOrEqual(390);
  expect(card.left).toBeGreaterThanOrEqual(0);
});
