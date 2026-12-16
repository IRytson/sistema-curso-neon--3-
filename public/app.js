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
function midia(v) {
  const id = ytId(v);
  if (id) return `<div class="video-aula"><iframe src="https://www.youtube.com/embed/${id}" title="Vídeo da aula" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" loading="lazy"></iframe><div class="video-bar"><span>Videoaula • YouTube</span><a href="https://www.youtube.com/watch?v=${id}" target="_blank" rel="noopener noreferrer">Assistir no YouTube ↗</a></div></div>`;
  if (/^https:\/\//i.test(v || "") && /\.mp4(\?|$)/i.test(v)) return `<video src="${esc(v)}" controls></video>`;
  return "";
}

/* ---------- identidade e navegação ---------- */
const paths = { home:'<path d="m3 10 9-7 9 7v10h-6v-6H9v6H3z"/>', book:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h8M8 11h8"/>', award:'<circle cx="12" cy="9" r="5"/><path d="m8 13-2 8 6-3 6 3-2-8"/>', user:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>', users:'<path d="M16 21v-2a6 6 0 0 0-12 0v2m16 0v-2a6 6 0 0 0-3-5"/><circle cx="10" cy="7" r="4"/><path d="M17 3a4 4 0 0 1 0 8"/>', chart:'<path d="M3 3v18h18M7 15l5-5 4 3 5-7"/>', code:'<path d="m8 6-6 6 6 6m8-12 6 6-6 6m-3-15-2 18"/>', play:'<path d="m8 4 13 8-13 8z"/>', arrow:'<path d="M3 12h18m-7-7 7 7-7 7"/>', logout:'<path d="M10 4H4v16h6m4-13 5 5-5 5m-5-5h10"/>', menu:'<path d="M3 6h18M3 12h18M3 18h18"/>', check:'<path d="m5 12 4 4L19 6"/>', clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>' };
const ico = name => `<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]||paths.book}</svg>`;
const googleIcon = `<svg width="21" height="21" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.2 3.61l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.25 5.48-4.77 7.18l7.73 6C44.41 38.04 46.98 31.9 46.98 24.55Z"/><path fill="#FBBC05" d="M10.53 28.59a14.4 14.4 0 0 1 0-9.18l-7.97-6.19a24 24 0 0 0 0 21.56Z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.8l-7.73-6c-2.15 1.45-4.92 2.3-8.17 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.97 6.19C6.51 42.62 14.62 48 24 48Z"/></svg>`;
const pct = c => Number(c.total) ? Math.min(100, Math.round(100*Number(c.feitas||0)/Number(c.total))) : 0;
function courseArt(c) {
  const t=String(c.titulo).toLowerCase();
  if(t.includes("python")||t.includes("objetos")||t.includes("poo")) return `<svg class="course-symbol" viewBox="0 0 80 80" aria-hidden="true"><path fill="#3575a8" d="M39 5c-18 0-17 7-17 17h19v4H15C4 26 3 36 3 45c0 11 5 17 14 17h7V49c0-9 7-15 16-15h19V19C59 8 51 5 39 5Z"/><path fill="#ffd34d" d="M41 75c18 0 17-7 17-17H39v-4h26c11 0 12-10 12-19 0-11-5-17-14-17h-7v13c0 9-7 15-16 15H21v15c0 11 8 14 20 14Z"/><circle cx="31" cy="15" r="3" fill="white"/><circle cx="49" cy="65" r="3" fill="white"/></svg>`;
  if(t.includes("javascript"))return '<span class="js-symbol">JS</span>';
  if(t.includes("html")||t.includes("css"))return '<span class="html-symbol">HTML</span><span class="css-symbol">CSS</span>';
  return `<span class="generic-symbol">${ico("book")}</span>`;
}
function navLayout(pag) {
  const prof=perfil?.papel==="professor", active=!!perfil && pag!=="validar";
  document.body.classList.toggle("dashboard-mode",active);
  document.body.classList.toggle("auth-mode",!perfil && pag!=="validar");
  const side=$("#sidebar"); side.hidden=!active;
  if(!active){side.innerHTML="";return;}
  const items=prof?[["","home","Painel"],["cursos","book","Cursos"],["aulas","play","Aulas"],["exercicios","code","Exercícios"],["alunos","users","Alunos"],["relatorios","chart","Relatórios"],["certificados","award","Certificados"],["senha","user","Configurações"]]:[["","home","Início"],["cursos","book","Meus cursos"],["certificados","award","Certificados"],["conquistas","check","Conquistas"],["senha","user","Perfil"]];
  const sel=pag==="curso"||pag==="editar"?"cursos":pag==="aula"?"aulas":pag;
  side.innerHTML=`<a class="side-brand" href="#/"><img src="data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA5NiA5NiI+PGRlZnM+PGxpbmVhckdyYWRpZW50IGlkPSJnIiB4Mj0iMSIgeTI9IjEiPjxzdG9wIHN0b3AtY29sb3I9IiMxNTliODAiLz48c3RvcCBvZmZzZXQ9IjEiIHN0b3AtY29sb3I9IiMwNzU3NGYiLz48L2xpbmVhckdyYWRpZW50PjwvZGVmcz48cmVjdCB3aWR0aD0iOTYiIGhlaWdodD0iOTYiIHJ4PSIyNSIgZmlsbD0idXJsKCNnKSIvPjxwYXRoIGQ9Ik0xOSA3MCAzOSA0OSA1MSA2MSA3NyAyOSIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjYTdmM2QwIiBzdHJva2Utd2lkdGg9IjkiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIvPjxwYXRoIGQ9Ik0yMCAyNUg2MUw1MSAzNkg0MFY1MkwyOSA2NFYzNkgyMFoiIGZpbGw9IndoaXRlIi8+PHBhdGggZD0iTTYyIDI5SDc3VjQ0IiBmaWxsPSJub25lIiBzdHJva2U9IiNhN2YzZDAiIHN0cm9rZS13aWR0aD0iOCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIi8+PC9zdmc+" alt="">Trilha</a>${prof?'<span class="side-role">Professor</span>':''}<nav aria-label="Menu principal">${items.map(([r,i,t])=>`<a href="#/${r}" ${sel===r?'aria-current="page"':''}>${ico(i)}<span>${t}</span></a>`).join("")}</nav><div class="side-bottom"><button type="button" id="side-logout">${ico("logout")} Sair</button></div>`;
  $("#side-logout").onclick=()=>$("#sair")?.click();
  document.body.classList.remove("nav-open");
  $("#menu-toggle").setAttribute("aria-expanded","false");
}
function studentCard(c) {return `<article class="card course-card new-course"><div class="course-cover"><span class="cover-label">TRILHA / CURSOS</span>${courseArt(c)}<span class="cover-index">${ico("arrow")}</span></div><div class="course-info"><span class="course-state ${pct(c)===100?"done":Number(c.feitas)?"ongoing":""}"><i></i>${pct(c)===100?"Concluído":Number(c.feitas)?"Em andamento":"Disponível"}</span><h2>${esc(c.titulo)}</h2><p class="mut">${c.total} aulas · ${c.horas} h</p><div class="course-progress"><progress max="${c.total||1}" value="${c.feitas}" aria-label="Progresso"></progress><strong>${pct(c)}%</strong></div><a class="btn sec" href="#/curso/${c.id}">${pct(c)===100?"Revisar curso":Number(c.feitas)?"Continuar curso":"Começar curso"} ${ico("arrow")}</a></div></article>`;}

/* ---------- conta ---------- */
function telaEntrar(modo = "entrar") {
  const t = { entrar:["Entrar","Entrar"], criar:["Crie sua conta","Criar conta"] }[modo];
  app.innerHTML = `<div class="auth-layout"><aside class="auth-art"><div class="auth-brand"><img src="data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA5NiA5NiI+PGRlZnM+PGxpbmVhckdyYWRpZW50IGlkPSJnIiB4Mj0iMSIgeTI9IjEiPjxzdG9wIHN0b3AtY29sb3I9IiMxNTliODAiLz48c3RvcCBvZmZzZXQ9IjEiIHN0b3AtY29sb3I9IiMwNzU3NGYiLz48L2xpbmVhckdyYWRpZW50PjwvZGVmcz48cmVjdCB3aWR0aD0iOTYiIGhlaWdodD0iOTYiIHJ4PSIyNSIgZmlsbD0idXJsKCNnKSIvPjxwYXRoIGQ9Ik0xOSA3MCAzOSA0OSA1MSA2MSA3NyAyOSIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjYTdmM2QwIiBzdHJva2Utd2lkdGg9IjkiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIvPjxwYXRoIGQ9Ik0yMCAyNUg2MUw1MSAzNkg0MFY1MkwyOSA2NFYzNkgyMFoiIGZpbGw9IndoaXRlIi8+PHBhdGggZD0iTTYyIDI5SDc3VjQ0IiBmaWxsPSJub25lIiBzdHJva2U9IiNhN2YzZDAiIHN0cm9rZS13aWR0aD0iOCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIi8+PC9zdmc+" alt=""><strong>Trilha<span class="brand-dot">.</span></strong></div><span class="eyebrow">EDUCAÇÃO DIGITAL</span><h2>Seu futuro<br>começa <em>aqui.</em></h2><p>Aprenda no seu ritmo, pratique seus conhecimentos e conquiste novas habilidades.</p><div class="auth-features">${[["play","Cursos online"],["code","Exercícios práticos"],["award","Certificados"]].map(([i,t])=>`<div><span>${ico(i)}</span>${t}</div>`).join("")}</div><div class="auth-art-footer"><span class="live-dot"></span> Seu espaço para aprender e evoluir.</div></aside><section class="card estreito"><span class="auth-kicker">${modo === "criar" ? "COMECE SUA JORNADA" : "SUA JORNADA CONTINUA"}</span><h1>${modo === "criar" ? "Crie sua conta" : "Bem-vindo de volta!"}</h1><p class="mut">${modo === "criar" ? "Comece sua jornada de aprendizagem gratuitamente." : "Acesse sua conta para continuar."}</p><a class="google-login" href="/api?google=start">${googleIcon} Continuar com Google</a><p class="google-status" role="status" hidden></p><div class="auth-divider">ou continue com e-mail</div><form id="f">
    ${modo === "criar" ? `<label>Nome completo<input placeholder="Seu nome completo" name="nome" required minlength="2" maxlength="80" autocomplete="name"><small class="mut">Como aparecerá no certificado.</small></label>` : ""}
    <label>E-mail<input name="email" type="email" placeholder="voce@exemplo.com" required autocomplete="email"></label>
    <label>Senha<span class="password-wrap"><input name="senha" type="password" required minlength="6" maxlength="100" placeholder="${modo === "criar" ? "No mínimo 6 caracteres" : "Sua senha"}" autocomplete="${modo === "criar" ? "new-password" : "current-password"}"><button type="button" class="password-toggle" aria-label="Mostrar senha">Mostrar</button></span></label>
    ${modo === "criar" ? `<label>Confirme sua senha<span class="password-wrap"><input name="confirmacao" type="password" required minlength="6" maxlength="100" autocomplete="new-password" placeholder="Repita sua senha"><button type="button" class="password-toggle" aria-label="Mostrar senha">Mostrar</button></span></label>` : ""}
    <p id="msg" role="status"></p><button class="btn auth-submit">${t[1]} ${ico("arrow")}</button></form>
    <p class="auth-switch"><span>${modo === "entrar" ? "Ainda não tem uma conta?" : "Já tem uma conta?"}</span> <button type="button" class="auth-switch-link" data-m="${modo === "entrar" ? "criar" : "entrar"}">${modo === "entrar" ? "Cadastre-se" : "Entrar"}</button></p>
    ${modo === "entrar" ? `<p class="mut">Professor e aluno entram por aqui. Esqueceu a senha? Peça uma nova ao professor.</p>` : ""}</section></div>`;
  app.querySelectorAll("[data-m]").forEach(b => b.onclick = () => telaEntrar(b.dataset.m));
  const googleStatus = $(".google-status");
  api("googleDisponivel").then(ok => { if (googleStatus.isConnected && ok === false) { googleStatus.textContent = "Google indisponível no momento. Você também pode entrar com e-mail."; googleStatus.hidden = false; } }).catch(()=>{});
  const error = new URLSearchParams(location.search).get("auth_error");
  if (error) { msg(error); history.replaceState(null,"",location.pathname+location.hash); }
  app.querySelectorAll(".password-toggle").forEach(b => b.onclick = () => { const i=b.previousElementSibling; i.type=i.type === "password" ? "text" : "password"; b.textContent=i.type === "password" ? "Mostrar" : "Ocultar"; b.setAttribute("aria-label",b.textContent+" senha"); });
  form("#f", async v => { if (modo === "criar" && v.senha !== v.confirmacao) throw new Error("As senhas não coincidem."); await api(modo === "criar" ? "cadastrar" : "entrar", v); await sessao(); });
}
function telaSenha() {
  app.innerHTML = `<section class="card estreito"><h1>Trocar senha</h1><form id="f"><label>Senha atual<input name="atual" type="password" required autocomplete="current-password"></label><label>Senha nova<input name="nova" type="password" minlength="6" required autocomplete="new-password"></label><p id="msg" role="status"></p><button class="btn">Salvar senha</button></form><p><a href="#/">Voltar</a></p></section>`;
  const link = document.createElement("a"); link.className="google-login"; link.href="/api?google=start&link=1"; link.textContent="Vincular minha conta Google"; if ($("#f")?.elements.atual) $("#f").after(link);
  form("#f", async (v, f) => { await api("trocarSenha", v); f.reset(); msg("Senha trocada.", true); });
}

/* ---------- aluno ---------- */
async function inicio(v, pag="") {
  if (perfil.papel === "professor") return painel(v,pag);
  const cursos = await api("cursos");
  if (v !== vez) return;
  const emCurso=cursos.find(c=>Number(c.feitas)>0&&pct(c)<100)||cursos.find(c=>pct(c)<100);
  const concluidos=cursos.filter(c=>Number(c.total)>0&&Number(c.feitas)===Number(c.total));
  if(pag==="certificados"||pag==="conquistas") {
    app.innerHTML=`<div class="page-heading"><h1>${pag==="certificados"?"Meus certificados":"Minhas conquistas"}</h1><p class="mut">Acompanhe os resultados da sua jornada.</p></div><div class="stats"><div><small>Cursos concluídos</small><strong>${concluidos.length}</strong></div><div><small>Aulas concluídas</small><strong>${cursos.reduce((n,c)=>n+Number(c.feitas||0),0)}</strong></div></div><div class="cards">${concluidos.map(c=>`<article class="card"><div class="metric-icon">${ico("award")}</div><h2>${esc(c.titulo)}</h2><p class="mut">${c.horas} horas · curso concluído</p><a class="btn" href="#/curso/${c.id}/certificado">Ver certificado</a></article>`).join("")||'<p class="mut">Conclua um curso para liberar seu certificado.</p>'}</div>`;return;
  }
  app.innerHTML = `<div class="page-heading"><span class="page-kicker">${pag==="cursos"?"BIBLIOTECA":"ESPAÇO DO ALUNO"}</span><h1>${pag==="cursos"?"Meus cursos":`Olá, ${esc(perfil.nome.split(" ")[0])}!`}</h1><p class="mut">Que bom ter você aqui. Continue sua jornada de aprendizado.</p></div>${pag!=="cursos"&&emCurso?`<section class="resume-banner"><div><span class="resume-label"><span class="live-dot"></span> ${Number(emCurso.feitas)?"Continue de onde parou":"Comece sua jornada"}</span><h2>${esc(emCurso.titulo)}</h2><p>${pct(emCurso)}% concluído</p><progress max="${emCurso.total||1}" value="${emCurso.feitas}" aria-label="Progresso do curso"></progress></div><div class="resume-art">${courseArt(emCurso)}<a class="btn" href="#/curso/${emCurso.id}">${ico("play")} ${Number(emCurso.feitas)?"Continuar aula":"Começar curso"}</a></div></section>`:""}${pag!=="cursos"?`<div class="stats student-stats">${[["book",cursos.length,"Cursos disponíveis"],["check",cursos.reduce((n,c)=>n+Number(c.feitas||0),0),"Aulas concluídas"],["award",concluidos.length,"Cursos concluídos"]].map(([i,n,t])=>`<div><span class="metric-icon">${ico(i)}</span><div><small>${t}</small><strong>${n}</strong></div></div>`).join("")}</div>`:""}<div class="section-heading"><h2>${pag==="cursos"?"Todos os cursos":"Meus cursos"}</h2>${pag!=="cursos"?'<a class="text-action" href="#/cursos">Ver todos →</a>':''}</div><div class="cards student-cards">${cursos.map(studentCard).join("")||'<p>Nenhum curso publicado ainda.</p>'}</div>`;
}

async function curso(v, id, aulaId) {
  const { curso: c, aulas, feitas: ids } = await api("curso", { id });
  if (v !== vez) return;
  if (!c) { app.innerHTML = `<p>Curso não disponível. <a href="#/">Voltar aos cursos</a></p>`; return; }
  const feitas = new Set(ids);
  let livre = aulas.findIndex(a => !feitas.has(a.id)); if (livre < 0) livre = aulas.length;
  const n = aulas.filter(a => feitas.has(a.id)).length;
  let i = aulaId === "certificado" ? aulas.length : aulas.findIndex(a => a.id === +aulaId);
  if (i < 0 || (i > livre && !feitas.has(aulas[i]?.id))) i = livre;
  const item = (href, num, titulo, feita, pode, k) => `<li class="${feita ? "feita" : ""}"><a href="${href}" class="${pode ? "" : "trava"}" ${pode ? "" : 'tabindex="-1" aria-disabled="true"'} ${k === i ? 'aria-current="step"' : ""}><span class="n">${feita ? "✓" : num}</span>${esc(titulo)}</a></li>`;
  const modulos = {0:"01 · Fundamentos de POO",16:"02 · Linguagem Python",20:"03 · Estruturas da linguagem",48:"04 · Tratamento de exceções",52:"05 · Interfaces gráficas"};
  const oficial = /poo com python|programação orientada a objetos.*python/i.test(c.titulo) && aulas.length >= 53;
  const itens = (ini,fim) => aulas.slice(ini,fim).map((a,j)=>{const k=ini+j;return item(`#/curso/${c.id}/${a.id}`,k+1,a.titulo,feitas.has(a.id),k<=livre||feitas.has(a.id),k);}).join("");
  const grupos=oficial?Object.keys(modulos).map(Number).map((ini,j,keys)=>{const fim=keys[j+1]??aulas.length;return `<details class="lesson-module" ${i>=ini&&i<fim?"open":""}><summary>${esc(modulos[ini])}</summary><ol class="trilha">${itens(ini,fim)}</ol></details>`;}).join(""):`<details class="lesson-module" open><summary>Aulas do curso</summary><ol class="trilha">${itens(0,aulas.length)}</ol></details>`;
  app.innerHTML = `<div class="lesson-layout"><nav class="lesson-nav" aria-label="Aulas"><div class="lesson-nav-head"><a href="#/cursos">← Meus cursos</a><h3>${esc(c.titulo)}</h3><p>${aulas.length?Math.round(100*n/aulas.length):0}% concluído · ${n}/${aulas.length} aulas</p><progress max="${aulas.length||1}" value="${n}" aria-label="Progresso"></progress></div>${grupos}<ol class="trilha cert-nav">${item(`#/curso/${c.id}/certificado`,"★","Certificado",false,aulas.length>0&&livre===aulas.length,aulas.length)}</ol></nav><div class="lesson-main"><div class="breadcrumb"><a href="#/cursos">Meus cursos</a><span>›</span><span>${esc(c.titulo)}</span>${i<aulas.length?`<span>›</span><span>Aula ${i+1}</span>`:""}</div><section class="card lesson-card" id="conteudo"></section></div></div>`;
  const box = $("#conteudo");
  if (!aulas.length) { box.textContent = "Este curso ainda não tem aulas."; return; }
  if (i === aulas.length) return certificado(v, box, c);

  const a = aulas[i], feita = feitas.has(a.id), prox = i + 1 < aulas.length ? `#/curso/${c.id}/${aulas[i + 1].id}` : `#/curso/${c.id}/certificado`;
  box.innerHTML = `<div class="lesson-video">${midia(a.video)||'<div class="no-video">'+ico("book")+'<span>Aula de leitura e prática</span></div>'}</div><div class="lesson-tabs" aria-label="Seções da aula"><button type="button" data-section="lesson-text" class="selected">${ico("book")} Conteúdo</button><button type="button" data-section="quiz">${ico("code")} Exercício</button>${a.video?`<button type="button" data-section="lesson-material">${ico("play")} Vídeo</button>`:""}</div><div id="lesson-text"><span class="eyebrow">AULA ${i+1} DE ${aulas.length}</span><h2>${esc(a.titulo)}</h2>${formatar(a.conteudo)}</div>${a.video?`<div id="lesson-material" hidden><h3>Material da aula</h3><p>${ytId(a.video)?`<a href="https://www.youtube.com/watch?v=${ytId(a.video)}" target="_blank" rel="noopener noreferrer">Assistir no YouTube ↗</a>`:/^https:\/\//i.test(a.video)?`<a href="${esc(a.video)}" target="_blank" rel="noopener noreferrer">Abrir vídeo ↗</a>`:"Vídeo disponível acima."}</p></div>`:""}<div id="quiz" hidden>${feita ? `<p class="msg ok">Questão respondida corretamente.</p><a class="btn" href="${prox}">Continuar</a>` : `<button class="btn" id="vi">Concluí a aula, ver questão</button>`}</div><div class="lesson-footer"><button type="button" class="btn" id="go-exercise">Ir para exercício ${ico("arrow")}</button></div>`;
  const tab = id=>{box.querySelectorAll(".lesson-tabs button").forEach(b=>{const on=b.dataset.section===id;b.classList.toggle("selected",on);b.setAttribute("aria-pressed",String(on));const el=document.getElementById(b.dataset.section);if(el)el.hidden=!on;});$("#go-exercise").hidden=id==="quiz";};
  box.querySelectorAll(".lesson-tabs button").forEach(b=>b.onclick=()=>tab(b.dataset.section));$("#go-exercise").onclick=()=>tab("quiz");tab("lesson-text");
  if (a.tipo === "codigo") {
    return exercicio(c, a, feita);
  }
  if (feita) return;
  $("#vi").onclick = () => {
    $("#quiz").innerHTML = `<form id="f"><fieldset><legend>${esc(a.pergunta)}</legend>${a.opcoes.map((o, k) => `<label class="opt"><input type="radio" name="r" value="${k}" required><span>${esc(o)}</span></label>`).join("")}</fieldset><p id="msg" role="status"></p><button class="btn">Responder</button></form>`;
    form("#f", async d => {
      const r = await api("responder", { aula_id: a.id, resposta: +d.r });
      if (r.certa) ir(`#/curso/${c.id}/${a.id}`); else msg("Ainda não." + (r.dica ? " Dica: " + r.dica : ""));
    });
  };
}

/* exercício de código: compilado e corrigido no servidor */
function exercicio(c, a, feita) {
  const chave = `codigo:${perfil.id}:${a.id}`;
  let salvo = null; try { salvo = localStorage.getItem(chave); } catch {}
  const abrir = () => {
    $("#quiz").innerHTML = `<h3>Exercício</h3>${formatar(a.pergunta)}<form id="f"><label>Seu código (Python)<textarea name="codigo" class="editor" rows="14" spellcheck="false" autocapitalize="off" autocomplete="off">${esc(salvo ?? a.codigo_inicial)}</textarea></label>
      <p class="mut">Tab recua o código. Para sair do editor pelo teclado, aperte Esc e depois Tab.</p>
      <div class="row"><button class="btn">Executar e corrigir</button><button type="button" class="btn sec" id="reset">Restaurar código</button></div><p id="msg" role="status"></p><div id="saida"></div></form>`;
    const t = $(".editor"), guardar = () => { try { localStorage.setItem(chave, t.value); } catch {} };
    if(feita) $("#quiz").insertAdjacentHTML("afterbegin", `<p class="msg ok">Exercício concluído. <a href="#/curso/${c.id}">Continuar</a></p>`);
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
        $("#saida").insertAdjacentHTML("beforeend", `<button type="button" class="btn" id="seguir">Continuar</button>`);
        $("#seguir").onclick = () => {
          const links = [...document.querySelectorAll(".trilha a")], k = links.findIndex(l => l.hasAttribute("aria-current"));
          ir(links[k + 1].getAttribute("href"));
        };
        history.replaceState(null, "", `#/curso/${c.id}/${a.id}`);
      }
    });
  };
  if (feita || salvo !== null) return abrir();
  $("#quiz").innerHTML = `<button class="btn" id="vi">Concluí a aula, ver exercício</button>`;
  $("#vi").onclick = abrir;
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
async function painel(v,pag="") {
  const cursos = await api("painel");
  if(v!==vez)return;
  const card=c=>`<article class="card course-card new-course"><div class="course-cover">${courseArt(c)}</div><div class="course-info"><span class="course-status">${c.publicado?"Publicado":"Rascunho"}</span><h2>${esc(c.titulo)}</h2><p class="mut">${c.horas} h · ${esc(c.descricao)}</p><a class="btn sec" href="#/editar/${c.id}${pag==="alunos"?"/alunos":pag==="aulas"||pag==="exercicios"?"/aulas":""}">${pag==="alunos"?"Ver alunos":pag==="aulas"||pag==="exercicios"?"Gerenciar aulas":"Gerenciar curso"} ${ico("arrow")}</a></div></article>`;
  const names={cursos:"Cursos",aulas:"Aulas",exercicios:"Exercícios",alunos:"Alunos"};
  if(names[pag]){app.innerHTML=`<div class="page-heading row entre"><div><h1>${names[pag]}</h1><p class="mut">${pag==="cursos"?"Organize seus cursos.":"Selecione um curso para acessar seus dados."}</p></div>${pag==="cursos"?'<a class="btn" href="#/editar/novo">+ Novo curso</a>':""}</div><div class="cards">${cursos.map(card).join("")||"<p>Nenhum curso cadastrado.</p>"}</div>`;return;}
  app.innerHTML=`<div class="page-heading row entre"><div><span class="page-kicker">ÁREA DE GESTÃO</span><h1>${pag==="relatorios"?"Relatórios":pag==="certificados"?"Certificados":"Painel do professor"}</h1><p class="mut">Gerencie seus cursos e acompanhe a aprendizagem dos alunos.</p></div><a class="btn" href="#/editar/novo">+ Novo curso</a></div><div id="prof-metrics" class="mut">Carregando indicadores…</div><div class="section-heading"><h2>Gerenciar cursos</h2><a class="text-action" href="#/cursos">Ver todos →</a></div><div class="cards">${cursos.map(card).join("")||"<p>Você ainda não tem cursos.</p>"}</div>`;
  try {
    const m=await api("indicadoresProfessor");if(v!==vez)return;
    const stats=[["book",cursos.filter(c=>c.publicado).length,"Cursos publicados"],["users",m.alunos,"Alunos com progresso"],["chart",m.media+"%","Média de conclusão"],["award",m.certificados,"Certificados emitidos"]];
    $("#prof-metrics").innerHTML=`<div class="stats prof-stats">${stats.map(([i,n,t])=>`<div><span class="metric-icon">${ico(i)}</span><strong>${esc(n)}</strong><small>${t}</small></div>`).join("")}</div><div class="prof-overview"><section class="card"><h2>Progresso por curso</h2><p class="mut">Média de aulas concluídas por aluno participante.</p>${m.cursos.map(c=>`<div class="report-row"><span>${esc(c.titulo)}</span><strong>${c.media}%</strong><progress max="100" value="${c.media}" aria-label="Progresso"></progress></div>`).join("")||'<p class="mut">Nenhum curso ainda.</p>'}</section><section class="card"><h2>Certificados recentes</h2>${m.recentes.map(r=>`<a class="activity" href="#/validar/${esc(r.codigo)}"><span class="metric-icon">${ico("award")}</span><span><strong>${esc(r.nome)}</strong><small>${esc(r.curso_titulo)} · ${data(r.emitido_em)}</small></span></a>`).join("")||'<p class="mut">Nenhum certificado emitido ainda.</p>'}</section></div>${pag==="certificados"?'<p class="mut">A lista mostra os últimos certificados. Para ver todos de um curso, abra Gerenciar curso e consulte Alunos.</p>':""}`;
  }catch(e){if(v===vez)$("#prof-metrics").innerHTML=`<p class="msg bad">Não foi possível carregar os indicadores: ${esc(traduz(e))}</p>`;}
}
async function editar(v, id, secao) {
  const novo = id === "novo";
  const { curso: c, aulas, turma, respostas } = novo
    ? { curso: { titulo:"", descricao:"", horas:1, publicado:false }, aulas: [], turma: [], respostas: [] }
    : await api("editar", { id: +id });
  if (v !== vez) return;
  app.innerHTML = `<p><a href="#/">Voltar ao painel</a></p><h1>${novo ? "Novo curso" : esc(c.titulo)}</h1>
  <form class="card" id="f"><label>Título<input name="titulo" required minlength="2" maxlength="100" value="${esc(c.titulo)}"></label>
    <label>Descrição<textarea name="descricao" rows="2">${esc(c.descricao)}</textarea></label>
    <label>Carga horária<input name="horas" type="number" min="1" max="2000" required value="${c.horas}"></label>
    <label class="row"><input type="checkbox" name="publicado" ${c.publicado ? "checked" : ""}> Publicado (visível para os alunos)</label>
    <p id="msg" role="status"></p><div class="row"><button class="btn">Salvar curso</button>${novo ? "" : `<button type="button" class="btn perigo" id="apagar">Apagar curso</button>`}</div></form>
  ${novo ? "" : `<section class="card" id="gerenciar-aulas"><div class="row entre"><h2>Aulas</h2><a class="btn" href="#/aula/${c.id}/nova">Nova aula</a></div><div class="tabela"><table><tbody>${aulas.map((a, i) =>
    `<tr><td>${i + 1}</td><td>${esc(a.titulo)}</td><td><div class="row"><button class="btn sec" data-mv="${a.id}" data-s="-1" ${i ? "" : "disabled"} aria-label="Subir aula">↑</button><button class="btn sec" data-mv="${a.id}" data-s="1" ${i < aulas.length - 1 ? "" : "disabled"} aria-label="Descer aula">↓</button><a class="btn sec" href="#/aula/${c.id}/${a.id}">Editar</a></div></td></tr>`).join("") || "<tr><td>Nenhuma aula. Adicione a primeira.</td></tr>"}</tbody></table></div></section>
  <section class="card" id="gerenciar-alunos"><div class="row entre"><h2>Alunos</h2>${turma.length ? `<button class="btn sec" id="csv">Exportar CSV</button>` : ""}</div>${turma.length ? `<div class="tabela"><table><thead><tr><th>Nome</th><th>E-mail</th><th>Progresso</th><th>Certificado</th><th>Senha</th></tr></thead><tbody>${turma.map(t =>
    `<tr><td>${esc(t.nome)}</td><td>${esc(t.email)}</td><td>${t.feitas}/${t.total}</td><td>${t.certificado ? `<a href="#/validar/${esc(t.certificado)}">${esc(t.certificado)}</a>` : "Pendente"}</td><td><button type="button" class="btn sec" data-senha="${esc(t.id)}">Gerar nova</button></td></tr>`).join("")}</tbody></table></div>` : "<p>Os alunos aparecem aqui quando acertam o primeiro exercício.</p>"}
  ${respostas.length ? `<h3>Códigos enviados</h3>${respostas.map(r => `<details><summary>${esc(r.nome)}: ${esc(r.aula)}</summary><pre>${esc(r.resposta)}</pre></details>`).join("")}` : ""}</section>
  <form class="card" id="fy"><h2>Importar playlist do YouTube</h2><p class="mut">Cada vídeo vira uma aula, na ordem da playlist. Depois, preencha o exercício de cada aula. O curso volta a rascunho até você publicar de novo.</p><label>Link da playlist<input name="url" type="url" required placeholder="https://www.youtube.com/playlist?list=..."></label><p id="msg" role="status"></p><button class="btn sec">Importar vídeos</button></form>
  <form class="card" id="fs"><h2>Aluno esqueceu a senha</h2><label>E-mail do aluno<input name="email" type="email" required></label><p id="senha-nova" role="status"></p><button class="btn sec">Gerar senha temporária</button></form>`}`;
  form("#f", async d => {
    const linha = { titulo: d.titulo.trim(), descricao: d.descricao.trim(), horas: +d.horas, publicado: !!d.publicado };
    const r = await api("salvarCurso", { ...linha, id: novo ? null : c.id });
    if (novo) ir(`#/editar/${r.id}`); else msg("Curso salvo.", true);
  });
  if (novo) return;
  if(secao==="aulas"||secao==="alunos") document.getElementById("gerenciar-"+secao)?.scrollIntoView({block:"start"});
  confirmar($("#apagar"), async () => { await api("apagarCurso", { id: c.id }); ir("#/"); });
  app.querySelectorAll("[data-mv]").forEach(b => b.onclick = async () => {
    b.disabled = true;
    try { await api("moverAula", { id: +b.dataset.mv, sentido: +b.dataset.s }); rota(); } catch (e) { msg(traduz(e)); }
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
  app.innerHTML = `<p><a href="#/editar/${+cursoId}">Voltar ao curso</a></p><h1>${nova ? "Nova aula" : "Editar aula"}</h1><form class="card" id="f">
    <label>Título<input name="titulo" required value="${esc(a.titulo)}"></label>
    <label>Link do vídeo (opcional, YouTube ou .mp4)<input name="video" type="text" placeholder="https://www.youtube.com/watch?v=..." value="${esc(a.video)}"></label>
    <p class="mut">Cole um link normal, compartilhado, Shorts ou Live. A prévia aparece automaticamente.</p><div class="row"><button type="button" class="btn sec" id="yt">Usar título do YouTube</button><span class="mut" id="ytinfo" role="status"></span></div><div id="prev">${midia(a.video)}</div>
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
  const tipo = $("[name=tipo]"), trocar = () => { $("#t-codigo").hidden = tipo.value !== "codigo"; $("#t-escolha").hidden = tipo.value !== "escolha"; };
  tipo.value = a.tipo; tipo.onchange = trocar; trocar();
  form("#f", async d => {
    const codigo = d.tipo === "codigo";
    const todas = [0,1,2,3].map(k => ({ k, t: (d["o" + k] || "").trim() })).filter(o => o.t);
    const certa = todas.findIndex(o => o.k === +d.certa);
    if (!codigo && (todas.length < 2 || certa < 0)) throw new Error("Preencha ao menos duas alternativas e marque uma preenchida como correta.");
    await api("salvarAula", { id: nova ? null : a.id, curso_id: +cursoId, titulo: d.titulo, conteudo: d.conteudo, video: ytId(d.video) ? "https://www.youtube.com/watch?v=" + ytId(d.video) : d.video.trim(),
      pergunta: d.pergunta, opcoes: codigo ? null : todas.map(o => o.t), certa: codigo ? null : certa,
      dica: d.dica, tipo: d.tipo, inicial: d.inicial, teste: d.teste, saida: d.saida });
    ir(`#/editar/${+cursoId}`);
  });
  if (!nova) confirmar($("#apagar"), async () => { await api("apagarAula", { id: a.id }); ir(`#/editar/${+cursoId}`); });
}

/* ---------- navegação ---------- */
async function rota() {
  const v = ++vez;
  const [, pag = "", p1, p2] = location.hash.startsWith("#/") ? location.hash.split("/") : [];
  document.body.classList.toggle("signed-in", !!perfil); $("#conta").innerHTML = perfil ? `<a class="profile-chip" href="#/senha" aria-label="Perfil e configurações"><span class="profile-avatar">${esc(perfil.nome.trim().slice(0,1).toUpperCase())}</span><span class="profile-details"><strong>${esc(perfil.nome)}</strong><small>${perfil.papel === "professor" ? "Professor" : "Aluno"}</small></span></a><button class="btn sec" id="sair">Sair</button>` : "";
  if ($("#sair")) $("#sair").onclick = async () => { await api("sair"); perfil = null; if (location.hash === "#/") rota(); else location.hash = "#/"; };
  navLayout(pag);
  try {
    if (pag === "validar") {                                  // página pública
      app.innerHTML = `<section class="card" id="cert">Conferindo…</section>`;
      return await mostrarCertificado(v, $("#cert"), p1 || "");
    }
    if (!perfil) return telaEntrar();
    if (pag === "senha") return telaSenha();
    const prof = perfil.papel === "professor";
    if (pag === "curso") return await curso(v, +p1, p2);
    if (pag === "editar" && prof) return await editar(v, p1, p2);
    if (pag === "aula" && prof) return await editarAula(v, p1, p2);
    await inicio(v,pag);
  } catch (e) {
    if (v === vez) app.innerHTML = `<p class="msg bad">${esc(traduz(e))}</p><p><a href="#/">Voltar ao início</a></p>`;
  }
}
async function sessao() {
  try { perfil = await api("eu"); } catch (e) { app.textContent = traduz(e); return; }
  rota();
}

document.title = CFG.escola || "Trilha"; $(".marca-nome").textContent = document.title;
window.addEventListener("hashchange", () => { if (location.hash.startsWith("#/")) { window.scrollTo(0,0); rota(); } });
$("#menu-toggle").onclick=()=>{const on=document.body.classList.toggle("nav-open");$("#menu-toggle").setAttribute("aria-expanded",String(on));};
$("#nav-scrim").onclick=()=>{document.body.classList.remove("nav-open");$("#menu-toggle").setAttribute("aria-expanded","false");};
sessao();

const tema = document.querySelector("#tema");
try { const t = localStorage.getItem("trilha-tema"); if(t === "light" || t === "dark") document.documentElement.dataset.theme=t; } catch {}
tema.onclick = () => { const atual = document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"); const novo = atual === "dark" ? "light" : "dark"; document.documentElement.dataset.theme=novo; try {localStorage.setItem("trilha-tema",novo);} catch {} };

/* Proteção de texto da interface: não interfere nos campos editáveis. */
function campoEditavel(alvo) {
  return !!(alvo instanceof Element && (alvo.closest("textarea,input,[contenteditable='true'],[contenteditable=''],[contenteditable='plaintext-only']") || alvo.isContentEditable));
}
for (const tipo of ["copy", "cut", "contextmenu", "selectstart", "dragstart"]) {
  document.addEventListener(tipo, e => {
    if (!campoEditavel(e.target) && !((tipo === "copy" || tipo === "cut") && campoEditavel(document.activeElement) && !String(window.getSelection() || ""))) e.preventDefault();
  }, true);
}
document.addEventListener("keydown", e => {
  if ((e.ctrlKey || e.metaKey) && !e.altKey && ["a", "c", "x"].includes(e.key.toLowerCase()) && !campoEditavel(e.target)) e.preventDefault();
}, true);
