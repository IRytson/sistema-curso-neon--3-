// Servidor do sistema. Todas as chamadas são POST /api com { acao, ...dados }.
const crypto = require("node:crypto");
const { promisify } = require("node:util");
const { Pool, types } = require("pg");

types.setTypeParser(20, Number); // bigint -> número
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 3 });
// Coluna dos slides das aulas: criada sozinha na primeira execução (não precisa rodar SQL à mão).
const migrado = pool.query("alter table aulas add column if not exists slides text").catch((e) => console.error("Migração de slides falhou", e.code || e.name));
// Aceita Google Apresentações (link do slide ou "publicar na web") ou um PDF com https.
const slidesValido = (v) => /^https:\/\/docs\.google\.com\/presentation\/d\/(e\/)?[\w-]{10,}/.test(v) || /^https:\/\/[^\s]+\.pdf(\?[^\s]*)?$/i.test(v);
const sql = async (texto, args = []) => (await pool.query(texto, args)).rows;
const um = async (texto, args) => (await sql(texto, args))[0];
const scrypt = promisify(crypto.scrypt);

class Falha extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }
const exigir = (cond, msg, status) => { if (!cond) throw new Falha(msg, status); };
const texto = (v, max = 200) => { exigir(typeof v === "string", "Dados inválidos"); exigir(v.length <= max, "Texto longo demais"); return v.trim(); };
const inteiro = (v) => { exigir(Number.isSafeInteger(v), "Dados inválidos"); return v; };

/* ---------- senha, sessão, limite ---------- */
async function gerarHash(senha) {
  const sal = crypto.randomBytes(16).toString("hex");
  return `${sal}:${(await scrypt(senha, sal, 64)).toString("hex")}`;
}
async function conferir(senha, guardado) {
  const [sal, hash] = guardado.split(":");
  return crypto.timingSafeEqual(await scrypt(senha, sal, 64), Buffer.from(hash, "hex"));
}
const senhaValida = (s) => { exigir(typeof s === "string" && s.length >= 6 && s.length <= 100, "Use uma senha com pelo menos 6 caracteres."); return s; };
const sha = (t) => crypto.createHash("sha256").update(t).digest("hex");
const lerToken = (req) => /(?:^|;\s*)sessao=([a-f0-9]{64})/.exec(req.headers.cookie || "")?.[1];
function cookie(req, res, valor, segundos) {
  const seguro = req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
  res.setHeader("Set-Cookie", `sessao=${valor}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${segundos}${seguro}`);
}
async function abrirSessao(req, res, id) {
  const token = crypto.randomBytes(32).toString("hex");
  await sql("delete from sessoes where expira < now()");
  await sql("insert into sessoes values ($1, $2, now() + interval '7 days')", [sha(token), id]);
  cookie(req, res, token, 7 * 86400);
}
// Conta tentativas numa janela. A trava evita que envios simultâneos furem o limite.
async function limitar(chave, maximo, janela, intervalo) {
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query("select pg_advisory_xact_lock(hashtext($1))", [chave]);
    await c.query("delete from tentativas where quando < now() - interval '1 day'");
    const r = (await c.query(`select count(*) n, count(*) filter (where quando > now() - $3::interval) recentes
      from tentativas where chave = $1 and quando > now() - $2::interval`, [chave, janela, intervalo || "0 seconds"])).rows[0];
    exigir(!intervalo || r.recentes === 0, "Aguarde alguns segundos antes de enviar de novo.", 429);
    exigir(r.n < maximo, "Muitas tentativas. Tente mais tarde.", 429);
    await c.query("insert into tentativas (chave) values ($1)", [chave]);
    await c.query("commit");
  } catch (e) { await c.query("rollback"); throw e; }
  finally { c.release(); }
}

/* ---------- regras do curso ---------- */
async function meuCurso(u, id) {
  const c = await um("select * from cursos where id = $1 and professor = $2", [inteiro(id), u.id]);
  exigir(c, "Curso não encontrado", 404);
  return c;
}
async function aulaLiberada(u, id) {
  const a = await um(`select a.* from aulas a join cursos c on c.id = a.curso_id
    where a.id = $1 and (c.publicado or c.professor = $2)`, [inteiro(id), u.id]);
  exigir(a, "Aula não encontrada", 404);
  const falta = await um(`select 1 from aulas x where x.curso_id = $1 and x.ordem < $2
    and not exists (select 1 from progresso p where p.aula_id = x.id and p.aluno = $3) limit 1`, [a.curso_id, a.ordem, u.id]);
  exigir(!falta, "Conclua as aulas anteriores primeiro", 403);
  return a;
}
const concluir = (u, aula, resposta) => sql(`insert into progresso (aluno, aula_id, resposta) values ($1,$2,$3)
  on conflict (aluno, aula_id) do update set resposta = excluded.resposta`, [u.id, aula, resposta]);

/* ---------- execução do código Python (Judge0) ---------- */
const b64 = (s) => Buffer.from(s, "utf8").toString("base64");
const deB64 = (s) => (s ? Buffer.from(s, "base64").toString("utf8") : "");
const limpar = (s) => s.replace(/\r/g, "").split("\n").map((l) => l.trimEnd()).join("\n").trimEnd();
function montar(aluno, teste) { return teste.startsWith("# GUI_STATIC\n") ? "__codigo_aluno__ = " + JSON.stringify(aluno) + "\n" + teste : aluno + "\n\n" + teste; }
async function executar(fonte) {
  const url = process.env.JUDGE0_URL || "https://ce.judge0.com";
  const chave = process.env.JUDGE0_KEY;
  const headers = { "Content-Type": "application/json" };
  if (chave && url.includes("rapidapi")) { headers["X-RapidAPI-Key"] = chave; headers["X-RapidAPI-Host"] = new URL(url).host; }
  else if (chave) headers["X-Auth-Token"] = chave;
  try {
    const r = await fetch(`${url}/submissions?base64_encoded=true&wait=true`, {
      method: "POST", headers, signal: AbortSignal.timeout(30000),
      body: JSON.stringify({ language_id: Number(process.env.JUDGE0_PYTHON_ID || 71), source_code: b64(fonte) }),
    });
    if (!r.ok) throw new Error(`Judge0 respondeu ${r.status}`);
    const j = await r.json();
    if (!j.status?.id || j.status.id <= 2 || j.status.id >= 13) throw new Error("Judge0 não concluiu");
    return j;
  } catch (e) {
    console.error(e);
    throw new Falha("O corretor está indisponível agora. Tente de novo em instantes.", 502);
  }
}

/* ---------- YouTube ---------- */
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
const ytLista = (v) => /^https:\/\/(?:www\.|m\.)?youtube\.com\/.*[?&]list=([\w-]{10,60})/.exec(v || "")?.[1];
async function ytTitulo(id) {
  try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent("https://www.youtube.com/watch?v=" + id)}`, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; }
}
async function ytPlaylist(lista) {
  const chave = process.env.YOUTUBE_API_KEY;
  exigir(chave, "Para importar playlists, cadastre a variável YOUTUBE_API_KEY (veja o LEIA-ME).");
  const base = process.env.YOUTUBE_API_URL || "https://www.googleapis.com/youtube/v3";
  const videos = []; let pagina = "";
  for (let i = 0; i < 6; i++) {   // até 300 vídeos
    let r;
    try { r = await fetch(`${base}/playlistItems?part=snippet,status&maxResults=50&playlistId=${lista}&key=${encodeURIComponent(chave)}${pagina ? "&pageToken=" + pagina : ""}`, { signal: AbortSignal.timeout(15000) }); }
    catch { throw new Falha("Não foi possível falar com o YouTube agora.", 502); }
    if (r.status === 404) throw new Falha("Playlist não encontrada. Ela precisa ser pública ou não listada.", 404);
    if (!r.ok) { console.error("YouTube", r.status, await r.text()); throw new Falha("O YouTube recusou a consulta. Confira a chave YOUTUBE_API_KEY.", 502); }
    const j = await r.json();
    for (const it of j.items || []) {
      const id = it.snippet?.resourceId?.videoId;
      if (id && it.snippet.title !== "Private video" && it.snippet.title !== "Deleted video") videos.push({ id, titulo: it.snippet.title.slice(0, 200) });
    }
    if (!(pagina = j.nextPageToken)) break;
  }
  return videos;
}

/* Google OAuth: authorization code, state, PKCE and verified userinfo. */
const googleConfig = () => process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.GOOGLE_REDIRECT_URI;
async function googleOAuth(req, res, url) {
  const redirect = (where) => { res.statusCode = 303; res.setHeader("Location", where); res.end(); };
  const secure = process.env.GOOGLE_REDIRECT_URI?.startsWith("https:") ? "; Secure" : "";
  const setFlow = (value, age) => res.setHeader("Set-Cookie", `google_flow=${value}; Path=/api; HttpOnly; SameSite=Lax; Max-Age=${age}${secure}`);
  const current = async () => { const t = lerToken(req); return t ? await um("select p.id, p.email from sessoes s join perfis p on p.id=s.usuario where s.token=$1 and s.expira>now()", [sha(t)]) : null; };
  try {
    exigir(googleConfig(), "Login Google ainda não configurado.");
    if (url.searchParams.get("google") === "start") {
      const state = crypto.randomBytes(32).toString("hex"), verifier = crypto.randomBytes(48).toString("base64url");
      const u = url.searchParams.get("link") === "1" ? await current() : null;
      exigir(url.searchParams.get("link") !== "1" || u, "Entre antes de vincular.");
      setFlow([state, verifier, u?.id || "-"].join("."), 600);
      const q = new URLSearchParams({client_id:process.env.GOOGLE_CLIENT_ID, redirect_uri:process.env.GOOGLE_REDIRECT_URI, response_type:"code", scope:"openid email profile", state, code_challenge:crypto.createHash("sha256").update(verifier).digest("base64url"), code_challenge_method:"S256", prompt:"select_account"});
      return redirect("https://accounts.google.com/o/oauth2/v2/auth?" + q);
    }
    const flow = /(?:^|;\s*)google_flow=([^;]+)/.exec(req.headers.cookie || "")?.[1]?.split(".");
    setFlow("", 0);
    exigir(flow?.length === 3 && flow[0] === url.searchParams.get("state") && url.searchParams.get("code"), "Login cancelado ou expirado.");
    const token = await fetch("https://oauth2.googleapis.com/token", {method:"POST", body:new URLSearchParams({code:url.searchParams.get("code"), client_id:process.env.GOOGLE_CLIENT_ID, client_secret:process.env.GOOGLE_CLIENT_SECRET, redirect_uri:process.env.GOOGLE_REDIRECT_URI, grant_type:"authorization_code", code_verifier:flow[1]}), signal:AbortSignal.timeout(12000)});
    exigir(token.ok, "Não foi possível autenticar com Google.");
    const {access_token} = await token.json();
    const info = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {headers:{Authorization:`Bearer ${access_token}`}, signal:AbortSignal.timeout(12000)});
    exigir(info.ok, "Não foi possível consultar a conta Google.");
    const g = await info.json();
    exigir(g.email_verified === true && typeof g.sub === "string" && typeof g.email === "string", "Conta Google sem e-mail verificado.");
    const email = g.email.toLowerCase();
    let user = await um("select id from perfis where google_sub=$1", [g.sub]);
    if (flow[2] !== "-") {
      const u = await current();
      exigir(u && u.id === flow[2] && u.email.toLowerCase() === email && (!user || user.id === u.id), "Use a mesma conta de e-mail do seu cadastro.");
      user = await um("update perfis set google_sub=$1 where id=$2 and (google_sub is null or google_sub=$1) returning id", [g.sub,u.id]);
      exigir(user, "Conta já vinculada a outro Google.");
    } else if (!user) {
      user = await um("insert into perfis (nome,email,senha,google_sub) values ($1,$2,$3,$4) on conflict (email) do nothing returning id", [String(g.name || email.split("@")[0]).slice(0,80),email,await gerarHash(crypto.randomBytes(32).toString("hex")),g.sub]);
      exigir(user, "Já existe uma conta com esse e-mail. Entre com sua senha e vincule o Google em Trocar senha.");
    }
    await abrirSessao(req,res,user.id);
    res.setHeader("Set-Cookie", [res.getHeader("Set-Cookie"), `google_flow=; Path=/api; HttpOnly; SameSite=Lax; Max-Age=0${secure}`]);
    return redirect("/#/");
  } catch(e) { if (!(e instanceof Falha)) console.error("Google OAuth falhou", e.code || e.name); return redirect("/?auth_error="+encodeURIComponent(e instanceof Falha ? e.message : "Não foi possível entrar com Google. Confira a configuração.")); }
}

/* ---------- ações ---------- */
const publicas = {
  googleDisponivel: () => Boolean(googleConfig()),
  async cadastrar(d, _u, req, res) {
    exigir(d.senha === d.confirmacao, "As senhas não coincidem.");
    const nome = texto(d.nome, 80), email = texto(d.email, 200).toLowerCase();
    exigir(nome.length >= 2 && /^\S+@\S+\.\S+$/.test(email), "Informe nome e e-mail válidos.");
    const novo = await um(`insert into perfis (nome, email, senha) values ($1,$2,$3)
      on conflict (email) do nothing returning id`, [nome, email, await gerarHash(senhaValida(d.senha))]);
    exigir(novo, "Esse e-mail já tem conta. Use Entrar.");
    await abrirSessao(req, res, novo.id);
  },
  async entrar(d, _u, req, res) {
    const email = texto(d.email, 200).toLowerCase();
    await limitar("login:" + email, 10, "15 minutes");
    const u = await um("select id, senha from perfis where email = $1", [email]);
    exigir(u && typeof d.senha === "string" && await conferir(d.senha, u.senha), "E-mail ou senha incorretos.", 401);
    await abrirSessao(req, res, u.id);
  },
  async sair(_d, _u, req, res) {
    const t = lerToken(req);
    if (t) await sql("delete from sessoes where token = $1", [sha(t)]);
    cookie(req, res, "", 0);
  },
  eu: (_d, u) => u || null,
  async validar(d) {
    return (await um(`select t.codigo, t.nome, t.curso_titulo, t.horas, t.aulas, t.emitido_em,
      p.nome as professor_nome, (c.professor = (select professor from cursos where id = 2)) as assinatura_autorizada
      from certificados t join cursos c on c.id = t.curso_id
      left join perfis p on p.id = c.professor where t.codigo = $1`, [texto(d.codigo, 40).toUpperCase()])) || null;
  },
};

const logado = {
  async trocarSenha(d, u, req, res) {
    const eu = await um("select senha from perfis where id = $1", [u.id]);
    await limitar("troca:" + u.id, 10, "15 minutes");
    exigir(typeof d.atual === "string" && await conferir(d.atual, eu.senha), "Senha atual incorreta.");
    await sql("update perfis set senha = $1 where id = $2", [await gerarHash(senhaValida(d.nova)), u.id]);
    await sql("delete from sessoes where usuario = $1", [u.id]);
    await abrirSessao(req, res, u.id);
  },
  async cursos(_d, u) {
    return sql(`select c.id, c.titulo, c.descricao, c.horas,
        count(a.id) total, count(p.aula_id) feitas
      from cursos c left join aulas a on a.curso_id = c.id
      left join progresso p on p.aula_id = a.id and p.aluno = $1
      where c.publicado group by c.id order by c.titulo`, [u.id]);
  },
  meusCertificados: (_d, u) => sql(`select codigo, curso_titulo, horas, aulas, emitido_em from certificados
    where aluno = $1 order by emitido_em desc`, [u.id]),
  async curso(d, u) {
    const curso = await um("select * from cursos where id = $1 and (publicado or professor = $2)", [inteiro(d.id), u.id]);
    if (!curso) return { curso: null };
    const aulas = await sql("select * from aulas where curso_id = $1 order by ordem", [curso.id]); // sem gabarito
    const feitas = (await sql(`select aula_id from progresso p join aulas a on a.id = p.aula_id
      where p.aluno = $1 and a.curso_id = $2`, [u.id, curso.id])).map((r) => r.aula_id);
    return { curso, aulas, feitas };
  },
  async responder(d, u) {
    const a = await aulaLiberada(u, d.aula_id);
    exigir(a.tipo === "escolha", "Esta aula pede código");
    const g = await um("select certa, dica from gabaritos where aula_id = $1", [a.id]);
    if (g.certa !== inteiro(d.resposta)) return { certa: false, dica: g.dica };
    await concluir(u, a.id, null);
    return { certa: true };
  },
  async corrigir(d, u) {
    exigir(typeof d.codigo === "string" && d.codigo.trim() && d.codigo.length <= 20000, "Escreva seu código (até 20 mil caracteres).");
    const a = await aulaLiberada(u, d.aula_id);
    exigir(a.tipo === "codigo", "Exercício não encontrado");
    await limitar("codigo:" + u.id, 100, "1 day", "5 seconds");
    const g = await um("select * from gabaritos where aula_id = $1", [a.id]);
    const r = await executar(montar(d.codigo, g.teste));
    const id = r.status.id, saida = deB64(r.stdout).slice(0, 4000);
    const certa = id === 3 && limpar(saida) === limpar(g.saida);
    if (certa) await concluir(u, a.id, d.codigo);
    const status = id === 6 ? "O código não compilou." : id === 5 ? "Demorou demais para executar."
      : id > 6 ? "Deu erro durante a execução." : "A saída está diferente da esperada.";
    return { certa, saida, status: certa ? "" : status, dica: certa ? "" : g.dica, esperada: certa ? "" : g.saida,
      erro: (deB64(r.compile_output) + (id > 6 ? deB64(r.stderr) : "")).slice(0, 4000) };
  },
  async certificado(d, u) {
    const id = inteiro(d.curso_id);
    const ja = await um("select codigo from certificados where curso_id = $1 and aluno = $2", [id, u.id]);
    if (ja) return ja.codigo;
    const c = await um("select * from cursos where id = $1 and publicado", [id]);
    exigir(c, "Curso não disponível");
    const n = await um(`select count(*) total, count(p.aula_id) feitas from aulas a
      left join progresso p on p.aula_id = a.id and p.aluno = $2 where a.curso_id = $1`, [id, u.id]);
    exigir(n.total > 0 && n.feitas === n.total, "Ainda faltam aulas");
    await sql(`insert into certificados (codigo, aluno, curso_id, nome, curso_titulo, horas, aulas)
      values ($1,$2,$3,$4,$5,$6,$7) on conflict (aluno, curso_id) do nothing`,
      [crypto.randomBytes(6).toString("hex").toUpperCase(), u.id, id, u.nome, c.titulo, c.horas, n.total]);
    return (await um("select codigo from certificados where curso_id = $1 and aluno = $2", [id, u.id])).codigo;
  },
};

const professor = {
  painel: (_d, u) => sql("select * from cursos where professor = $1 order by titulo", [u.id]),
  // Números do painel: só cursos do próprio professor.
  async resumo(_d, u) {
    const n = await um(`select
        (select count(*) from cursos where professor = $1 and publicado) publicados,
        (select count(distinct p.aluno) from progresso p join aulas a on a.id = p.aula_id
           join cursos c on c.id = a.curso_id where c.professor = $1) alunos,
        (select count(*) from certificados t join cursos c on c.id = t.curso_id where c.professor = $1) certificados,
        (select coalesce(round(100 * avg(x.feitas::numeric / x.total)), 0) from (
           select count(p.aula_id) feitas, (select count(*) from aulas where curso_id = c.id) total
           from cursos c join aulas a on a.curso_id = c.id join progresso p on p.aula_id = a.id
           where c.professor = $1 group by c.id, p.aluno) x where x.total > 0) media`, [u.id]);
    // aulas concluídas por semana, nas últimas 8 semanas (semana começa na segunda)
    const semanas = await sql(`select to_char(g.w, 'DD/MM') rotulo, count(p.aula_id) total
      from generate_series(date_trunc('week', now()) - interval '7 weeks', date_trunc('week', now()), interval '1 week') g(w)
      left join (select p.aula_id, p.feito_em from progresso p join aulas a on a.id = p.aula_id
                 join cursos c on c.id = a.curso_id where c.professor = $1) p
        on p.feito_em >= g.w and p.feito_em < g.w + interval '1 week'
      group by g.w order by g.w`, [u.id]);
    const recentes = await sql(`(select 'aula' tipo, pe.nome, a.titulo detalhe, p.feito_em quando
        from progresso p join aulas a on a.id = p.aula_id join cursos c on c.id = a.curso_id
        join perfis pe on pe.id = p.aluno where c.professor = $1 order by p.feito_em desc limit 6)
      union all (select 'certificado', t.nome, t.curso_titulo, t.emitido_em from certificados t
        join cursos c on c.id = t.curso_id where c.professor = $1 order by t.emitido_em desc limit 6)
      order by quando desc limit 6`, [u.id]);
    return { ...n, semanas, recentes };
  },
  alunosProf: (_d, u) => sql(`select pe.id, pe.nome, pe.email, c.id curso_id, c.titulo curso,
      count(p.aula_id) feitas, (select count(*) from aulas where curso_id = c.id) total,
      max(p.feito_em) ultima,
      (select codigo from certificados t where t.aluno = pe.id and t.curso_id = c.id) certificado
    from cursos c join aulas a on a.curso_id = c.id join progresso p on p.aula_id = a.id
    join perfis pe on pe.id = p.aluno where c.professor = $1
    group by pe.id, c.id order by pe.nome, c.titulo`, [u.id]),
  certificadosProf: (_d, u) => sql(`select t.codigo, t.nome, t.curso_titulo, t.emitido_em from certificados t
    join cursos c on c.id = t.curso_id where c.professor = $1 order by t.emitido_em desc limit 500`, [u.id]),
  // Cola o link de vários vídeos de uma vez (tela "Vídeos das aulas").
  async salvarVideos(d, u) {
    await meuCurso(u, d.curso_id);
    exigir(Array.isArray(d.videos) && d.videos.length <= 500, "Dados inválidos");
    const itens = d.videos.map((v, k) => {
      const bruto = texto(v.video ?? "", 500);
      const video = ytId(bruto) ? "https://www.youtube.com/watch?v=" + ytId(bruto) : bruto;
      exigir(!video || ytId(video) || (/^https:\/\//.test(video) && /\.mp4(\?|$)/i.test(video)), `Link inválido na aula ${k + 1}. Use um link do YouTube ou um arquivo .mp4 com https.`);
      return [video, inteiro(v.id)];
    });
    const c = await pool.connect();
    try {
      await c.query("begin");
      for (const [video, id] of itens) await c.query("update aulas set video = $1 where id = $2 and curso_id = $3", [video, id, d.curso_id]);
      await c.query("commit");
    } catch (e) { await c.query("rollback"); throw e; }
    finally { c.release(); }
    return { salvos: itens.length };
  },
  async editar(d, u) {
    const curso = await meuCurso(u, d.id);
    const aulas = await sql("select id, titulo, video from aulas where curso_id = $1 order by ordem", [curso.id]);
    const turma = await sql(`select u.id, u.nome, u.email, count(*) feitas, $2::int total,
        (select codigo from certificados t where t.aluno = u.id and t.curso_id = $1) certificado
      from progresso p join aulas a on a.id = p.aula_id join perfis u on u.id = p.aluno
      where a.curso_id = $1 group by u.id order by u.nome`, [curso.id, aulas.length]);
    const respostas = await sql(`select u.nome, a.titulo aula, p.resposta from progresso p
      join aulas a on a.id = p.aula_id join perfis u on u.id = p.aluno
      where a.curso_id = $1 and p.resposta is not null order by u.nome, a.ordem`, [curso.id]);
    return { curso, aulas, turma, respostas };
  },
  async aula(d, u) {
    const aula = await um(`select a.* from aulas a join cursos c on c.id = a.curso_id
      where a.id = $1 and c.professor = $2`, [inteiro(d.id), u.id]);
    exigir(aula, "Aula não encontrada", 404);
    return { aula, gabarito: await um("select * from gabaritos where aula_id = $1", [aula.id]) };
  },
  async salvarCurso(d, u) {
    const v = [texto(d.titulo, 100), texto(d.descricao, 2000), inteiro(d.horas), d.publicado === true];
    if (d.id == null) return um(`insert into cursos (titulo, descricao, horas, publicado, professor)
      values ($1,$2,$3,$4,$5) returning id`, [...v, u.id]);
    await meuCurso(u, d.id);
    if (v[3]) {
      const falta = await um(`select a.titulo from aulas a left join gabaritos g on g.aula_id = a.id
        where a.curso_id = $1 and (g.aula_id is null or (a.tipo = 'codigo' and (g.teste = '' or g.saida = ''))) limit 1`, [d.id]);
      exigir(!falta, `Complete o exercício da aula "${falta?.titulo}" antes de publicar.`);
    }
    await sql("update cursos set titulo=$1, descricao=$2, horas=$3, publicado=$4 where id=$5", [...v, d.id]);
    return { id: d.id };
  },
  async infoVideo(d) {
    const id = ytId(texto(d.url, 500));
    exigir(id, "Esse link não parece ser de um vídeo do YouTube.");
    const i = await ytTitulo(id);
    exigir(i, "Não encontrei esse vídeo. Ele pode ser privado ou ter sido removido.", 404);
    return { id, titulo: String(i.title || "").slice(0, 200), autor: String(i.author_name || "") };
  },
  async importarPlaylist(d, u) {
    await meuCurso(u, d.curso_id);
    const lista = ytLista(texto(d.url, 500));
    exigir(lista, "Cole o link de uma playlist do YouTube (com list=...).");
    const videos = await ytPlaylist(lista);
    exigir(videos.length, "A playlist não tem vídeos disponíveis.");
    const c = await pool.connect();
    try {
      await c.query("begin");
      await c.query("select pg_advisory_xact_lock(hashtext($1))", ["pl:" + d.curso_id]);
      for (const v of videos) {
        const id = (await c.query(`insert into aulas (curso_id, ordem, titulo, video, tipo, pergunta, codigo_inicial)
          values ($1,(select coalesce(max(ordem),0)+1 from aulas where curso_id=$1),$2,$3,'codigo','Escreva o enunciado do exercício desta aula.','') returning id`,
          [d.curso_id, v.titulo, "https://www.youtube.com/watch?v=" + v.id])).rows[0].id;
        await c.query("insert into gabaritos (aula_id) values ($1)", [id]);
      }
      await c.query("update cursos set publicado = false where id = $1", [d.curso_id]);
      await c.query("commit");
    } catch (e) { await c.query("rollback"); throw e; }
    finally { c.release(); }
    return { importadas: videos.length };
  },
  async apagarCurso(d, u) { await meuCurso(u, d.id); await sql("delete from cursos where id = $1", [d.id]); },
  async salvarAula(d, u) {
    await meuCurso(u, d.curso_id);
    const codigo = d.tipo === "codigo";
    const opcoes = codigo ? null : (Array.isArray(d.opcoes) ? d.opcoes.map((o) => texto(o, 500)) : []);
    if (codigo) exigir(texto(d.teste, 20000) && texto(d.saida, 5000), "Preencha o código de teste e a saída esperada");
    else exigir(d.tipo === "escolha" && opcoes.length >= 2 && opcoes.length <= 6 && d.certa >= 0 && d.certa < opcoes.length, "Resposta certa inválida");
    const bruto = texto(d.video, 500);
    const video = ytId(bruto) ? "https://www.youtube.com/watch?v=" + ytId(bruto) : bruto;
    exigir(!video || (/^https:\/\//.test(video) && (ytId(video) || /\.mp4(\?|$)/i.test(video))), "O vídeo deve ser um link do YouTube ou um arquivo .mp4 com https.");
    const slides = texto(d.slides ?? "", 500);
    exigir(!slides || slidesValido(slides), "Slides: use um link do Google Apresentações ou de um arquivo PDF com https.");
    const v = [texto(d.titulo), texto(d.conteudo, 50000), video, d.tipo, texto(d.pergunta, 5000), opcoes,
      codigo ? String(d.inicial || "").slice(0, 20000) : ""];
    const c = await pool.connect();
    try {
      await c.query("begin");
      let id = d.id;
      if (id == null) {
        id = (await c.query(`insert into aulas (titulo, conteudo, video, tipo, pergunta, opcoes, codigo_inicial, curso_id, ordem)
          values ($1,$2,$3,$4,$5,$6,$7,$8,(select coalesce(max(ordem),0)+1 from aulas where curso_id=$8)) returning id`, [...v, d.curso_id])).rows[0].id;
      } else {
        const r = await c.query(`update aulas set titulo=$1, conteudo=$2, video=$3, tipo=$4, pergunta=$5, opcoes=$6,
          codigo_inicial=$7 where id=$8 and curso_id=$9`, [...v, inteiro(id), d.curso_id]);
        exigir(r.rowCount, "Aula não encontrada", 404);
      }
      await c.query("update aulas set slides = $1 where id = $2", [slides || null, id]);
      await c.query(`insert into gabaritos (aula_id, certa, dica, teste, saida) values ($1,$2,$3,$4,$5)
        on conflict (aula_id) do update set certa=excluded.certa, dica=excluded.dica, teste=excluded.teste, saida=excluded.saida`,
        [id, codigo ? null : inteiro(d.certa), texto(d.dica, 1000), codigo ? d.teste : "", codigo ? d.saida : ""]);
      await c.query("commit");
    } catch (e) { await c.query("rollback"); throw e; }
    finally { c.release(); }
  },
  async apagarAula(d, u) {
    await professor.aula(d, u);
    await sql("delete from aulas where id = $1", [d.id]);
  },
  async moverAula(d, u) {
    const { aula: a } = await professor.aula(d, u);
    const b = await um(d.sentido < 0
      ? "select * from aulas where curso_id=$1 and ordem < $2 order by ordem desc limit 1"
      : "select * from aulas where curso_id=$1 and ordem > $2 order by ordem limit 1", [a.curso_id, a.ordem]);
    if (b) await sql("update aulas set ordem = case when id=$1 then $2::int else $4::int end where id in ($1,$3)",
      [a.id, b.ordem, b.id, a.ordem]);
  },
  // Sem serviço de e-mail: o professor gera uma senha temporária para quem esqueceu.
  async redefinirSenha(d, u) {
    const aluno = d.aluno && await um(`select p.id from perfis p where p.id = $1 and p.papel = 'aluno' and exists
      (select 1 from progresso g join aulas a on a.id = g.aula_id join cursos c on c.id = a.curso_id
       where g.aluno = p.id and c.professor = $2)`, [texto(d.aluno, 40), u.id]);
    const porEmail = aluno || (d.email && await um("select id from perfis where email = $1 and papel = 'aluno'", [texto(d.email).toLowerCase()]));
    exigir(porEmail, "Aluno não encontrado", 404);
    const senha = crypto.randomBytes(5).toString("hex");
    await sql("update perfis set senha = $1 where id = $2", [await gerarHash(senha), porEmail.id]);
    await sql("delete from sessoes where usuario = $1", [porEmail.id]);
    return { senha };
  },
};

async function corpo(req) {
  if (req.body !== undefined) return req.body; // Vercel já entrega pronto
  let s = "";
  for await (const parte of req) { s += parte; exigir(s.length < 200000, "Requisição grande demais", 413); }
  return JSON.parse(s || "{}");
}

module.exports = async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (req.method === "GET" && (url.searchParams.has("google") || url.searchParams.has("code") || url.searchParams.has("error"))) { res.setHeader("Cache-Control", "no-store"); return googleOAuth(req,res,url); }
  await migrado;
  const enviar = (status, obj) => { res.statusCode = status; res.setHeader("Content-Type", "application/json"); res.setHeader("Cache-Control", "no-store"); res.end(JSON.stringify(obj)); };
  try {
    // O cabeçalho próprio impede que outros sites façam chamadas em nome do usuário.
    exigir(req.method === "POST" && req.headers["x-app"] === "1", "Requisição inválida", 400);
    const d = await corpo(req);
    const nome = String(d?.acao);
    const t = lerToken(req);
    const u = t ? await um(`select p.id, p.nome, p.email, p.papel from sessoes s join perfis p on p.id = s.usuario
      where s.token = $1 and s.expira > now()`, [sha(t)]) : undefined;
    let fn;
    if (Object.hasOwn(publicas, nome)) fn = publicas[nome];
    else {
      exigir(u, "Faça login de novo.", 401);
      if (Object.hasOwn(logado, nome)) fn = logado[nome];
      else { exigir(Object.hasOwn(professor, nome) && u.papel === "professor", "Sem permissão", 403); fn = professor[nome]; }
    }
    enviar(200, { dados: (await fn(d, u, req, res)) ?? null });
  } catch (e) {
    if (!(e instanceof Falha)) console.error(e);
    enviar(e.status || 500, { erro: e instanceof Falha ? e.message : "Algo deu errado. Tente de novo." });
  }
};
