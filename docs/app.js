"use strict";
const $ = (id) => document.getElementById(id);
const explorer = "https://explorer-testnet.maroo.io";
const identity = "0x8004000000000000000000000000000000000001";
const reputation = identity.slice(0, -1) + "2";
const pre = (n) => "0x0410" + "0".repeat(32) + n + "000";
const pcl = pre(2),
  zero = "0x" + "0".repeat(40);
const address = (a) => /^0x[\da-f]{40}$/i.test(a || "");
const short = (a) => a.slice(0, 7) + "…" + a.slice(-5);
const word = (n) => BigInt(n).toString(16).padStart(64, "0");
const words = (h) => h.slice(2).match(/.{64}/g) || [];
const addr = (w) => "0x" + w.slice(-40);
const number = (w) => Number(BigInt("0x" + w));
const fmt = (v) => {
  let n = BigInt(v),
    u = 10n ** 18n,
    f = (n % u).toString().padStart(18, "0").replace(/0+$/, "");
  return (n / u).toLocaleString("en-US") + (f ? "." + f : "");
};
const put = (id, v) => ($(id).textContent = v);
function link(el, a, label) {
  el.removeAttribute("href");
  el.textContent = "—";
  if (address(a)) {
    el.href = explorer + "/address/" + a;
    el.title = a;
    el.textContent = label || short(a);
    el.target = "_blank";
    el.rel = "noopener noreferrer";
  }
  return el;
}
function el(tag, text) {
  let e = document.createElement(tag);
  e.textContent = text;
  return e;
}
function row(target, k, v) {
  let r = el("div", "");
  r.className = "bar";
  r.append(el("span", k), address(v) ? link(el("a", ""), v) : el("strong", v));
  target.append(r);
}
async function read(url, opts = {}) {
  const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw Error("HTTP " + res.status);
  return res.json();
}
async function rpc(method, params = []) {
  const res = await read("https://rpc-testnet.maroo.io", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  if (res.error || !res.result) throw Error("RPC unavailable");
  return res.result;
}
let block = "latest",
  wallet,
  items = [],
  profile;
const call = (to, data) => rpc("eth_call", [{ to, data }, block]);
function registration(h) {
  const w = words(h),
    len = number(w[1]);
  if (len > 65536) throw Error();
  const uri = new TextDecoder().decode(
    Uint8Array.from(h.slice(130, 130 + 2 * len).match(/../g) || [], (n) =>
      parseInt(n, 16),
    ),
  );
  if (!uri.startsWith("data:application/json;base64,")) return { uri };
  return JSON.parse(
    new TextDecoder().decode(
      Uint8Array.from(atob(uri.split(",")[1]), (c) => c.charCodeAt(0)),
    ),
  );
}
const types = {
  "0xf2c298be": ["Register agent", "Identity"],
  "0x60fe47b1": ["Set value", "Contract"],
  "0x0c421978": ["Apply policy", "PCL"],
  "0xf3f5ec5a": ["Update address list", "PCL"],
  "0x22c481db": ["Create address list", "PCL"],
};
function action(t) {
  const sig = t.raw_input?.slice(0, 10);
  if (types[sig]) return types[sig];
  if (t.created_contract?.hash) return ["Deploy contract", "Contract"];
  if (t.to?.hash?.toLowerCase() === pcl)
    return [
      t.method === "deployPclProxy"
        ? "Deploy proxy"
        : t.method || "Policy call",
      "PCL",
    ];
  if (sig === "0x") return ["Transfer", "Transfer"];
  return [
    t.method || "Contract call",
    t.to?.hash?.toLowerCase() === identity ? "Identity" : "Contract",
  ];
}
function render() {
  const filter = $("filter").value,
    selected = items.filter((t) => !filter || action(t)[1] === filter);
  $("rows").replaceChildren();
  for (const t of selected) {
    let tr = el("tr", ""),
      state = el(
        "span",
        t.status === "ok"
          ? "Success"
          : t.status === "error"
            ? "Failed"
            : "Pending",
      );
    if (t.status === "ok") state.className = "ok";
    for (const val of [
      action(t)[0],
      t.block_number ?? "—",
      fmt(t.value ?? 0),
      t.fee?.value != null ? fmt(t.fee.value) : "—",
    ])
      tr.append(el("td", val));
    let a = el("a", short(t.hash));
    a.href = explorer + "/tx/" + t.hash;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    for (let v of [state, a]) {
      let cell = el("td", "");
      cell.append(v);
      tr.append(cell);
    }
    $("rows").append(tr);
  }
  put(
    "summary",
    selected.length +
      " shown · Latest " +
      items.length +
      " indexed wallet transactions, up to 50. Includes non-agent activity.",
  );
}
async function contracts() {
  const dest = $("addresses");
  dest.replaceChildren();
  const known = new Set(
    items
      .filter((t) => t.status === "ok")
      .map((t) => t.created_contract?.hash)
      .filter(address),
  );
  for (const t of items.filter(
    (t) =>
      t.status === "ok" &&
      t.raw_input?.startsWith("0x60fe47b1") &&
      address(t.to?.hash),
  ))
    known.add(t.to.hash);
  if (!known.size)
    dest.append(
      el("p", "No deployments or set(uint256) calls in recent history."),
    );
  await Promise.all(
    [...known].slice(0, 8).map(async (a) => {
      const card = el("article", "");
      dest.append(card);
      let title = el("h2", "Contract");
      card.append(title);
      row(card, "Address", a);
      const [entry, value] = await Promise.allSettled([
        call(pcl, "0x777b5e8f" + word(a)),
        call(a, "0x6d4ce63c"),
      ]);
      const e = entry.status === "fulfilled" ? words(entry.value) : [];
      if (value.status === "fulfilled" && value.value.length === 66)
        row(card, "Stored value", BigInt(value.value).toString());
      if (!e[2] || addr(e[2]) !== a.toLowerCase()) {
        row(
          card,
          "PCL proxy",
          entry.status === "fulfilled" ? "Not registered" : "Unavailable",
        );
        return;
      }
      title.textContent = "PCL proxy";
      row(card, "Policy admin", addr(e[1]));
      try {
        const data = await call(pcl, "0xd24d98d8" + word(a)),
          w = words(data);
        row(card, "Policy count", number(w[4]));
        if (number(w[4]) !== 1) return;
        const head = 5 + number(w[5]) / 32,
          offset = (i) => head + number(w[head + i]) / 32;
        const tpl = offset(0),
          params = offset(1),
          sel = offset(2);
        const text = String.fromCharCode(
          ...w[tpl + 1]
            .match(/../g)
            .slice(0, number(w[tpl]))
            .map((x) => parseInt(x, 16)),
        );
        row(card, "Template", text);
        if (text !== "ALLOW_LIST_POLICY") return;
        const list = w[params + 1];
        row(card, "List ID", BigInt("0x" + list).toString());
        row(
          card,
          "Selector",
          number(w[sel]) ? "0x" + w[sel + 1].slice(0, 8) : "All functions",
        );
        row(
          card,
          "Wallet on list",
          BigInt(await call(pcl, "0x25d50876" + list + word(wallet))) === 1n
            ? "Yes"
            : "No",
        );
      } catch {
        row(card, "Policy details", "Unavailable");
      }
    }),
  );
}
async function network() {
  const pool = $("pool"),
    eas = $("eas");
  pool.replaceChildren();
  eas.replaceChildren();
  try {
    let w = words(await call(pre(5), "0xb0cc6a60"));
    row(pool, "Pool", pre(5));
    row(pool, "Initialized", number(w[3]) ? "Yes" : "No");
    row(pool, "Leaves", number(w[1]).toLocaleString());
    row(pool, "Depth", number(w[2]));
  } catch {
    pool.textContent = "Pool data unavailable";
  }
  try {
    let w = words(await call(pre(3), "0x5e615a6b"));
    ["Schema registry", "EAS", "Indexer"].forEach((k, i) =>
      row(eas, k, addr(w[i])),
    );
  } catch {
    eas.textContent = "Discovery unavailable";
  }
}
async function refresh() {
  const id = BigInt($("agent").value || 0).toString(),
    key = word(id);
  $("refresh").disabled = true;
  $("agent").disabled = true;
  $("copy").disabled = true;
  $("profile").disabled = true;
  $("notice").hidden = true;
  items = [];
  wallet = null;
  profile = null;
  for (const k of ["rows", "pool", "eas", "addresses", "description"])
    $(k).replaceChildren();
  for (const k of ["balance", "clients", "name"]) put(k, "…");
  link($("owner"));
  link($("holder"));
  put("number", "ERC-8004 · #" + id);
  put("stamp", "Reading Maroo Testnet…");
  put("summary", "Loading activity…");
  try {
    if (Number(await rpc("eth_chainId")) !== 4100101)
      throw Error("Network mismatch. Reads paused.");
    block = await rpc("eth_blockNumber");
    const result = await Promise.allSettled([
      call(identity, "0x6352211e" + key),
      call(identity, "0x00339509" + key),
      call(identity, "0xc87b56dd" + key),
      call(reputation, "0x42dd519c" + key),
      network(),
    ]);
    const [owner, agent, uri, clients] = result.map((x) => x.value);
    if (!owner || owner.length !== 66)
      throw Error("Agent unavailable. Check the ID or try again later.");
    link($("holder"), addr(owner));
    wallet = agent?.length === 66 ? addr(agent) : null;
    try {
      profile = registration(uri);
    } catch {
      profile = { message: "Registration could not be decoded." };
    }
    put("name", String(profile?.name || "Agent #" + id).slice(0, 80));
    put(
      "description",
      String(profile?.description || "No inline description.").slice(0, 240),
    );
    put("metadata", JSON.stringify(profile, null, 2));
    $("profile").disabled = false;
    const count = clients?.length >= 130 ? number(words(clients)[1]) : null;
    put(
      "clients",
      count === null
        ? "Unavailable"
        : count === 0
          ? "No feedback"
          : count + " client addresses",
    );
    if (!wallet || wallet === zero)
      throw Error("No active agent wallet returned by the registry.");
    link($("owner"), wallet);
    $("copy").disabled = false;
    history.replaceState(null, "", "#" + id);
    const [balance, activity] = await Promise.allSettled([
      rpc("eth_getBalance", [wallet, block]),
      read(
        explorer + "/blockscout/api/v2/addresses/" + wallet + "/transactions",
      ),
    ]);
    put("balance", balance.status === "fulfilled" ? fmt(balance.value) : "—");
    if (Array.isArray(activity.value?.items)) {
      items = activity.value.items
        .filter((t) => /^0x[0-9a-f]{64}$/i.test(t.hash))
        .slice(0, 50);
      render();
      await contracts();
    } else {
      put("summary", "Explorer unavailable. Refresh to retry.");
      put("addresses", "Explorer unavailable.");
    }
    put(
      "stamp",
      "Block " +
        Number(block).toLocaleString("en-US") +
        " · Updated " +
        new Date().toLocaleTimeString(),
    );
  } catch (err) {
    put("notice", err.message + " Check your connection and refresh.");
    $("notice").hidden = false;
    put("stamp", "Incomplete snapshot");
    put("summary", "No wallet activity loaded.");
    for (const k of ["balance", "clients", "name"])
      if ($(k).textContent === "…") put(k, "—");
  } finally {
    $("refresh").disabled = false;
    $("agent").disabled = false;
  }
}
$("search").onsubmit = (e) => {
  e.preventDefault();
  refresh();
};
$("filter").onchange = () => {
  if (wallet) render();
};
$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(wallet);
    put("copy", "Copied");
    setTimeout(() => put("copy", "Copy"), 1600);
  } catch {
    put("notice", wallet);
    $("notice").hidden = false;
  }
};
$("profile").onclick = () => $("details").showModal();
$("close").onclick = () => $("details").close();
link($("registry"), identity, "Identity registry");
const tabs = [...document.querySelectorAll("[data-tab]")];
for (const b of tabs)
  b.onclick = () =>
    tabs.forEach((t) => {
      t.setAttribute("aria-pressed", String(t === b));
      $(t.dataset.tab).hidden = t !== b;
    });
const svg = $("terrain");
for (let i = 0; i < 45; i++) {
  const curve = document.createElementNS(svg.namespaceURI, "path");
  curve.setAttribute(
    "d",
    "M 0 " +
      (210 + i * 3) +
      " C 290 " +
      (330 - i * 5) +
      " 407 " +
      (53 + i * 6) +
      " 523 " +
      (132 + i * 3) +
      " S 715 " +
      (-65 + i * 6) +
      " 850 " +
      (50 + i * 5),
  );
  curve.setAttribute("stroke", i % 6 === 0 ? "#d4ff91" : "#86d992");
  curve.setAttribute("opacity", String(0.8 - i * 0.012));
  curve.setAttribute("fill", "none");
  svg.append(curve);
}
if (/^#\d{1,77}$/.test(location.hash))
  $("agent").value = location.hash.slice(1);
refresh();
