// Manda as notificações do Ponte ao Vivo.
// GET devolve a chave pública, que o app usa para inscrever o aparelho.
// POST é chamado pelo banco (servidor/003_avisos.sql) a cada pedido ou resposta e traz a senha guardada lá.
import webpush from 'npm:web-push@3.6.7';

const BANCO = Deno.env.get('SUPABASE_URL')!;
const CHAVE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const APP = 'https://luizluidita.github.io/ponteaovivo/';
const ESPERA_TESTE = 10000; // tempo para a pessoa fechar o app
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };

const MODOS: Record<string, string> = { carro: 'carro', moto: 'moto', pe: 'a pé' };
const SITUACAO: Record<string, string> = { verde: 'fluindo', amarelo: 'lento', vermelho: 'parado' };
const LUGAR: Record<string, string> = {
  ponte: 'na ponte', acesso: 'na entrada da ponte', esquerda: 'na faixa da esquerda', direita: 'na faixa da direita',
  faixa: 'na faixa das motos', passarela: 'na passarela',
};

// Os mesmos textos do app (COMO_ESTA, em app.js): o sw.js traduz a frase pronta.
const COMO_ESTA: Record<string, string> = {
  ponte: 'Como está a ponte?', acesso: 'Como está a entrada da ponte?', esquerda: 'Como está a esquerda?', direita: 'Como está a direita?',
  faixa: 'Como está a faixa das motos?', passarela: 'Como está a passarela?',
};

type Vapid = { publicKey: string; privateKey: string };
type Aviso = { tipo: string; endpoint: string; p256dh: string; auth: string; tela?: string; ponto?: string; cor?: string; sobre?: string; valor?: string | null; n?: number; titulo?: string; corpo?: string };

async function rpc(nome: string, corpo = {}) {
  const r = await fetch(`${BANCO}/rest/v1/rpc/${nome}`, {
    method: 'POST',
    headers: { apikey: CHAVE, Authorization: `Bearer ${CHAVE}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  });
  if (!r.ok) throw new Error(`${nome}: ${r.status} ${await r.text()}`);
  return r.status === 204 ? null : await r.json();
}

async function chaves() {
  let c = await rpc('chaves_push');
  if (!c.vapid) c = await rpc('chaves_push', { p_novas: JSON.stringify(webpush.generateVAPIDKeys()) });
  return { senha: c.senha as string, vapid: JSON.parse(c.vapid) as Vapid };
}

function mensagem(a: Aviso) {
  if (a.tipo === 'ligado') return { tipo: a.tipo, tag: a.tipo, titulo: 'Avisos ligados', corpo: 'É assim que os pedidos e as respostas vão chegar.' };
  if (a.tipo === 'teste') return { tipo: a.tipo, tag: a.tipo, titulo: 'Aviso de teste', corpo: 'Deu certo! As notificações chegam com o app fechado.' };
  if (a.tipo === 'avulso') return { tipo: 'teste', tag: a.titulo, titulo: a.titulo, corpo: a.corpo };
  const [sentido, modo] = a.tela!.split('/');
  const onde = `${sentido === 'foz' ? 'CDE → Foz' : 'Foz → CDE'}, ${MODOS[modo]}`;
  const comum = { tela: a.tela, tipo: a.tipo, tag: `${a.tipo}/${a.tela}` };
  if (a.tipo === 'resposta') {
    const titulo = a.sobre === 'policia' ? `${a.cor ? 'Fiscalização segurando a fila' : 'Fiscalização não segura a fila'} ${LUGAR[a.ponto!]}` : `Trânsito ${SITUACAO[a.cor!]} ${LUGAR[a.ponto!]}`;
    return { ...comum, titulo, corpo: `Responderam seu pedido: ${onde}.` };
  }
  // valor: "cor:direita" ou "policia:direita" diz o que a pessoa quer saber; "sim" é o pedido geral, dos apps antigos.
  const [sobre, ponto] = (a.valor ?? '').split(':');
  if (a.n === 1 && COMO_ESTA[ponto]) {
    return sobre === 'policia'
      ? { ...comum, titulo: 'Fiscalização segura a fila?', corpo: `${onde}, ${LUGAR[ponto]}. Toque para responder.` }
      : { ...comum, titulo: COMO_ESTA[ponto], corpo: `${onde}. Toque para responder.` };
  }
  return { ...comum, titulo: `${a.n === 1 ? '1 pessoa pede' : `${a.n} pessoas pedem`} atualização`, corpo: `${onde}. Se você está vendo a ponte, toque para responder.` };
}

async function mandar(a: Aviso, vapid: Vapid, repetir = true): Promise<void> {
  try {
    await webpush.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, JSON.stringify(mensagem(a)), {
      vapidDetails: { subject: APP, ...vapid },
      TTL: 20 * 60, // depois disso o pedido já venceu
      urgency: 'high',
      timeout: 8000,
    });
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    const sumiu = status === 404 || status === 410;
    // Um endereço recém-criado pode ser recusado nos primeiros segundos (aconteceu em 24/12/2026): tenta de novo antes de desistir.
    if (repetir && (!status || sumiu || status === 429 || status >= 500)) {
      await new Promise(z => setTimeout(z, 6000));
      return mandar(a, vapid, false);
    }
    if (sumiu) await rpc('push_sumiu', { p_endpoint: a.endpoint }); // desinstalou ou bloqueou
    throw new Error(`envio recusado: ${status ?? (e as Error).message}`);
  }
}

async function enviar(avisos: Aviso[], vapid: Vapid) {
  if (!avisos.length) return;
  const envios = await Promise.allSettled(avisos.map(a => mandar(a, vapid)));
  const falhas = envios.filter(e => e.status === 'rejected');
  falhas.forEach(f => console.error(String((f as PromiseRejectedResult).reason)));
  console.log(`${avisos.map(a => a.tipo).join(', ')}: ${envios.length - falhas.length} enviados, ${falhas.length} falhas`);
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  try {
    const { senha, vapid } = await chaves();
    if (req.method === 'GET') return Response.json({ chave: vapid.publicKey }, { headers: CORS });
    if (req.headers.get('x-senha') !== senha) return new Response(null, { status: 403 });

    const testes: Aviso[] = await rpc('testes_pendentes');
    const avisos: Aviso[] = [...await rpc('avisos_pendentes'), ...await rpc('avulsos_pendentes')];
    // O envio segue depois da resposta: o banco não fica esperando.
    EdgeRuntime.waitUntil(Promise.all([
      enviar(avisos, vapid),
      testes.length ? new Promise(z => setTimeout(z, ESPERA_TESTE)).then(() => enviar(testes, vapid)) : null,
    ]));
    return Response.json({ avisos: avisos.length, testes: testes.length });
  } catch (e) {
    console.error(e);
    return new Response(null, { status: 500, headers: CORS });
  }
});
