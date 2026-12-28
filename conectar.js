"use strict";
// Página em que a loja conecta o próprio WhatsApp. Aqui não há segredo: o token é trocado e guardado pela função conectar-loja.
(() => {
  const APP_ID = "3219791778373292";
  const CONFIG_ID = "1453649606844431"; // código da configuração criada em Login do Facebook para Empresas
  const API = "https://hiybejybrbrpfvfderpo.supabase.co/functions/v1/conectar-loja";
  const $ = (id) => document.getElementById(id);

  // O código do convite sai do endereço antes de qualquer script de fora carregar.
  const invite = location.hash.slice(1);
  history.replaceState(null, "", location.pathname);

  function show(id) {
    for (const part of ["abrindo", "pronto", "fim", "parado"]) $(part).hidden = part !== id;
    const title = $(id).querySelector("h1[tabindex]");
    if (title) title.focus();
  }
  function stop(why, next) {
    $("motivo").textContent = why;
    $("saida").textContent = next;
    show("parado");
  }
  const expired = () => stop("Este convite não vale mais", "Cada link funciona uma vez e tem prazo. Peça um novo para a SonDev.");
  const MESSAGES = {
    permissao: "Faltou uma permissão. Toque de novo e deixe todas as opções marcadas na janela da Meta.",
    numero: "Não encontrei um número do WhatsApp Business nessa conta. Na janela da Meta, escolha conectar o aplicativo que já está no celular.",
    varios: "Essa conta tem mais de um número. Fale com a SonDev para conectar o certo.",
    meta: "A Meta não respondeu como deveria. Espere um minuto e toque de novo.",
    indisponivel: "A conexão está fora do ar agora. Fale com a SonDev.",
  };

  async function ask(body) {
    const res = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), referrerPolicy: "strict-origin", signal: AbortSignal.timeout(60000) });
    return { status: res.status, body: await res.json() };
  }

  function loadMeta() {
    return new Promise((ok, no) => {
      window.fbAsyncInit = () => {
        window.FB.init({ appId: APP_ID, autoLogAppEvents: false, xfbml: false, version: "v27.0" });
        ok();
      };
      const script = document.createElement("script");
      script.src = "https://connect.facebook.net/pt_BR/sdk.js";
      script.crossOrigin = "anonymous";
      script.onerror = no;
      document.head.append(script);
      setTimeout(no, 20000);
    });
  }

  // Com mais de um número na conta, a janela da Meta diz qual foi escolhido. É só uma indicação: quem confere é a função.
  let picked = "";
  window.addEventListener("message", (event) => {
    let host = "";
    try { host = new URL(event.origin).hostname; } catch { return; }
    if (!event.origin.startsWith("https://") || !(host === "facebook.com" || host.endsWith(".facebook.com"))) return;
    try {
      const data = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
      if (data?.type === "WA_EMBEDDED_SIGNUP" && /^\d+$/.test(data.data?.phone_number_id ?? "")) picked = data.data.phone_number_id;
    } catch { /* outras mensagens do Facebook não interessam */ }
  });

  const button = $("conectar");
  const boxes = [...document.querySelectorAll(".antes input")];
  let busy = false;
  const refresh = () => { button.disabled = busy || !boxes.every((box) => box.checked); };
  const say = (text) => { $("aviso").textContent = text; };
  function idle(text) {
    busy = false;
    button.textContent = "Conectar com o Facebook";
    say(text);
    refresh();
  }

  async function finish(code) {
    say("Conectando… não feche esta página.");
    try {
      const { status, body } = await ask({ convite: invite, code, ...(picked ? { numero: picked } : {}) });
      if (body.ok) {
        $("numero").textContent = body.numero ? `Número: ${body.numero}` : "";
        return show("fim");
      }
      if (status === 410) return expired();
      idle(MESSAGES[body.erro] ?? MESSAGES.meta);
    } catch {
      // A resposta se perdeu: pode ter conectado. O convite diz se ainda falta.
      const still = await ask({ convite: invite }).catch(() => null);
      if (still?.status === 410) return stop("Não deu para confirmar", "A internet falhou no fim. Pode ter conectado: fale com a SonDev para conferir.");
      idle("A internet falhou. Toque de novo.");
    }
  }

  function start() {
    busy = true;
    picked = "";
    refresh();
    button.textContent = "Aguardando a janela da Meta…";
    say("");
    window.FB.login((response) => {
      const code = response?.authResponse?.code;
      if (code) void finish(code);
      else idle("A janela foi fechada antes de terminar. Toque de novo quando quiser.");
    }, { config_id: CONFIG_ID, response_type: "code", override_default_response_type: true, extras: { version: "v5", setup: {} } });
  }

  async function open() {
    if (window.top !== window.self) return stop("Abra o link direto no navegador", "Por segurança, esta página não funciona dentro de outra.");
    if (!/^[\w-]{43}$/.test(invite)) return stop("Falta o convite", "Abra o link completo que a SonDev mandou. Se você recarregou a página, abra o link de novo.");
    if (!CONFIG_ID) return stop("A conexão ainda não está liberada", "A SonDev avisa quando estiver pronta.");
    let found;
    try { found = await ask({ convite: invite }); } catch { return stop("Sem resposta", "Confira a internet e abra o link de novo."); }
    if (found.status === 410) return expired();
    if (!found.body.loja) return stop("A conexão está fora do ar", "Tente mais tarde ou fale com a SonDev.");
    try { await loadMeta(); } catch { return stop("A janela da Meta não carregou", "Desligue o bloqueador de anúncios ou abra o link em outro navegador."); }
    $("loja").textContent = found.body.loja;
    boxes.forEach((box) => { box.checked = false; box.addEventListener("change", refresh); });
    button.addEventListener("click", start);
    show("pronto");
  }
  void open();
})();
