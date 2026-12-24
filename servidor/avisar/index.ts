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
  ponte: 'na ponte', acesso: 'no acesso', esquerda: 'na faixa da esquerda', direita: 'na faixa da direita',
  faixa: 'na faixa das motos', passarela: 'na passarela',
};

type Aviso = { tipo: string; endpoint: string; p256dh: string; auth: string; tela?: string; ponto?: string; cor?: string; n?: number };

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
  return { senha: c.senha as string, vapid: JSON.parse(c.vapid) as { publicKey: string; privateKey: string } };
}

function mensagem(a: Aviso) {
  if (a.tipo === 'ligado') return { tipo: a.tipo, tag: a.tipo, titulo: 'Avisos ligados', corpo: 'É assim que os pedidos e as respostas vão chegar.' };
  if (a.tipo === 'teste') return { tipo: a.tipo, tag: a.tipo, titulo: 'Aviso de teste', corpo: 'Deu certo! As notificações chegam com o app fechado.' };
  const [sentido, modo] = a.tela!.split('/');
  const onde = `${sentido === 'foz' ? 'CDE → Foz' : 'Foz → CDE'}, ${MODOS[modo]}`;
  const comum = { tela: a.tela, tipo: a.tipo, tag: `${a.tipo}/${a.tela}` };
  return a.tipo === 'resposta'
    ? { ...comum, titulo: `Trânsito ${SITUACAO[a.cor!]} ${LUGAR[a.ponto!]}`, corpo: `Responderam seu pedido: ${onde}.` }
    : { ...comum, titulo: `${a.n === 1 ? '1 pessoa pede' : `${a.n} pessoas pedem`} atualização`, corpo: `${onde}. Se você está vendo a ponte, toque para responder.` };
}

async function enviar(avisos: Aviso[], vapid: { publicKey: string; privateKey: string }) {
  const envios = await Promise.allSettled(avisos.map(async a => {
    try {
      await webpush.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, JSON.stringify(mensagem(a)), {
        vapidDetails: { subject: APP, ...vapid },
        TTL: 20 * 60, // depois disso o pedido já venceu
        urgency: 'high',
        timeout: 8000,
      });
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) await rpc('push_sumiu', { p_endpoint: a.endpoint }); // desinstalou ou bloqueou
      throw new Error(`envio recusado: ${status ?? (e as Error).message}`);
    }
  }));
  const falhas = envios.filter(e => e.status === 'rejected');
  falhas.forEach(f => console.error(String((f as PromiseRejectedResult).reason)));
  return { enviados: envios.length - falhas.length, falhas: falhas.length };
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  try {
    const { senha, vapid } = await chaves();
    if (req.method === 'GET') return Response.json({ chave: vapid.publicKey }, { headers: CORS });
    if (req.headers.get('x-senha') !== senha) return new Response(null, { status: 403 });

    const testes: Aviso[] = await rpc('testes_pendentes');
    if (testes.length) {
      // Segue depois da resposta: o banco não fica esperando.
      EdgeRuntime.waitUntil(new Promise(z => setTimeout(z, ESPERA_TESTE)).then(() => enviar(testes, vapid)));
    }
    return Response.json(await enviar(await rpc('avisos_pendentes'), vapid));
  } catch (e) {
    console.error(e);
    return new Response(null, { status: 500, headers: CORS });
  }
});
