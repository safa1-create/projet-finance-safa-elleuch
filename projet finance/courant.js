const $ = id => document.getElementById(id);
const DAY = 864e5;
const TYPES = {
  "Versement chèque":"C", "Versement en espèces":"C", "Remise de chèque à l'encaissement":"C", "Virement reçu":"C",
  "Virement réalisé par la société":"D", "Virement ordonné":"D", "Effet domicilié":"D", "Chèque émis":"D", "Retrait en espèces":"D"
};
let ops = [], rates = [];

Object.keys(TYPES).forEach(t => $("type").insertAdjacentHTML("beforeend", `<option>${t}</option>`));

const toT = s => { const [y,m,d] = s.split("-").map(Number); return Date.UTC(y, m-1, d); };
const fd = t => { const d = new Date(t); return String(d.getUTCDate()).padStart(2,"0")+"/"+String(d.getUTCMonth()+1).padStart(2,"0"); };
const n3 = x => x.toFixed(3);
const cell = x => x ? n3(x) : "";
const monthEnd = t => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth()+1, 0); };
const mKey = t => { const d = new Date(t); return d.getUTCFullYear()*12 + d.getUTCMonth(); };

function compute(){
  const cfg = {
    start: toT($("d0").value), end: toT($("dEnd").value), s0: +$("s0").value, tx0: +$("tx0").value,
    cp: +$("cp").value/100, cd: +$("cd").value/100, vc: +$("vc").value, vd: +$("vd").value, net: $("net").checked
  };
  const rl = [{t:cfg.start, x:cfg.tx0}, ...rates.map(r => ({t:toT(r.date), x:r.taux}))].sort((a,b) => a.t-b.t);
  const rate = t => { let x = rl[0].x; for (const r of rl) if (r.t <= t) x = r.x; return x; };

  let ev = [{src: cfg.s0 < 0 ? "Solde débiteur initial" : "Solde créditeur initial", dop: cfg.start-DAY, dv: cfg.start,
             d: cfg.s0 < 0 ? -cfg.s0 : 0, c: cfg.s0 >= 0 ? cfg.s0 : 0, rank: -1}];
  ops.forEach((o, i) => {
    const isC = TYPES[o.type] === "C", dop = toT(o.dop);
    let dv = dop + (isC ? cfg.vc : -cfg.vd) * DAY;
    if (dv < cfg.start) dv = cfg.start;
    if (dv > cfg.end) return;
    ev.push({src:o.type, dop, dv, c: isC ? o.amt : 0, d: isC ? 0 : o.amt, rank:1, idx:i, cash: o.type === "Retrait en espèces"});
  });
  for (let m = monthEnd(cfg.start); m < cfg.end; m = monthEnd(m + DAY)) {
    ev.push({src:"Fin période", dop:m, dv:m, c:0, d:0, rank:2});
    ev.push({src:"Début période", dop:m+DAY, dv:m+DAY, c:0, d:0, rank:0});
  }
  ev.sort((a,b) => a.dv-b.dv || a.rank-b.rank || a.dop-b.dop);

  // date effective : opérations du même jour regroupées sur la dernière date de valeur
  ev.forEach(e => e.eff = e.dv);
  if (cfg.net) {
    const g = {};
    ev.filter(e => e.idx !== undefined).forEach(e => g[e.dop] = Math.max(g[e.dop] || 0, e.dv));
    ev.forEach(e => { if (e.idx !== undefined) e.eff = g[e.dop]; });
  }

  let bal = 0, peaks = {};
  ev.forEach((e, i) => {
    bal += e.c - e.d; e.bal = bal;
    const next = i+1 < ev.length ? ev[i+1].eff : cfg.end;
    e.days = Math.max(0, Math.round((next - e.eff) / DAY));
    e.tx = rate(e.dv);
    e.nj = e.days; e.nd = 0; e.id = 0; e.cpfd = 0;
    if (bal < 0 && e.days > 0) {
      e.nd = -bal * e.days; e.id = e.nd * e.tx / 100 / 360;
      const k = mKey(e.dv);
      if (!peaks[k] || -bal > peaks[k].v) peaks[k] = {v: -bal, e};
    }
  });
  Object.values(peaks).forEach(p => p.e.cpfd = p.v * cfg.cp);

  const ID = ev.reduce((s,e) => s + e.id, 0);
  const CPFD = ev.reduce((s,e) => s + e.cpfd, 0);
  const debBase = ev.filter(e => e.idx !== undefined && !e.cash).reduce((s,e) => s + e.d, 0);
  const CD = debBase * cfg.cd;
  const tc = ev.reduce((s,e) => s + e.c, 0), td = ev.reduce((s,e) => s + e.d, 0);
  const opsC = ev.filter(e => e.idx !== undefined).reduce((s,e) => s + e.c, 0);
  const opsD = ev.filter(e => e.idx !== undefined).reduce((s,e) => s + e.d, 0);
  return {cfg, ev, ID, CPFD, CD, tc, td, opsC, opsD, bal, agios: ID + CPFD + CD, final: bal - ID - CPFD - CD};
}

function render(){
  const err = $("err"); err.textContent = "";
  if (!$("d0").value || !$("dEnd").value) return;
  const r = compute(), {ev} = r;
  const net = r.cfg.net;
  let body = "";
  ev.forEach(e => {
    const sd = e.bal < 0 ? -e.bal : 0, scr = e.bal >= 0 ? e.bal : 0;
    const blue = net && e.idx !== undefined && ev.filter(o => o.idx !== undefined && o.dop === e.dop).length > 1;
    body += `<tr class="${blue ? "net" : ""}"><td>${e.src}</td><td>${fd(e.dop)}</td><td>${fd(e.dv)}</td>
      <td>${cell(e.d)}</td><td>${cell(e.c)}</td><td>${cell(sd)}</td><td>${cell(scr)}</td>
      <td>${!sd && e.days ? e.days : ""}</td><td>${sd && e.days ? e.days : ""}</td><td>${e.tx}%</td>
      <td>${cell(e.nd)}</td><td class="${e.id ? "hl" : ""}">${cell(e.id)}</td><td class="${e.cpfd ? "hl" : ""}">${cell(e.cpfd)}</td>
      <td>${e.idx !== undefined ? `<button class="x" data-i="${e.idx}" aria-label="Supprimer">✕</button>` : ""}</td></tr>`;
  });
  let b = r.bal;
  const cap = (name, v) => { b -= v; return `<tr class="cap"><td>${name}</td><td>${fd(r.cfg.end)}</td><td>${fd(r.cfg.end)}</td><td>${n3(v)}</td><td></td>
    <td>${b < 0 ? n3(-b) : ""}</td><td>${b >= 0 ? n3(b) : ""}</td><td colspan="7"></td></tr>`; };
  body += cap("Capitalisation ID", r.ID) + cap("Capitalisation CPFD", r.CPFD) + cap("Capitalisation CD", r.CD);
  body += `<tr class="fin"><td>Solde final</td><td>${fd(r.cfg.end)}</td><td>${fd(r.cfg.end)}</td><td colspan="2"></td>
    <td>${r.final < 0 ? n3(-r.final) : ""}</td><td>${r.final >= 0 ? n3(r.final) : ""}</td><td colspan="7"></td></tr>`;
  const sNj = ev.reduce((s,e) => s + (e.bal >= 0 ? e.days : 0), 0), sNd = ev.reduce((s,e) => s + (e.bal < 0 ? e.days : 0), 0);
  body += `<tr class="tot"><td>Total</td><td></td><td></td><td>${n3(r.td + r.agios)}</td><td>${n3(r.tc)}</td><td></td><td></td>
    <td>${sNj}</td><td>${sNd}</td><td></td><td>${n3(ev.reduce((s,e) => s + e.nd, 0))}</td><td>${n3(r.ID)}</td><td>${n3(r.CPFD)}</td><td></td></tr>`;

  $("tbl").innerHTML = `<thead><tr><th>Source</th><th>Dop</th><th>Dv</th><th>D</th><th>C</th><th>SD</th><th>SC</th>
    <th>NjC</th><th>NjD</th><th>TxD</th><th>ND</th><th>ID</th><th>CPFD</th><th></th></tr></thead><tbody>${body}</tbody>`;

  const card = (l, v) => `<div class="stat"><span>${l}</span><b>${v}</b></div>`;
  $("cards").innerHTML = card("Solde initial", n3(r.cfg.s0) + " DT") + card("Total crédits", n3(r.opsC) + " DT") +
    card("Total débits", n3(r.opsD) + " DT") + card("Agios à débiter", n3(r.agios) + " DT") + card("Solde final", n3(r.final) + " DT");

  const sumND = ev.reduce((s,e) => s + e.nd, 0);
  $("agios").innerHTML = `<h2>Détail des agios</h2>
    <p><b>Intérêts débiteurs :</b> ID = Σ (ND × taux) / 360 = ${n3(r.ID)} (somme des nombres débiteurs : ${n3(sumND)})</p>
    <p><b>Commission du plus fort découvert :</b> CPFD = ${n3(r.CPFD)}</p>
    <p><b>Commission de débit :</b> CD = ${n3(r.CD)}</p>
    <p><b>Total des agios à débiter :</b> Agios = ${n3(r.ID)} + ${n3(r.CPFD)} + ${n3(r.CD)} = <b>${n3(r.agios)}</b></p>`;

  $("rateList").innerHTML = rates.length ? rates.map((x,i) => `${x.date} : ${x.taux}% <button class="x" data-r="${i}" aria-label="Supprimer">✕</button>`).join("<br>") : "";
}

function setDefaults(){
  $("d0").value = "2026-07-01"; $("dEnd").value = "2026-09-30"; $("s0").value = 5000; $("tx0").value = 8.52;
  $("cp").value = 0.05; $("cd").value = 0.025; $("vc").value = 1; $("vd").value = 1; $("net").checked = true;
}
function sample(){
  setDefaults();
  rates = [{date:"2026-08-01", taux:8.61}, {date:"2026-09-01", taux:8.52}];
  ops = [["Virement réalisé par la société","07-07",8000],["Remise de chèque à l'encaissement","07-09",10000],
    ["Effet domicilié","08-04",27000],["Versement chèque","08-09",10000],["Retrait en espèces","08-16",25000],
    ["Versement chèque","08-16",36000],["Effet domicilié","09-03",9000],["Virement ordonné","09-15",3000],
    ["Versement en espèces","09-17",10000],["Versement en espèces","09-29",13000],["Effet domicilié","09-30",6000]]
    .map(([type,d,amt]) => ({type, dop:"2026-"+d, amt}));
  render();
}

$("add").onclick = () => {
  const type = $("type").value, dop = $("dop").value, amt = +$("amt").value;
  if (!type || !dop || !(amt > 0)) { $("err").textContent = "Choisissez un type, une date et un montant supérieur à 0."; return; }
  ops.push({type, dop, amt}); $("amt").value = ""; render();
};
$("addRate").onclick = () => {
  if (!$("rDate").value || $("rTx").value === "") return;
  rates.push({date:$("rDate").value, taux:+$("rTx").value}); $("rTx").value = ""; render();
};
$("calc").onclick = render;
$("sample").onclick = sample;
$("reset").onclick = () => { ops = []; rates = []; setDefaults(); render(); };
document.addEventListener("click", e => {
  if (e.target.dataset.i !== undefined) { ops.splice(+e.target.dataset.i, 1); render(); }
  if (e.target.dataset.r !== undefined) { rates.splice(+e.target.dataset.r, 1); render(); }
});
document.querySelectorAll("#d0,#dEnd,#s0,#tx0,#cp,#cd,#vc,#vd,#net").forEach(el => el.addEventListener("change", render));

sample();