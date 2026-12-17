// ============================================================
// DADOS — toda alteração feita na plataforma passa por aqui.
// Com a planilha conectada: grava no Google Sheets (pede permissão de
// edição na primeira vez) e atualiza a tela. Sem planilha (modo
// offline): guarda as alterações neste navegador.
// ============================================================
(function(){
const LS_ED = 'feira2027_edicoes_v1';
let recarga = null;

const online = () => !CFG.OFFLINE_MODE && CFG.SHEET_ID && !String(CFG.SHEET_ID).includes('COLE_AQUI');
window.planilhaOnline = online;
const edicoes = () => { try { const a = JSON.parse(localStorage.getItem(LS_ED) || '[]'); return Array.isArray(a) ? a : []; } catch(_) { return []; } };
const guardar = a => { try { localStorage.setItem(LS_ED, JSON.stringify(a)); return true; } catch(_) { return false; } };
const num = v => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const MES = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
const mesTxt = ym => { const [y, m] = String(ym||'').split('-'); return y && m ? MES[+m-1] + '/' + y.slice(2) : ''; };

// ---------- Google Sheets ----------
const pegarToken = () => window.obterToken();
async function api(caminho, opt={}){
  const t = await pegarToken();
  const r = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(CFG.SHEET_ID)}/${caminho}`,
    {...opt, headers:{'Authorization':'Bearer ' + t, 'Content-Type':'application/json'}});
  const j = await r.json().catch(() => ({}));
  if(!r.ok){
    if(r.status === 403){ const tx = JSON.stringify(j);
      if(/scope/i.test(tx)){ sessionStorage.removeItem('feira_token'); throw new Error('Faltou dar à dashboard a permissão de ver e editar as planilhas do Google. Clique em “Sair”, entre de novo e marque a caixa das planilhas.'); }
      throw new Error('Sua conta não tem permissão de edição na planilha. Peça acesso de Editor.'); }
    if(r.status === 401){ sessionStorage.removeItem('feira_token'); throw new Error('A sessão do Google expirou. Clique de novo para entrar.'); }
    throw new Error((j.error && j.error.message) || ('Erro do Google Sheets (HTTP ' + r.status + ')'));
  }
  return j;
}
const A1 = (aba, faixa) => `'${aba}'!${faixa}`;
const ler = async (aba, faixa) => ((await api(`values/${encodeURIComponent(A1(aba, faixa))}?valueRenderOption=UNFORMATTED_VALUE`)).values) || [];
const escrever = (dados) => api('values:batchUpdate', {method:'POST', body:JSON.stringify({valueInputOption:'USER_ENTERED', data:dados.map(([aba, faixa, values]) => ({range:A1(aba, faixa), values}))})});
const limpar = (aba, faixas) => api('values:batchClear', {method:'POST', body:JSON.stringify({ranges:faixas.map(f => A1(aba, f))})});
const anexar = (aba, faixa, values) => api(`values/${encodeURIComponent(A1(aba, faixa))}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`, {method:'POST', body:JSON.stringify({values})});
async function conferir(aba, linha, col, esperado){
  const v = (await ler(aba, `${col}${linha}`))[0] || [];
  if(String(v[0] ?? '').trim() !== String(esperado ?? '').trim())
    throw new Error('A planilha mudou desde que os dados foram carregados. Clique em “Atualizar dados” e tente de novo.');
}

// ---------- operações ----------
const linhaGasto = x => [x.data, x.empresa, x.descricao, x.categoria, x.valor, x.status, x.pagador || ''];
const faixasVenda = (r, v) => [
  ['Vendas', `B${r}:D${r}`, [[v.ej, v.empresa, v.pacote]]],
  ['Vendas', `F${r}:H${r}`, [[v.status, v.data_fech || '', v.valor_contratado]]],
  ['Vendas', `K${r}:P${r}`, [[v.p1_data || '', v.p1_valor || '', v.p2_data || '', v.p2_valor || '', v.p3_data || '', v.p3_valor || '']]],
];
const exigeLinha = x => { if(!x || !x.linha) throw new Error('Este item acabou de ser criado. Aguarde alguns segundos (ou clique em “Atualizar dados”) e tente de novo.'); };

async function executar(op){
  const L = DATA.lancamentos || [], V = DATA.vendas || [];
  switch(op.t){
    case 'gasto_novo': return anexar('Gastos', 'A:G', [linhaGasto(op.item)]);
    case 'gasto_edit': { const x = L.find(l => l.id === op.id); exigeLinha(x); await conferir('Gastos', x.linha, 'C', x.descricao);
      return escrever([['Gastos', `A${x.linha}:G${x.linha}`, [linhaGasto({...x, ...op.campos})]]]); }
    case 'gasto_del': { const x = L.find(l => l.id === op.id); exigeLinha(x); await conferir('Gastos', x.linha, 'C', x.descricao);
      return limpar('Gastos', [`A${x.linha}:G${x.linha}`]); }
    case 'venda_nova': {
      const col = await ler('Vendas', 'C5:C36'); let r = 0;
      for(let i = 0; i < 32; i++){ if(!col[i] || String(col[i][0] ?? '').trim() === ''){ r = 5 + i; break; } }
      if(!r) throw new Error('A aba Vendas está cheia (linhas 5 a 36). Abra a planilha e acrescente linhas.');
      return escrever(faixasVenda(r, op.item)); }
    case 'venda_edit': { const x = V.find(v => v.id === op.id); exigeLinha(x); await conferir('Vendas', x.linha, 'C', x.empresa);
      return escrever(faixasVenda(x.linha, {...x, ...op.campos})); }
    case 'venda_del': { const x = V.find(v => v.id === op.id); exigeLinha(x); await conferir('Vendas', x.linha, 'C', x.empresa);
      return limpar('Vendas', [`B${x.linha}:D${x.linha}`, `F${x.linha}:H${x.linha}`, `K${x.linha}:P${x.linha}`]); }
    case 'param': {
      const d = [];
      (op.pacotes || []).forEach(p => { const atual = DATA.parametros.pacotes.find(x => x.nome === p.nome); exigeLinha(atual);
        d.push(['Parâmetros', `C${atual.linha}:F${atual.linha}`, [[p.preco_tabela, p.preco_minimo, p.cotas_totais, p.custo_estande]]]); });
      d.push(['Parâmetros', 'C7:C8', [[op.data_evento_1 || ''], [op.data_evento_2 || '']]]);
      d.push(['Parâmetros', 'C13:C15', [[op.pct_pago_contratacao], ["'" + mesTxt(op.mes_parcela_1)], ["'" + mesTxt(op.mes_parcela_2)]]]);
      return escrever(d); }
    case 'cenario_salvar': case 'cenario_excluir': case 'cenario_escolher': return gravarCenarios(op);
  }
  throw new Error('Operação desconhecida.');
}

// ---------- cenários de editais (aba Editais, colunas A:K) ----------
const CEN_PADRAO = 'Cenário 1';
const serialParaIso = v => { if(typeof v !== 'number') return String(v ?? '');
  const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000); return d.toISOString().slice(0, 10); };
const agoraTxt = () => { const d = new Date(), z = n => String(n).padStart(2, '0');
  return `${z(d.getDate())}/${z(d.getMonth()+1)}/${d.getFullYear()} ${z(d.getHours())}:${z(d.getMinutes())}`; };
window.usuarioAtual = () => { try { return (JSON.parse(sessionStorage.getItem('feira_user') || '{}').email) || ''; } catch(_) { return ''; } };
const linhasCenario = (c) => { const out = [];
  c.editais.forEach(e => Object.entries(e.pk).forEach(([pac, v]) => out.push([e.nome, e.abre || '', e.fecha || '', pac, v.lib, v.vende, v.reaj, c.nome, c.autor || '', c.escolhido ? 'sim' : '', "'" + (c.atualizado || '')]))); return out; };
async function gravarCenarios(op){
  // lê a aba como está agora (outra pessoa pode ter salvo outro cenário) e troca só o que mudou
  const atuais = (await ler('Editais', 'A2:K2000')).filter(r => r && String(r[0] ?? '').trim() && String(r[3] ?? '').trim())
    .map(r => { const x = Array.from({length:11}, (_, i) => r[i] ?? '');
      x[1] = serialParaIso(x[1]); x[2] = serialParaIso(x[2]); x[7] = String(x[7]).trim() || CEN_PADRAO;
      if(x[10] !== '') x[10] = "'" + String(x[10]); return x; });
  const nomes = new Set(atuais.map(r => r[7]));
  let linhas = atuais;
  if(op.t === 'cenario_salvar'){
    const c = op.cenario;
    if(c.nome !== op.nomeAntigo && nomes.has(c.nome)) throw new Error(`Já existe um cenário chamado “${c.nome}”. Escolha outro nome.`);
    linhas = linhas.filter(r => r[7] !== op.nomeAntigo && r[7] !== c.nome);
    if(c.escolhido) linhas.forEach(r => { r[9] = ''; });
    linhas = linhas.concat(linhasCenario(c));
  } else if(op.t === 'cenario_excluir'){
    linhas = linhas.filter(r => r[7] !== op.nome);
  } else if(op.t === 'cenario_escolher'){
    if(!nomes.has(op.nome)) throw new Error('Esse cenário não está mais na planilha. Clique em “Atualizar dados”.');
    linhas.forEach(r => { r[9] = r[7] === op.nome ? 'sim' : ''; });
  }
  await limpar('Editais', ['A2:K2000']);
  const d = [['Editais', 'H1:K1', [['Cenário', 'Criado por', 'Escolhido', 'Atualizado em']]]];
  if(linhas.length) d.push(['Editais', `A2:K${linhas.length + 1}`, linhas]);
  await escrever(d);
}

// aplica a alteração nos dados que estão na tela
function aplicar(op){
  const D = DATA; D.lancamentos = D.lancamentos || []; D.vendas = D.vendas || [];
  switch(op.t){
    case 'gasto_novo': D.lancamentos.push({...op.item}); break;
    case 'gasto_edit': { const x = D.lancamentos.find(l => l.id === op.id); if(x) Object.assign(x, op.campos); break; }
    case 'gasto_del': D.lancamentos = D.lancamentos.filter(l => l.id !== op.id); break;
    case 'venda_nova': D.vendas.push({...op.item}); break;
    case 'venda_edit': { const x = D.vendas.find(v => v.id === op.id); if(x) Object.assign(x, op.campos); break; }
    case 'venda_del': D.vendas = D.vendas.filter(v => v.id !== op.id); break;
    case 'param': {
      (op.pacotes || []).forEach(p => { const x = D.parametros.pacotes.find(q => q.nome === p.nome); if(x) Object.assign(x, p); });
      ['data_evento_1','data_evento_2','pct_pago_contratacao','mes_parcela_1','mes_parcela_2'].forEach(k => { D.parametros[k] = op[k]; });
      break; }
    case 'cenario_salvar': case 'cenario_excluir': case 'cenario_escolher': {
      let C = (D.cenarios || []).slice();
      if(op.t === 'cenario_salvar'){ const c = JSON.parse(JSON.stringify(op.cenario));
        const i = C.findIndex(x => x.nome === op.nomeAntigo);
        if(c.escolhido) C.forEach(x => { x.escolhido = false; });
        if(i >= 0) C[i] = c; else C.push(c); }
      if(op.t === 'cenario_excluir') C = C.filter(x => x.nome !== op.nome);
      if(op.t === 'cenario_escolher') C.forEach(x => { x.escolhido = x.nome === op.nome; });
      D.cenarios = C; const e = C.find(x => x.escolhido) || C[0]; D.editais = e ? e.editais : [];
      break; }
  }
}

// Salva uma alteração. Devolve uma Promise; rejeita com a mensagem de erro.
window.salvarDado = async function(op){
  if(online()){
    await executar(op);
    aplicar(op); renderizarTudo();
    clearTimeout(recarga); recarga = setTimeout(() => carregarDados(true), 4000); // traz as linhas novas com o número da linha
  } else {
    const E = edicoes(); E.push(op);
    if(!guardar(E)) throw new Error('Não foi possível guardar neste navegador.');
    aplicar(op); renderizarTudo();
  }
};
// modo offline: reaplica o que foi alterado neste navegador sobre os dados carregados
window.aplicarEdicoesLocais = function(){
  if(online() || !DATA || DATA.__edicoes) return;
  edicoes().forEach(op => { try { aplicar(op); } catch(_) {} });
  DATA.__edicoes = true;
};
window.descartarEdicoesLocais = function(){ guardar([]); carregarDados(true); };
window.qtdEdicoesLocais = () => online() ? 0 : edicoes().length;
window.novoId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

// ---------- recalcula o que depende do que foi digitado ----------
window.recalcularDerivados = function(){
  const D = DATA, pk = D.parametros.pacotes || [], hoje = new Date();
  pk.forEach(p => { p.margem_unitaria = num(p.preco_tabela) - num(p.custo_estande); p.faturamento_maximo = num(p.preco_tabela) * num(p.cotas_totais); });
  (D.vendas || []).forEach(v => {
    const p = pk.find(x => x.nome === v.pacote);
    v.preco_tabela = p ? p.preco_tabela : 0; v.custo_estande = p ? p.custo_estande : 0;
    v.valor_contratado = num(v.valor_contratado); v.margem = v.valor_contratado - v.custo_estande;
    v.soma_parcelas = num(v.p1_valor) + num(v.p2_valor) + num(v.p3_valor);
    v.ja_recebido = [1,2,3].reduce((s, i) => { const d = v[`p${i}_data`]; return s + (d && new Date(d) <= hoje ? num(v[`p${i}_valor`]) : 0); }, 0);
  });
  const fech = (D.vendas || []).filter(v => norm(v.status) === 'fechado');
  const k = D.kpis = D.kpis || {};
  k.faturamento_fechado = fech.reduce((s, v) => s + v.valor_contratado, 0);
  k.custo_estandes_fechados = fech.reduce((s, v) => s + v.custo_estande, 0);
  k.margem_fechada = fech.reduce((s, v) => s + v.margem, 0);
  k.total_ja_recebido = fech.reduce((s, v) => s + v.ja_recebido, 0);
  k.cotas_vendidas = fech.length;
  k.cotas_totais = pk.reduce((s, p) => s + num(p.cotas_totais), 0);
  k.faturamento_maximo_tabela = pk.reduce((s, p) => s + p.faturamento_maximo, 0);
  D.faturamento_por_ej = {};
  ((D.parametros.ejs || []).filter(Boolean)).forEach(e => D.faturamento_por_ej[e] = 0);
  fech.forEach(v => D.faturamento_por_ej[v.ej] = (D.faturamento_por_ej[v.ej] || 0) + v.valor_contratado);
  D.vendas_por_pacote = {};
  pk.forEach(p => D.vendas_por_pacote[p.nome] = {fechados:0, faturamento:0, cotas_totais:p.cotas_totais, preco_tabela:p.preco_tabela, custo_estande:p.custo_estande, margem_unitaria:p.margem_unitaria});
  fech.forEach(v => { const x = D.vendas_por_pacote[v.pacote]; if(x){ x.fechados++; x.faturamento += v.valor_contratado; } });
  // totais de gasto (derivarGastos completa a partir dos lançamentos)
  const g = D.gastos_previstos || {};
  k.gasto_total_previsto = num((g.total_evento||{}).total);
  k.resultado_hoje = k.faturamento_fechado - k.gasto_total_previsto;
  k.equilibrio_pct = k.gasto_total_previsto ? k.faturamento_fechado / k.gasto_total_previsto : 0;
};
})();
