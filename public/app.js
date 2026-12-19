"use strict";
const $ = s => document.querySelector(s);
const app = $("#app"), CFG = window.CONFIG || {};
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const data = d => new Date(d).toLocaleDateString("pt-BR", {day:"numeric", month:"long", year:"numeric"});
let perfil = null, vez = 0;

/* ---------- utilidades ---------- */
async function api(acao, dados = {}) {
  let r, j;
  try {
    r = await fetch("/api", { method: "POST", headers: { "Content-Type": "application/json", "x-app": "1" }, body: JSON.stringify({ acao, ...dados }) });
    j = await r.json();
  } catch { throw new Error("Sem conexão com o servidor. Tente de novo."); }
  if (!r.ok) {
    if (r.status === 401 && perfil) { perfil = null; rota(); }
    throw new Error(j.erro);
  }
  return j.dados;
}
const traduz = e => e?.message || "Algo deu errado. Tente de novo.";
let alvoMsg = null;
function msg(texto, ok) { const el = alvoMsg?.isConnected ? alvoMsg : $("#msg"); if (el) { el.textContent = texto; el.className = "msg " + (ok ? "ok" : "bad"); } }
const msg2 = t => { $("#senha-nova").textContent = t; };
function form(sel, fn) {
  const f = $(sel);
  f.onsubmit = async e => {
    e.preventDefault();
    alvoMsg = f.querySelector("[role=status]");
    const b = e.submitter || f.querySelector("button"); b.disabled = true; msg("");
    try { await fn(Object.fromEntries(new FormData(f)), f); }
    catch (err) { msg(traduz(err)); }
    b.disabled = false;
  };
}
function confirmar(botao, fn) {              // dois cliques para apagar
  botao.onclick = async () => {
    if (!botao.dataset.c) { botao.dataset.c = 1; botao.textContent = "Clique de novo para apagar"; return; }
    try { await fn(); } catch (e) { msg(traduz(e)); }
  };
}
// o título só é trocado automaticamente se o campo estiver vazio ou ainda tiver o título anterior do vídeo
const confirm_titulo = (campo) => campo.dataset.auto === campo.value;
const ir = h => { if (location.hash === h) rota(); else location.hash = h; };

/* texto da aula: parágrafos, ```blocos de código```, `código` e **negrito** */
function formatar(txt) {
  return String(txt).replace(/\r/g, "").split("```").map((parte, i) => i % 2
    ? `<pre>${esc(parte.replace(/^\n|\n$/g, ""))}</pre>`
    : parte.split(/\n{2,}/).filter(p => p.trim()).map(p => `<p>${esc(p.trim())
        .replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/\n/g, "<br>")}</p>`).join("")
  ).join("");
}
function ytId(v) {
  v = String(v || "").trim();
  if (/^[\w-]{11}$/.test(v)) return v;
  try {
    const u = new URL(v.startsWith("http") ? v : "https://" + v);
    const h = u.hostname.toLowerCase().replace(/^(www\.|m\.)/, "");
    const p = u.pathname.split("/").filter(Boolean);
    const id = h === "youtu.be" ? p[0] : ["youtube.com", "youtube-nocookie.com"].includes(h) ? (p[0] === "watch" ? u.searchParams.get("v") : ["embed", "shorts", "live"].includes(p[0]) ? p[1] : null) : null;
    return /^[\w-]{11}$/.test(id || "") ? id : null;
  } catch { return null; }
}
function slidesEmbed(v) {
  v = String(v || "").trim();
  if (!/^https:\/\//i.test(v)) return "";
  let src = null;
  const pub = v.match(/^https:\/\/docs\.google\.com\/presentation\/d\/e\/([\w-]+)/), dd = v.match(/^https:\/\/docs\.google\.com\/presentation\/d\/([\w-]{10,})/);
  if (pub) src = `https://docs.google.com/presentation/d/e/${pub[1]}/embed?start=false&loop=false&delayms=3000`;
  else if (dd && dd[1] !== "e") src = `https://docs.google.com/presentation/d/${dd[1]}/embed`;
  else if (/\.pdf(\?|$)/i.test(v)) src = v;
  if (!src) return "";
  return `<div class="slides"><iframe src="${esc(src)}" title="Slides da aula" allowfullscreen loading="lazy" referrerpolicy="strict-origin-when-cross-origin"></iframe></div><p class="mut" style="margin-top:10px">Os slides não abriram? <a href="${esc(v)}" target="_blank" rel="noopener noreferrer">Abrir em outra aba ↗</a> (o arquivo precisa estar compartilhado como "qualquer pessoa com o link").</p>`;
}
function midia(v) {
  const id = ytId(v);
  if (id) return `<div class="video-aula"><iframe src="https://www.youtube.com/embed/${id}" title="Vídeo da aula" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" loading="lazy"></iframe><div class="video-bar"><span>Videoaula • YouTube</span><a href="https://www.youtube.com/watch?v=${id}" target="_blank" rel="noopener noreferrer">Assistir no YouTube ↗</a></div></div>`;
  if (/^https:\/\//i.test(v || "") && /\.mp4(\?|$)/i.test(v)) return `<video src="${esc(v)}" controls></video>`;
  return "";
}

/* ---------- ícones, migalhas e menu ---------- */
const ICONES = {
  home:'<path d="M3 11 12 3l9 8"/><path d="M5 10v10h14V10"/>',
  book:'<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/>',
  award:'<circle cx="12" cy="9" r="6"/><path d="m8.5 14-1.5 7 5-3 5 3-1.5-7"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  users:'<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.5 3-5.5 7-5.5s7 2 7 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c2.4.6 4 2.2 4 5.2"/>',
  chart:'<path d="M4 20V4"/><path d="M4 20h16"/><path d="m8 15 4-5 3 3 5-7"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  check:'<path d="m5 12 5 5 9-10"/>',
  play:'<path d="M8 5v14l11-7z"/>',
  video:'<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/>',
  code:'<path d="m8 8-5 4 5 4M16 8l5 4-5 4M14 5l-4 14"/>',
  file:'<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5"/>',
  chev:'<path d="m6 9 6 6 6-6"/>',
  cap:'<path d="m2 9 10-5 10 5-10 5z"/><path d="M6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pie:'<path d="M12 3v9h9"/><path d="M20.5 15A9 9 0 1 1 9 3.5"/>',
  arrow:'<path d="M5 12h14M13 6l6 6-6 6"/>',
};
const I = (n, s = 20) => `<svg class="ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONES[n] || ""}</svg>`;
const pct = (f, t) => t ? Math.round(100 * Number(f) / Number(t)) : 0;
const ha = d => {
  const s = (Date.now() - new Date(d)) / 1000;
  if (s < 90) return "agora há pouco";
  if (s < 3600) return `há ${Math.round(s / 60)} min`;
  if (s < 86400) return `há ${Math.round(s / 3600)} h`;
  if (s < 172800) return "ontem";
  return new Date(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
};
function migalhas(itens) {                   // [["Texto","#/rota"], ["Atual"]]
  $("#crumbs").innerHTML = itens.map((x, k) => k < itens.length - 1 ? `<a href="${x[1]}">${esc(x[0])}</a><span aria-hidden="true">›</span>` : `<b aria-current="page">${esc(x[0])}</b>`).join("");
}
function montarMenu(pag) {
  const prof = perfil.papel === "professor";
  const itens = prof
    ? [["", "#/", "Painel", "chart"], ["cursos", "#/cursos", "Cursos", "book"], ["alunos", "#/alunos", "Alunos", "users"], ["certificados", "#/certificados", "Certificados", "award"], ["senha", "#/senha", "Perfil", "user"]]
    : [["", "#/", "Início", "home"], ["cursos", "#/cursos", "Meus cursos", "book"], ["certificados", "#/certificados", "Certificados", "award"], ["senha", "#/senha", "Perfil", "user"]];
  const ativo = ["curso", "editar", "aula"].includes(pag) ? "cursos" : pag;
  $("#menu").innerHTML = itens.map(([k, h, t, ic]) => `<a href="${h}" ${k === ativo ? 'aria-current="page"' : ""}>${I(ic)}<span class="txt">${t}</span></a>`).join("");
  $("#papel").textContent = prof ? "Professor" : "Aluno";
}
const capaCurso = (id) => `<div class="capa c${Number(id) % 4}" aria-hidden="true">${I("code", 44)}</div>`;
const vazio = (titulo, texto, acao = "") => `<div class="card vazio"><h3>${titulo}</h3><p style="margin:0 auto 14px">${texto}</p>${acao}</div>`;

/* ---------- conta ---------- */
const LOGO = `<svg class="logo-inline" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><defs><linearGradient id="auth-gradient" x2="1" y2="1"><stop stop-color="#1fb68d"/><stop offset="1" stop-color="#0a6a58"/></linearGradient></defs><rect width="96" height="96" rx="25" fill="url(#auth-gradient)"/><path d="M19 70 39 49 51 61 77 29" fill="none" stroke="#a7f3d0" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><path d="M20 25H61L51 36H40V52L29 64V36H20Z" fill="white"/><path d="M62 29H77V44" fill="none" stroke="#a7f3d0" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
function telaEntrar(modo = "entrar") {
  const criar = modo === "criar";
  app.innerHTML = `<div class="auth"><aside class="auth-art"><a class="marca" href="#/">${LOGO}<span>${esc(document.title)}</span></a><span class="eyebrow">Educação digital</span><h2>Seu futuro começa aqui.</h2><p>Aprenda no seu ritmo, pratique e conquiste novas habilidades.</p><ul class="auth-lista"><li><span class="ico-box">${I("play")}</span>Videoaulas objetivas</li><li><span class="ico-box">${I("code")}</span>Exercícios de código corrigidos na hora</li><li><span class="ico-box">${I("award")}</span>Certificado ao concluir</li></ul></aside>
  <section class="auth-form"><h1>${criar ? "Crie sua conta" : "Bem-vindo de volta!"}</h1><p class="mut">${criar ? "Comece sua jornada de aprendizagem." : "Entre para continuar seus estudos."}</p>
  <a class="google-login" href="/api?google=start"><span class="google-g">G</span> Continuar com Google</a><div class="auth-divider">ou continue com e-mail</div><form id="f" style="margin-top:20px">
    ${criar ? `<label>Nome completo<input name="nome" required minlength="2" maxlength="80" autocomplete="name"><small>Como aparecerá no certificado.</small></label>` : ""}
    <label>E-mail<input name="email" type="email" placeholder="voce@exemplo.com" required autocomplete="email"></label>
    <label>Senha<span class="password-wrap"><input name="senha" type="password" required minlength="6" maxlength="100" placeholder="${criar ? "No mínimo 6 caracteres" : "Sua senha"}" autocomplete="${criar ? "new-password" : "current-password"}"><button type="button" class="password-toggle" aria-label="Mostrar senha">Mostrar</button></span></label>
    ${criar ? `<label>Confirme sua senha<span class="password-wrap"><input name="confirmacao" type="password" required minlength="6" maxlength="100" autocomplete="new-password"><button type="button" class="password-toggle" aria-label="Mostrar senha">Mostrar</button></span></label>` : ""}
    <p id="msg" role="status" class="msg" style="margin-top:0"></p><button class="btn">${criar ? "Criar conta" : "Entrar"} ${I("arrow", 18)}</button></form>
  <p class="auth-switch"><span>${criar ? "Já tem uma conta?" : "Ainda não tem uma conta?"}</span><button type="button" class="auth-switch-link" data-m="${criar ? "entrar" : "criar"}">${criar ? "Entrar" : "Cadastre-se"}</button></p>
  ${criar ? "" : `<p class="mut" style="text-align:center;margin:0 auto">Esqueceu a senha? Peça uma nova ao professor.</p>`}</section></div>`;
  app.querySelectorAll("[data-m]").forEach(b => b.onclick = () => telaEntrar(b.dataset.m));
  const error = new URLSearchParams(location.search).get("auth_error");
  if (error) { msg(error); history.replaceState(null, "", location.pathname + location.hash); }
  app.querySelectorAll(".password-toggle").forEach(b => b.onclick = () => { const i = b.previousElementSibling; i.type = i.type === "password" ? "text" : "password"; b.textContent = i.type === "password" ? "Mostrar" : "Ocultar"; b.setAttribute("aria-label", b.textContent + " senha"); });
  form("#f", async v => { if (criar && v.senha !== v.confirmacao) throw new Error("As senhas não coincidem."); await api(criar ? "cadastrar" : "entrar", v); await sessao(); });
}
function telaSenha() {
  migalhas([["Início", "#/"], ["Perfil"]]);
  app.innerHTML = `<div class="titulo-pagina"><div><h1>Perfil</h1><p>Seus dados e sua senha.</p></div></div>
  <section class="card estreito"><div class="perfil-cab"><span class="avatar">${esc(perfil.nome.trim()[0] || "?").toUpperCase()}</span><div><h2>${esc(perfil.nome)}</h2><p class="mut">${perfil.papel === "professor" ? "Professor" : "Aluno"}${perfil.email ? " · " + esc(perfil.email) : ""}</p></div></div>
  <h3>Trocar senha</h3><form id="f"><label>Senha atual<input name="atual" type="password" required autocomplete="current-password"></label><label>Senha nova<input name="nova" type="password" minlength="6" required autocomplete="new-password"></label><p id="msg" role="status" class="msg"></p><button class="btn">Salvar senha</button></form></section>`;
  const link = document.createElement("a"); link.className = "google-login"; link.href = "/api?google=start&link=1"; link.textContent = "Vincular minha conta Google"; api("googleDisponivel").then(ok => { if (ok && $("#f")?.elements.atual) $("#f").after(link); }).catch(() => {});
  form("#f", async (v, f) => { await api("trocarSenha", v); f.reset(); msg("Senha trocada.", true); });
}

/* ---------- aluno ---------- */
function cartaoCurso(c) {
  const p = pct(c.feitas, c.total);
  return `<a class="curso-card" href="#/curso/${c.id}">${capaCurso(c.id)}<div class="curso-corpo"><h3>${esc(c.titulo)}</h3><p class="mut">${c.total} aulas · ${c.horas} h</p><div class="prog-linha"><progress max="${c.total || 1}" value="${c.feitas}" aria-label="Progresso de ${esc(c.titulo)}"></progress><b>${p}%</b></div><div class="acoes"><span class="btn sec" style="min-height:40px;padding:8px 16px">${p === 100 ? "Rever curso" : c.feitas ? "Continuar" : "Começar"}</span></div></div></a>`;
}
async function inicio(v) {
  if (perfil.papel === "professor") return painel(v);
  const cursos = await api("cursos");
  if (v !== vez) return;
  migalhas([["Início"]]);
  const andamento = cursos.find(c => Number(c.feitas) > 0 && Number(c.feitas) < Number(c.total)) || cursos.find(c => Number(c.feitas) < Number(c.total));
  const banner = andamento ? (() => { const p = pct(andamento.feitas, andamento.total); return `<section class="continuar" aria-label="Continue de onde parou"><div><span class="eyebrow">Continue de onde parou</span><h2>${esc(andamento.titulo)}</h2><div class="prog-linha"><progress max="${andamento.total || 1}" value="${andamento.feitas}" aria-label="Progresso"></progress><span>${p}% concluído</span></div></div><a class="btn claro" href="#/curso/${andamento.id}">${Number(andamento.feitas) ? "Continuar" : "Começar"} ${I("arrow", 18)}</a></section>`; })() : "";
  app.innerHTML = `<div class="titulo-pagina"><div><h1>Olá, ${esc(perfil.nome.split(" ")[0])}!</h1><p>Vamos continuar aprendendo hoje.</p></div></div>${banner}
  <div class="section-heading"><h2>Meus cursos</h2><a href="#/cursos">Ver todos</a></div>
  ${cursos.length ? `<div class="cards">${cursos.map(cartaoCurso).join("")}</div>` : vazio("Nenhum curso por aqui ainda", "Volte quando o professor liberar o primeiro.")}`;
}
async function cursosPag(v) {
  if (perfil.papel === "professor") return cursosProf(v);
  const cursos = await api("cursos");
  if (v !== vez) return;
  migalhas([["Início", "#/"], ["Meus cursos"]]);
  app.innerHTML = `<div class="titulo-pagina"><div><h1>Meus cursos</h1><p>Todos os cursos disponíveis para você.</p></div></div>${cursos.length ? `<div class="cards">${cursos.map(cartaoCurso).join("")}</div>` : vazio("Nenhum curso publicado", "Quando o professor publicar um curso, ele aparece aqui.")}`;
}
async function certificadosPag(v) {
  const prof = perfil.papel === "professor";
  const lista = await api(prof ? "certificadosProf" : "meusCertificados");
  if (v !== vez) return;
  migalhas([["Início", "#/"], ["Certificados"]]);
  app.innerHTML = `<div class="titulo-pagina"><div><h1>Certificados</h1><p>${prof ? "Certificados emitidos nos seus cursos." : "Os certificados que você conquistou."}</p></div></div>` + (!lista.length
    ? vazio("Nenhum certificado ainda", prof ? "Eles aparecem aqui quando um aluno conclui um curso." : "Conclua todas as aulas de um curso para receber o seu.", prof ? "" : `<a class="btn" href="#/cursos">Ver meus cursos</a>`)
    : `<div class="card tabela"><table class="empilha"><thead><tr>${prof ? "<th>Aluno</th>" : ""}<th>Curso</th><th>Emitido em</th><th>Código</th><th></th></tr></thead><tbody>${lista.map(t => `<tr>${prof ? `<td data-l="Aluno">${esc(t.nome)}</td>` : ""}<td data-l="Curso">${esc(t.curso_titulo)}</td><td data-l="Emitido em">${data(t.emitido_em)}</td><td data-l="Código"><code>${esc(t.codigo)}</code></td><td class="acao"><a class="btn sec" style="min-height:38px;padding:6px 14px" href="#/validar/${esc(t.codigo)}">Abrir</a></td></tr>`).join("")}</tbody></table></div>`);
}

const MODULOS = { 0: "01 · Fundamentos de POO", 16: "02 · Linguagem Python", 20: "03 · Estruturas da linguagem", 48: "04 · Tratamento de exceções", 52: "05 · Interfaces gráficas" };
async function curso(v, id, aulaId) {
  const { curso: c, aulas, feitas: ids } = await api("curso", { id });
  if (v !== vez) return;
  if (!c) { migalhas([["Meus cursos", "#/cursos"], ["Curso"]]); app.innerHTML = vazio("Curso não disponível", "Ele pode ter sido despublicado.", `<a class="btn" href="#/cursos">Ver cursos</a>`); return; }
  const feitas = new Set(ids);
  let livre = aulas.findIndex(a => !feitas.has(a.id)); if (livre < 0) livre = aulas.length;
  const n = aulas.filter(a => feitas.has(a.id)).length;
  let i = aulaId === "certificado" ? aulas.length : aulas.findIndex(a => a.id === +aulaId);
  if (i < 0 || (i > livre && !feitas.has(aulas[i]?.id))) i = livre;
  if (i >= aulas.length && aulaId !== "certificado" && aulas.length && livre < aulas.length) i = livre;
  const item = (href, num, titulo, feita, pode, k, ic) => `<li class="${feita ? "feita" : ""}"><a href="${href}" class="${pode ? "" : "trava"}" ${pode ? "" : 'tabindex="-1" aria-disabled="true"'} ${k === i ? 'aria-current="step"' : ""}><span class="n">${feita ? I("check", 14) : (ic || num)}</span><span>${esc(titulo)}</span></a></li>`;
  const oficial = c.titulo === "POO com Python — Ementa oficial";
  const grupos = []; // [{titulo, de, ate}]
  if (oficial) { const ks = Object.keys(MODULOS).map(Number).sort((a, b) => a - b); ks.forEach((k, j) => grupos.push({ titulo: MODULOS[k], de: k, ate: Math.min(ks[j + 1] ?? aulas.length, aulas.length) })); }
  else grupos.push({ titulo: null, de: 0, ate: aulas.length });
  const lista = g => `<ol class="trilha">${aulas.slice(g.de, g.ate).map((a, j) => { const k = g.de + j; return item(`#/curso/${c.id}/${a.id}`, k + 1, a.titulo, feitas.has(a.id), k <= livre || feitas.has(a.id), k); }).join("")}</ol>`;
  const menuAulas = grupos.map(g => {
    if (!g.titulo) return lista(g);
    const fe = aulas.slice(g.de, g.ate).filter(a => feitas.has(a.id)).length;
    return `<details class="modulo" ${i >= g.de && i < g.ate ? "open" : ""}><summary><span>${esc(g.titulo)}</span><span class="row" style="gap:6px;flex-wrap:nowrap"><small>${fe}/${g.ate - g.de}</small><span class="seta">${I("chev", 16)}</span></span></summary>${lista(g)}</details>`;
  }).join("");
  const cert = `<ol class="trilha" style="padding-top:6px">${item(`#/curso/${c.id}/certificado`, "★", "Certificado de conclusão", false, aulas.length > 0 && livre === aulas.length, aulas.length, I("award", 14))}</ol>`;
  const p = pct(n, aulas.length);
  const atual = i < aulas.length ? aulas[i] : null;
  migalhas([["Meus cursos", "#/cursos"], [c.titulo, `#/curso/${c.id}`], [atual ? atual.titulo : "Certificado"]]);
  app.innerHTML = `<div class="player"><aside class="curso-lado" aria-label="Conteúdo do curso"><div class="curso-topo"><strong>${esc(c.titulo)}</strong><span>${p}% concluído · ${aulas.length - n ? `faltam ${aulas.length - n} de ${aulas.length} aulas` : "todas as aulas feitas"}</span><progress max="${aulas.length || 1}" value="${n}" aria-label="Progresso do curso"></progress><button type="button" class="btn claro" id="ver-etapas" aria-expanded="false" aria-controls="etapas">${I("book", 18)} Ver etapas do curso <span class="seta">${I("chev", 16)}</span></button></div><nav aria-label="Aulas" id="etapas">${menuAulas}${cert}</nav></aside><section class="aula-main" id="conteudo"></section></div>`;
  $("#ver-etapas").onclick = e => { const lado = $(".curso-lado"), ab = lado.classList.toggle("aberto"); e.currentTarget.setAttribute("aria-expanded", ab); if (ab) $("#etapas [aria-current=step]")?.scrollIntoView({ block: "center" }); };
  const nav = $("#etapas"), atualEl = nav.querySelector("[aria-current=step]");
  if (atualEl && matchMedia("(min-width:901px)").matches) nav.scrollTop = Math.max(0, atualEl.offsetTop - nav.offsetTop - 120);
  const box = $("#conteudo");
  if (!aulas.length) { box.innerHTML = vazio("Este curso ainda não tem aulas", "O professor ainda está montando o conteúdo."); return; }
  if (i === aulas.length) { box.className = "aula-main card"; return certificado(v, box, c); }

  const a = aulas[i], feita = feitas.has(a.id), prox = i + 1 < aulas.length ? `#/curso/${c.id}/${aulas[i + 1].id}` : `#/curso/${c.id}/certificado`;
  box.innerHTML = `<span class="eyebrow">Aula ${i + 1} de ${aulas.length}</span><div class="aula-cab"><h1>${esc(a.titulo)}</h1></div>${midia(a.video)}
    <div class="abas" role="tablist"><button role="tab" id="t-cont" aria-selected="true" aria-controls="p-cont">${I("file", 18)} Conteúdo</button>${slidesEmbed(a.slides) ? `<button role="tab" id="t-sl" aria-selected="false" aria-controls="p-sl">${I("file", 18)} Slides</button>` : ""}<button role="tab" id="t-ex" aria-selected="false" aria-controls="p-ex">${I("code", 18)} Exercício ${feita ? `<span class="selo">feito</span>` : ""}</button></div>
    <div id="p-cont" role="tabpanel" aria-labelledby="t-cont" class="painel-aula">${formatar(a.conteudo)}<div class="row" style="margin-top:22px"><button class="btn" id="ir-ex">Ir para o exercício ${I("arrow", 18)}</button></div></div>
    ${slidesEmbed(a.slides) ? `<div id="p-sl" role="tabpanel" aria-labelledby="t-sl" class="painel-aula larga" hidden>${slidesEmbed(a.slides)}</div>` : ""}<div id="p-ex" role="tabpanel" aria-labelledby="t-ex" class="painel-aula larga" hidden><div id="quiz"></div></div>`;
  const aba = nome => ["cont", "sl", "ex"].forEach(k => { const t = $("#t-" + k), p = $("#p-" + k); if (!t) return; p.hidden = k !== nome; t.setAttribute("aria-selected", k === nome); });
  ["cont", "sl", "ex"].forEach(k => { const t = $("#t-" + k); if (t) t.onclick = () => aba(k); });
  $("#ir-ex").onclick = () => { aba("ex"); $("#p-ex").scrollIntoView({ block: "start" }); };
  if (a.tipo === "codigo") {
    exercicio(c, a, feita, prox);
  } else if (feita) {
    $("#quiz").innerHTML = `<p class="msg ok">Questão respondida corretamente.</p><a class="btn" href="${prox}">Continuar</a>`;
  } else {
    $("#quiz").innerHTML = `<form id="f"><fieldset><legend>${esc(a.pergunta)}</legend>${a.opcoes.map((o, k) => `<label class="opt"><input type="radio" name="r" value="${k}" required><span>${esc(o)}</span></label>`).join("")}</fieldset><p id="msg" role="status" class="msg"></p><button class="btn">Responder</button></form>`;
    form("#f", async d => {
      const r = await api("responder", { aula_id: a.id, resposta: +d.r });
      if (r.certa) ir(`#/curso/${c.id}/${a.id}`); else msg("Ainda não." + (r.dica ? " Dica: " + r.dica : ""));
    });
  }
  if (feita) aba("cont");
}

/* exercício de código: compilado e corrigido no servidor */
function exercicio(c, a, feita, prox) {
  const chave = `codigo:${perfil.id}:${a.id}`;
  let salvo = null; try { salvo = localStorage.getItem(chave); } catch {}
  $("#quiz").innerHTML = `${feita ? `<p class="msg ok">Exercício concluído. <a href="${prox}">Continuar</a></p>` : ""}<h2>Exercício</h2>${formatar(a.pergunta)}<form id="f"><label>Seu código (Python)<textarea name="codigo" class="editor" rows="14" spellcheck="false" autocapitalize="off" autocomplete="off">${esc(salvo ?? a.codigo_inicial)}</textarea></label>
    <p class="mut">Tab recua o código. Para sair do editor pelo teclado, aperte Esc e depois Tab.</p>
    <div class="row"><button class="btn">Executar e corrigir</button><button type="button" class="btn sec" id="reset">Restaurar código</button></div><p id="msg" role="status" class="msg"></p><div id="saida"></div></form>`;
  const t = $(".editor"), guardar = () => { try { localStorage.setItem(chave, t.value); } catch {} };
  t.oninput = guardar;
  let soltar = false;
  t.onkeydown = e => {
    if (e.key === "Escape") { soltar = true; return; }
    if (e.key === "Tab" && !e.shiftKey && !soltar) { e.preventDefault(); t.setRangeText("    ", t.selectionStart, t.selectionEnd, "end"); guardar(); }
    soltar = false;
  };
  $("#reset").onclick = () => { t.value = a.codigo_inicial; guardar(); };
  form("#f", async d => {
    msg("Compilando e executando…", true); $("#saida").innerHTML = "";
    const r = await api("corrigir", { aula_id: a.id, codigo: d.codigo });
    const bloco = (titulo, x) => x ? `<h3>${titulo}</h3><pre>${esc(x)}</pre>` : "";
    msg(r.certa ? "Passou no teste." : `Ainda não passou. ${r.status || ""}${r.dica ? " Dica: " + r.dica : ""}`, r.certa);
    $("#saida").innerHTML = bloco("Erro", r.erro) + bloco("Sua saída", r.saida) + (r.certa ? "" : bloco("Saída esperada", r.esperada));
    if (r.certa) {
      const li = document.querySelector('.trilha a[aria-current]')?.parentElement; li?.classList.add("feita");
      $("#saida").insertAdjacentHTML("beforeend", `<button type="button" class="btn" id="seguir">Continuar ${I("arrow", 18)}</button>`);
      $("#seguir").onclick = () => {
        const links = [...document.querySelectorAll(".trilha a")], k = links.findIndex(l => l.hasAttribute("aria-current"));
        ir(links[k + 1].getAttribute("href"));
      };
      history.replaceState(null, "", `#/curso/${c.id}/${a.id}`);
    }
  });
}

/* ---------- certificado ---------- */
async function certificado(v, box, c) {
  box.innerHTML = "Gerando certificado…";
  try {
    const codigo = await api("certificado", { curso_id: c.id });
    await mostrarCertificado(v, box, codigo);
  } catch (e) { box.innerHTML = `<p class="msg bad">${esc(traduz(e))}</p>`; }
}
async function mostrarCertificado(v, box, codigo) {
  const r = await api("validar", { codigo });
  if (v !== vez) return;
  if (!r) { box.innerHTML = `<h2>Certificado não encontrado</h2><p>Confira o código <code>${esc(codigo)}</code>.</p>`; return; }
  const link = `${location.origin}${location.pathname}#/validar/${r.codigo}`;
  if (!perfil) migalhas([["Validação de certificado"]]);
  box.innerHTML = `<h2>Certificado válido</h2><p>${esc(r.nome)} concluiu ${esc(r.curso_titulo)} em ${data(r.emitido_em)}.</p><canvas width="1600" height="1130" role="img" aria-label="Certificado de ${esc(r.nome)}"></canvas><div class="row"><button class="btn" id="bx">Baixar PNG</button></div><p class="mut">Link de validação: <a href="${esc(link)}">${esc(link)}</a></p>`;
  try { await Promise.race([Promise.all([document.fonts.load('700 80px "Space Grotesk"'), document.fonts.load("400 30px Inter")]), new Promise(s => setTimeout(s, 2000))]); } catch {}
  const cv = box.querySelector("canvas"), x = cv.getContext("2d");
  x.fillStyle = "#fbfaf6"; x.fillRect(0, 0, 1600, 1130);
  x.strokeStyle = "#0b7a6e"; x.lineWidth = 18; x.strokeRect(40, 40, 1520, 1050); x.lineWidth = 2; x.strokeRect(70, 70, 1460, 990);
  x.textAlign = "center";
  const t = (s, y, z, cor, peso = 400) => { do { x.font = `${peso} ${z}px ${peso > 400 ? '"Space Grotesk"' : "Inter"}, sans-serif`; z -= 2; } while (x.measureText(s).width > 1320 && z > 16); x.fillStyle = cor; x.fillText(s, 800, y); };
  const logoCert = new Image();
  logoCert.src = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA5NiA5NiI+PGRlZnM+PGxpbmVhckdyYWRpZW50IGlkPSJnIiB4Mj0iMSIgeTI9IjEiPjxzdG9wIHN0b3AtY29sb3I9IiMxNTliODAiLz48c3RvcCBvZmZzZXQ9IjEiIHN0b3AtY29sb3I9IiMwNzU3NGYiLz48L2xpbmVhckdyYWRpZW50PjwvZGVmcz48cmVjdCB3aWR0aD0iOTYiIGhlaWdodD0iOTYiIHJ4PSIyNSIgZmlsbD0idXJsKCNnKSIvPjxwYXRoIGQ9Ik0xOSA3MCAzOSA0OSA1MSA2MSA3NyAyOSIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjYTdmM2QwIiBzdHJva2Utd2lkdGg9IjkiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIvPjxwYXRoIGQ9Ik0yMCAyNUg2MUw1MSAzNkg0MFY1MkwyOSA2NFYzNkgyMFoiIGZpbGw9IndoaXRlIi8+PHBhdGggZD0iTTYyIDI5SDc3VjQ0IiBmaWxsPSJub25lIiBzdHJva2U9IiNhN2YzZDAiIHN0cm9rZS13aWR0aD0iOCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIi8+PC9zdmc+";
  try {
    await logoCert.decode();
    x.drawImage(logoCert, 758, 91, 84, 84);
  } catch { /* Mantém o nome da plataforma se a imagem falhar. */ }
  t((CFG.escola || "").toUpperCase(), 213, 30, "#0b7a6e", 700);
  t("Certificado de conclusão", 310, 76, "#14262b", 700);
  t("Certificamos que", 420, 32, "#566a70");
  t(r.nome, 540, 88, "#14262b", 700);
  x.fillStyle = "#d9a12b"; x.fillRect(500, 580, 600, 5);
  t(`concluiu o curso ${r.curso_titulo}`, 670, 40, "#14262b");
  t(`com ${r.aulas} aulas e carga horária de ${r.horas} horas.`, 725, 32, "#566a70");
  t(data(r.emitido_em), 775, 26, "#14262b");
  if (r.assinatura_autorizada) {
    const assinatura = new Image();
    assinatura.src = "data:image/png;base64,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";
    try { await assinatura.decode();
      const escala = Math.min(260 / assinatura.width, 100 / assinatura.height);
      const w = assinatura.width * escala, h = assinatura.height * escala;
      x.drawImage(assinatura, 800 - w / 2, 886 - h, w, h);
    } catch { box.insertAdjacentHTML("beforeend", '<p class="mut">Não foi possível carregar a assinatura.</p>'); }
  }
  x.strokeStyle = "#14262b"; x.lineWidth = 2; x.beginPath(); x.moveTo(530, 892); x.lineTo(1070, 892); x.stroke();
  t(r.professor_nome || "Professor responsável não informado", 925, 32, "#14262b", 700);
  t("Professor responsável pelo curso", 953, 23, "#566a70");
  t("Código " + r.codigo, 993, 22, "#566a70");
  t("Valide em " + link, 1025, 20, "#566a70");
  $("#bx").onclick = () => cv.toBlob(b => baixar(b, "certificado.png"));
}
function baixar(blob, nome) {
  const u = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = u; a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000);
}

/* ---------- professor ---------- */
function grafico(semanas) {
  const W = 640, H = 270, L = 40, R = 14, T = 14, B = 34, vals = semanas.map(s => Number(s.total));
  const max = Math.max(...vals, 0);
  const passo = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000].find(p => p * 4 >= max) || Math.ceil(max / 4);
  const topo = passo * 4, n = vals.length;
  const x = k => L + (n === 1 ? (W - L - R) / 2 : k * (W - L - R) / (n - 1)), y = val => T + (H - T - B) * (1 - val / topo);
  const pts = vals.map((val, k) => [x(k), y(val)]);
  const linha = pts.map((p, k) => (k ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
  const area = `${linha} L${x(n - 1).toFixed(1)} ${y(0)} L${x(0).toFixed(1)} ${y(0)} Z`;
  const grade = [0, 1, 2, 3, 4].map(g => `<line class="grade" x1="${L}" x2="${W - R}" y1="${y(g * passo)}" y2="${y(g * passo)}"/><text x="${L - 8}" y="${y(g * passo) + 4}" text-anchor="end">${g * passo}</text>`).join("");
  const rotulos = semanas.map((s, k) => `<text x="${x(k)}" y="${H - 10}" text-anchor="middle">${esc(s.rotulo)}</text>`).join("");
  const dots = pts.map((p, k) => `<circle class="ponto" cx="${p[0]}" cy="${p[1]}" r="${k === n - 1 ? 5 : 3.5}"><title>Semana de ${esc(semanas[k].rotulo)}: ${vals[k]} aulas</title></circle>`).join("");
  return `<svg class="grafico" viewBox="0 0 ${W} ${H}" role="img" aria-label="Aulas concluídas por semana nas últimas ${n} semanas. Total: ${vals.reduce((a, b) => a + b, 0)}.">${grade}<path class="area" d="${area}"/><path class="linha" d="${linha}"/>${dots}${rotulos}</svg>`;
}
async function painel(v) {
  const [r, cursos] = await Promise.all([api("resumo"), api("painel")]);
  if (v !== vez) return;
  migalhas([["Painel"]]);
  const stat = (ic, rot, val) => `<div class="stat"><span class="ico-box">${I(ic, 22)}</span><div><strong>${val}</strong><small>${rot}</small></div></div>`;
  const total = r.semanas.reduce((s, x) => s + Number(x.total), 0);
  const atv = r.recentes.map(x => `<li><span class="ico-box">${I(x.tipo === "certificado" ? "award" : "check", 18)}</span><div><p><b>${esc(x.nome)}</b> ${x.tipo === "certificado" ? "recebeu o certificado de" : "concluiu"} ${esc(x.detalhe)}</p><small>${ha(x.quando)}</small></div></li>`).join("");
  app.innerHTML = `<div class="titulo-pagina"><div><h1>Painel do Professor</h1><p>Acompanhe seus cursos e o desempenho dos alunos.</p></div><a class="btn" href="#/editar/novo">${I("plus", 18)} Novo curso</a></div>
  <div class="stats">${stat("book", "Cursos publicados", Number(r.publicados))}${stat("users", "Alunos ativos", Number(r.alunos))}${stat("pie", "Média de conclusão", Number(r.media) + "%")}${stat("award", "Certificados emitidos", Number(r.certificados))}</div>
  <div class="dois"><section class="card" aria-labelledby="h-prog"><h2 id="h-prog">Progresso dos alunos</h2><p class="mut" style="margin-top:-6px">Aulas concluídas por semana, nas últimas ${r.semanas.length} semanas${total ? "" : ". Ainda sem atividade neste período"}.</p>${grafico(r.semanas)}</section>
  <section class="card" aria-labelledby="h-atv"><h2 id="h-atv">Atividades recentes</h2>${atv ? `<ul class="atividades">${atv}</ul>` : `<p class="mut">As conclusões de aulas e os certificados dos alunos aparecem aqui.</p>`}</section></div>
  <div class="section-heading"><h2>Seus cursos</h2><a href="#/cursos">Gerenciar</a></div>
  ${cursos.length ? `<div class="cards">${cursos.slice(0, 4).map(cartaoProf).join("")}</div>` : vazio("Você ainda não tem cursos", "Crie o primeiro e adicione as aulas.", `<a class="btn" href="#/editar/novo">Criar curso</a>`)}`;
}
const cartaoProf = c => `<a class="curso-card" href="#/editar/${c.id}">${capaCurso(c.id)}<div class="curso-corpo"><h3>${esc(c.titulo)}</h3><p><span class="chip ${c.publicado ? "" : "cinza"}">${c.publicado ? "Publicado" : "Rascunho"}</span></p><p class="mut">${c.horas} h · ${esc((c.descricao || "").slice(0, 90))}</p><div class="acoes"><span class="btn sec" style="min-height:40px;padding:8px 16px">Gerenciar curso</span></div></div></a>`;
async function cursosProf(v) {
  const cursos = await api("painel");
  if (v !== vez) return;
  migalhas([["Painel", "#/"], ["Cursos"]]);
  app.innerHTML = `<div class="titulo-pagina"><div><h1>Cursos</h1><p>Crie, edite e publique seus cursos.</p></div><a class="btn" href="#/editar/novo">${I("plus", 18)} Novo curso</a></div>${cursos.length ? `<div class="cards">${cursos.map(cartaoProf).join("")}</div>` : vazio("Você ainda não tem cursos", "Crie o primeiro e adicione as aulas.", `<a class="btn" href="#/editar/novo">Criar curso</a>`)}`;
}
async function alunosPag(v) {
  const l = await api("alunosProf");
  if (v !== vez) return;
  migalhas([["Painel", "#/"], ["Alunos"]]);
  app.innerHTML = `<div class="titulo-pagina"><div><h1>Alunos</h1><p>Quem já começou algum dos seus cursos.</p></div></div>` + (!l.length ? vazio("Nenhum aluno com atividade", "Os alunos aparecem aqui depois de concluírem a primeira aula.")
    : `<div class="card tabela"><table class="empilha"><thead><tr><th>Aluno</th><th>Curso</th><th style="min-width:170px">Progresso</th><th>Última atividade</th><th>Certificado</th></tr></thead><tbody>${l.map(a => `<tr><td data-l="Aluno"><b>${esc(a.nome)}</b><br><span class="mut">${esc(a.email)}</span></td><td data-l="Curso">${esc(a.curso)}</td><td data-l="Progresso"><div class="prog-linha"><progress max="${a.total || 1}" value="${a.feitas}" aria-label="Progresso de ${esc(a.nome)}"></progress><b>${pct(a.feitas, a.total)}%</b></div></td><td data-l="Última atividade">${ha(a.ultima)}</td><td data-l="Certificado">${a.certificado ? `<a href="#/validar/${esc(a.certificado)}">${esc(a.certificado)}</a>` : `<span class="chip cinza">Pendente</span>`}</td></tr>`).join("")}</tbody></table></div>`);
}
async function editar(v, id) {
  const novo = id === "novo";
  const { curso: c, aulas, turma, respostas } = novo
    ? { curso: { titulo:"", descricao:"", horas:1, publicado:false }, aulas: [], turma: [], respostas: [] }
    : await api("editar", { id: +id });
  if (v !== vez) return;
  migalhas([["Painel", "#/"], ["Cursos", "#/cursos"], [novo ? "Novo curso" : c.titulo]]);
  app.innerHTML = `<div class="titulo-pagina"><div><h1>${novo ? "Novo curso" : esc(c.titulo)}</h1><p>Dados do curso, aulas, vídeos e alunos.</p></div></div>
  <form class="card" id="f"><label>Título<input name="titulo" required minlength="2" maxlength="100" value="${esc(c.titulo)}"></label>
    <label>Descrição<textarea name="descricao" rows="2">${esc(c.descricao)}</textarea></label>
    <label>Carga horária<input name="horas" type="number" min="1" max="2000" required value="${c.horas}"></label>
    <label class="row"><input type="checkbox" name="publicado" ${c.publicado ? "checked" : ""}> Publicado (visível para os alunos)</label>
    <p id="msg" role="status"></p><div class="row"><button class="btn">Salvar curso</button>${novo ? "" : `<button type="button" class="btn perigo" id="apagar">Apagar curso</button>`}</div></form>
  ${novo ? "" : `<section class="card"><div class="row entre"><h2>Aulas</h2><a class="btn" href="#/aula/${c.id}/nova">Nova aula</a></div><div class="tabela"><table><tbody>${aulas.map((a, i) =>
    `<tr><td>${i + 1}</td><td>${esc(a.titulo)}</td><td><div class="row"><button class="btn sec" data-mv="${a.id}" data-s="-1" ${i ? "" : "disabled"} aria-label="Subir aula">↑</button><button class="btn sec" data-mv="${a.id}" data-s="1" ${i < aulas.length - 1 ? "" : "disabled"} aria-label="Descer aula">↓</button><a class="btn sec" href="#/aula/${c.id}/${a.id}">Editar</a></div></td></tr>`).join("") || "<tr><td>Nenhuma aula. Adicione a primeira.</td></tr>"}</tbody></table></div></section>
  <section class="card"><div class="row entre"><h2>Alunos</h2>${turma.length ? `<button class="btn sec" id="csv">Exportar CSV</button>` : ""}</div>${turma.length ? `<div class="tabela"><table><thead><tr><th>Nome</th><th>E-mail</th><th>Progresso</th><th>Certificado</th><th>Senha</th></tr></thead><tbody>${turma.map(t =>
    `<tr><td>${esc(t.nome)}</td><td>${esc(t.email)}</td><td>${t.feitas}/${t.total}</td><td>${t.certificado ? `<a href="#/validar/${esc(t.certificado)}">${esc(t.certificado)}</a>` : "Pendente"}</td><td><button type="button" class="btn sec" data-senha="${esc(t.id)}">Gerar nova</button></td></tr>`).join("")}</tbody></table></div>` : "<p>Os alunos aparecem aqui quando acertam o primeiro exercício.</p>"}
  ${respostas.length ? `<h3>Códigos enviados</h3>${respostas.map(r => `<details><summary>${esc(r.nome)}: ${esc(r.aula)}</summary><pre>${esc(r.resposta)}</pre></details>`).join("")}` : ""}</section>
  <form class="card" id="fv"><h2>Vídeos das aulas</h2><p class="mut">Um link por aula, na ordem. Aceita link normal, compartilhado (youtu.be), Shorts, Live ou arquivo .mp4. Para preencher tudo de uma vez, cole os links na caixa abaixo, um por linha, e use "Distribuir links".</p>
    <label>Colar vários links<textarea id="lote" rows="4" placeholder="https://youtu.be/...&#10;https://www.youtube.com/watch?v=..."></textarea></label>
    <div class="row" style="margin-bottom:16px"><button type="button" class="btn sec" id="distribuir">Distribuir links nas aulas</button><button type="button" class="btn sec" id="limpar-v">Limpar todos</button></div>
    ${aulas.length ? `<div class="tabela"><table><thead><tr><th>#</th><th>Aula</th><th style="min-width:300px">Link do vídeo</th><th></th></tr></thead><tbody>${aulas.map((a, i) => `<tr><td>${i + 1}</td><td>${esc(a.titulo)}</td><td><input class="vid" data-id="${a.id}" value="${esc(a.video || "")}" aria-label="Link do vídeo da aula ${i + 1}" placeholder="Sem vídeo" style="margin:0"></td><td class="mut vst" aria-live="polite"></td></tr>`).join("")}</tbody></table></div>` : `<p class="mut">Adicione aulas primeiro.</p>`}
    <p id="msg" role="status" class="msg"></p><button class="btn" ${aulas.length ? "" : "disabled"}>Salvar vídeos</button></form>
  <form class="card" id="fy"><h2>Importar playlist do YouTube</h2><p class="mut">Cada vídeo vira uma aula, na ordem da playlist. Depois, preencha o exercício de cada aula. O curso volta a rascunho até você publicar de novo.</p><label>Link da playlist<input name="url" type="url" required placeholder="https://www.youtube.com/playlist?list=..."></label><p id="msg" role="status"></p><button class="btn sec">Importar vídeos</button></form>
  <form class="card" id="fs"><h2>Aluno esqueceu a senha</h2><label>E-mail do aluno<input name="email" type="email" required></label><p id="senha-nova" role="status"></p><button class="btn sec">Gerar senha temporária</button></form>`}`;
  form("#f", async d => {
    const linha = { titulo: d.titulo.trim(), descricao: d.descricao.trim(), horas: +d.horas, publicado: !!d.publicado };
    const r = await api("salvarCurso", { ...linha, id: novo ? null : c.id });
    if (novo) ir(`#/editar/${r.id}`); else msg("Curso salvo.", true);
  });
  if (novo) return;
  confirmar($("#apagar"), async () => { await api("apagarCurso", { id: c.id }); ir("#/"); });
  app.querySelectorAll("[data-mv]").forEach(b => b.onclick = async () => {
    b.disabled = true;
    try { await api("moverAula", { id: +b.dataset.mv, sentido: +b.dataset.s }); rota(); } catch (e) { msg(traduz(e)); }
  });
  const vids = () => [...app.querySelectorAll(".vid")];
  const marcar = i => { const ok = !i.value.trim() || ytId(i.value) || (/^https:\/\//i.test(i.value.trim()) && /\.mp4(\?|$)/i.test(i.value)); i.closest("tr").querySelector(".vst").textContent = !i.value.trim() ? "" : ok ? "✓ válido" : "link inválido"; i.setAttribute("aria-invalid", !ok); };
  vids().forEach(i => { marcar(i); i.oninput = () => marcar(i); });
  $("#distribuir").onclick = () => {
    alvoMsg = $("#fv [role=status]");
    const links = $("#lote").value.split(/\s*\n\s*/).map(x => x.trim()).filter(Boolean), campos = vids();
    if (!links.length) return msg("Cole ao menos um link na caixa.");
    campos.forEach((i, k) => { if (links[k] !== undefined) { i.value = links[k]; marcar(i); } });
    msg(links.length > campos.length ? `${links.length} links colados, mas o curso tem só ${campos.length} aulas. Os últimos ${links.length - campos.length} ficaram de fora.` : `${links.length} link(s) distribuídos. Confira e clique em Salvar vídeos.`, links.length <= campos.length);
  };
  $("#limpar-v").onclick = () => vids().forEach(i => { i.value = ""; marcar(i); });
  form("#fv", async () => {
    const ruins = vids().filter(i => i.getAttribute("aria-invalid") === "true");
    if (ruins.length) { ruins[0].focus(); throw new Error(`${ruins.length} link(s) inválido(s). Corrija os marcados na tabela.`); }
    await api("salvarVideos", { curso_id: c.id, videos: vids().map(i => ({ id: +i.dataset.id, video: i.value.trim() })) });
    vids().forEach(i => { const y = ytId(i.value); if (y) i.value = "https://www.youtube.com/watch?v=" + y; });
    msg("Vídeos salvos.", true);
  });
  form("#fy", async d => { await api("importarPlaylist", { curso_id: c.id, url: d.url }); rota(); });
  form("#fs", async (d) => { const r = await api("redefinirSenha", { aluno: "", email: d.email }); msg2(`Senha temporária de ${d.email}: ${r.senha}`); });
  app.querySelectorAll("[data-senha]").forEach(b => b.onclick = async () => {
    try { const r = await api("redefinirSenha", { aluno: b.dataset.senha }); b.replaceWith(`Temporária: ${r.senha}`); } catch (e) { msg(traduz(e)); }
  });
  if (turma.length) $("#csv").onclick = () => {
    const cel = s => `"${String(s ?? "").replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;   // evita fórmulas no Excel
    const linhas = [["Nome","E-mail","Aulas feitas","Total","Certificado"], ...turma.map(t => [t.nome, t.email, t.feitas, t.total, t.certificado])];
    baixar(new Blob(["﻿" + linhas.map(l => l.map(cel).join(";")).join("\n")], { type: "text/csv" }), "alunos.csv");
  };
}
async function editarAula(v, cursoId, id) {
  const nova = id === "nova";
  const { aula: a, gabarito: g } = nova
    ? { aula: { tipo:"codigo", titulo:"", conteudo:"", video:"", pergunta:"", opcoes:[], codigo_inicial:"" }, gabarito: { certa:0, dica:"", teste:"", saida:"" } }
    : await api("aula", { id: +id });
  if (v !== vez) return;
  const area = (nome, rotulo, valor, linhas) => `<label>${rotulo}<textarea name="${nome}" class="editor" rows="${linhas}" spellcheck="false">${esc(valor)}</textarea></label>`;
  migalhas([["Painel", "#/"], ["Cursos", "#/cursos"], ["Curso", `#/editar/${+cursoId}`], [nova ? "Nova aula" : "Editar aula"]]);
  app.innerHTML = `<div class="titulo-pagina"><div><h1>${nova ? "Nova aula" : "Editar aula"}</h1></div></div><form class="card" id="f">
    <label>Título<input name="titulo" required value="${esc(a.titulo)}"></label>
    <label>Link do vídeo (opcional, YouTube ou .mp4)<input name="video" type="text" placeholder="https://www.youtube.com/watch?v=..." value="${esc(a.video)}"></label>
    <p class="mut">Cole um link normal, compartilhado, Shorts ou Live. A prévia aparece automaticamente.</p><div class="row"><button type="button" class="btn sec" id="yt">Usar título do YouTube</button><span class="mut" id="ytinfo" role="status"></span></div><div id="prev">${midia(a.video)}</div>
    <label>Slides (opcional, Google Apresentações ou PDF)<input name="slides" type="url" placeholder="https://docs.google.com/presentation/d/..." value="${esc(a.slides || "")}"></label>
    <p class="mut">No Google Apresentações, clique em Compartilhar e deixe como "qualquer pessoa com o link". Cole o link da barra de endereços. Também serve "Arquivo > Compartilhar > Publicar na web". Os slides aparecem em uma aba "Slides" para o aluno.</p><div id="prev-sl">${slidesEmbed(a.slides)}</div>
    <label>Texto da aula<textarea name="conteudo" rows="10">${esc(a.conteudo)}</textarea></label>
    <p class="mut">Linha em branco separa parágrafos. Use três crases antes e depois de um bloco de código, e **texto** para negrito.</p>
    <label>Tipo de questão<select name="tipo"><option value="codigo">Código (Python)</option><option value="escolha">Múltipla escolha</option></select></label>
    <label>Enunciado<textarea name="pergunta" rows="3" required>${esc(a.pergunta)}</textarea></label>
    <fieldset id="t-codigo">${area("inicial", "Código inicial que o aluno recebe", a.codigo_inicial, 7)}
      ${area("teste", "Código de teste escondido (Python que usa as classes do aluno)", g.teste, 9)}
      ${area("saida", "Saída esperada do teste", g.saida, 4)}</fieldset>
    <fieldset id="t-escolha"><legend>Alternativas (marque a correta)</legend>${[0,1,2,3].map(k => `<div class="row" style="flex-wrap:nowrap;margin-bottom:8px"><input type="radio" name="certa" value="${k}" ${(g.certa ?? 0) === k ? "checked" : ""} aria-label="Alternativa ${k + 1} é a correta"><input name="o${k}" aria-label="Alternativa ${k + 1}" value="${esc(a.opcoes?.[k])}"></div>`).join("")}</fieldset>
    <label>Dica mostrada quando o aluno erra<input name="dica" value="${esc(g.dica)}"></label>
    <p id="msg" role="status"></p><div class="row"><button class="btn">Salvar aula</button>${nova ? "" : `<button type="button" class="btn perigo" id="apagar">Apagar aula</button>`}</div></form>`;
  const vid = $("[name=video]"), prev = () => { $("#prev").innerHTML = midia(vid.value.trim()); };
  let timer; vid.oninput = () => { clearTimeout(timer); timer = setTimeout(prev, 350); }; vid.onchange = prev;
  $("#yt").onclick = async () => {
    $("#ytinfo").textContent = "Buscando…";
    try {
      const r = await api("infoVideo", { url: vid.value.trim() });
      const t = $("[name=titulo]"); if (!t.value.trim() || confirm_titulo(t, r.titulo)) t.value = r.titulo; t.dataset.auto = r.titulo;
      $("#ytinfo").textContent = `Vídeo de ${r.autor}.`; prev();
    } catch (e) { $("#ytinfo").textContent = traduz(e); }
  };
  const sl = $("[name=slides]"); sl.oninput = () => { $("#prev-sl").innerHTML = slidesEmbed(sl.value); };
  const tipo = $("[name=tipo]"), trocar = () => { $("#t-codigo").hidden = tipo.value !== "codigo"; $("#t-escolha").hidden = tipo.value !== "escolha"; };
  tipo.value = a.tipo; tipo.onchange = trocar; trocar();
  form("#f", async d => {
    const codigo = d.tipo === "codigo";
    const todas = [0,1,2,3].map(k => ({ k, t: (d["o" + k] || "").trim() })).filter(o => o.t);
    const certa = todas.findIndex(o => o.k === +d.certa);
    if (!codigo && (todas.length < 2 || certa < 0)) throw new Error("Preencha ao menos duas alternativas e marque uma preenchida como correta.");
    await api("salvarAula", { id: nova ? null : a.id, curso_id: +cursoId, titulo: d.titulo, conteudo: d.conteudo, video: ytId(d.video) ? "https://www.youtube.com/watch?v=" + ytId(d.video) : d.video.trim(),
      slides: (d.slides || "").trim(), pergunta: d.pergunta, opcoes: codigo ? null : todas.map(o => o.t), certa: codigo ? null : certa,
      dica: d.dica, tipo: d.tipo, inicial: d.inicial, teste: d.teste, saida: d.saida });
    ir(`#/editar/${+cursoId}`);
  });
  if (!nova) confirmar($("#apagar"), async () => { await api("apagarAula", { id: a.id }); ir(`#/editar/${+cursoId}`); });
}


/* ---------- navegação ---------- */
async function rota() {
  const v = ++vez;
  const [, pag = "", p1, p2] = location.hash.startsWith("#/") ? location.hash.split("/") : [];
  document.body.classList.toggle("signed-out", !perfil && pag !== "validar");
  if (perfil) {
    montarMenu(pag);
    $("#conta").innerHTML = `<span class="nome">${esc(perfil.nome)}</span><span class="avatar" aria-hidden="true">${esc(perfil.nome.trim()[0] || "?").toUpperCase()}</span>`;
  }
  $("#sair").onclick = async () => { await api("sair"); perfil = null; if (location.hash === "#/") rota(); else location.hash = "#/"; };
  try {
    if (pag === "validar") {                                  // página pública
      if (!perfil) { app.innerHTML = `<div class="pagina-publica"><section class="card" id="cert">Conferindo…</section></div>`; return await mostrarCertificado(v, $("#cert"), p1 || ""); }
      app.innerHTML = `<section class="card" id="cert">Conferindo…</section>`;
      return await mostrarCertificado(v, $("#cert"), p1 || "");
    }
    if (!perfil) return telaEntrar();
    const prof = perfil.papel === "professor";
    if (pag === "senha") return telaSenha();
    if (pag === "cursos") return await cursosPag(v);
    if (pag === "certificados") return await certificadosPag(v);
    if (pag === "alunos" && prof) return await alunosPag(v);
    if (pag === "curso") return await curso(v, +p1, p2);
    if (pag === "editar" && prof) return await editar(v, p1);
    if (pag === "aula" && prof) return await editarAula(v, p1, p2);
    await inicio(v);
  } catch (e) {
    if (v === vez) { migalhas([["Início", "#/"], ["Erro"]]); app.innerHTML = `<p class="msg bad">${esc(traduz(e))}</p><p><a href="#/">Voltar ao início</a></p>`; }
  }
}
async function sessao() {
  try { perfil = await api("eu"); } catch (e) { app.textContent = traduz(e); return; }
  rota();
}

document.title = CFG.escola || "Trilha"; $(".marca-nome").textContent = document.title;
window.addEventListener("hashchange", () => { if (location.hash.startsWith("#/")) rota(); });
sessao();

const tema = $("#tema");
try { const t = localStorage.getItem("trilha-tema"); if (t === "light" || t === "dark") document.documentElement.dataset.theme = t; } catch {}
tema.onclick = () => { const atual = document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"); const novo = atual === "dark" ? "light" : "dark"; document.documentElement.dataset.theme = novo; try { localStorage.setItem("trilha-tema", novo); } catch {} };
