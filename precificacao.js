// ============================================================
// PRECIFICAÇÃO — cenários de editais (cada um com seus editais em levas),
// preço e margem por estande, projeção mês a mês e comparação entre
// cenários. Os cenários ficam na aba "Editais" da planilha; o que é
// mudado aqui fica só neste navegador até clicar em "Salvar cenário".
// ============================================================
(function(){
const LS_KEY = 'feira2027_precificacao_v2', LS_CEN = 'feira2027_cenario_atual', LS_OCULTOS = 'feira2027_comparar_ocultos';
const MESES = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
const MAP_MES_PLANILHA = {Jan:1,Fev:2,Mar:3,Abr:4,Mai:5,Jun:6,Jul:7,Ago:8,Set:9,Out:10,Nov:11,Dez:12};
let P = null;      // estado da simulação
let SIG = '';      // assinatura do que veio da planilha
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = (v, d=0) => { const x = Number(v); return Number.isFinite(x) ? x : d; };
const clone = o => JSON.parse(JSON.stringify(o));
const pctTxt = (a, b) => b ? (Math.round(a/b*1000)/10).toLocaleString('pt-BR') + '%' : '–';
const mk = (y, m) => y + '-' + String(m).padStart(2, '0');
const mesNome = m => { const [y, mm] = m.split('-'); return (MESES[+mm-1] || '?') + '/' + y.slice(2); };
const diaMes = s => { const p = String(s||'').split('-'); return p.length === 3 ? (+p[2]) + ' ' + (MESES[+p[1]-1] || '?') : '–'; };

function pacotes(){
  // Só pacotes com estande (custo > 0) entram nos editais
  return (DATA.parametros.pacotes || []).filter(p => p.cotas_totais > 0 && p.custo_estande > 0);
}
function anoEvento(){
  const d = DATA.parametros.data_evento_1 ? new Date(DATA.parametros.data_evento_1) : null;
  return d && !isNaN(d) ? d.getFullYear() : 2027;
}
// "ago/27", "2027-08", Date → "2027-08"
function mesDe(v){
  if(!v) return '';
  const s = String(v).trim().toLowerCase();
  let m = s.match(/^(\d{4})-(\d{2})/); if(m) return m[1] + '-' + m[2];
  m = s.match(/^([a-zç]{3})[a-z]*\/?(\d{2,4})$/);
  if(m){ const i = MESES.indexOf(m[1]); if(i >= 0){ const y = m[2].length === 2 ? 2000 + +m[2] : +m[2]; return mk(y, i+1); } }
  const d = new Date(v); return isNaN(d) ? '' : mk(d.getFullYear(), d.getMonth()+1);
}

// ---------- estado inicial ----------
function exemplo(){
  // Sem editais na planilha: começa com um edital liberando todas as cotas, para preencher
  return [{nome:'1º edital', abre:'', fecha:'', pk:Object.fromEntries(pacotes().map(p => [p.nome, {lib:p.cotas_totais, vende:0, reaj:0}]))}];
}
function parcelasPadrao(){
  const pr = DATA.parametros, y = anoEvento();
  const pct = num(pr.pct_pago_contratacao, .5);
  const m1 = mesDe(pr.mes_parcela_1), m2 = mesDe(pr.mes_parcela_2);
  return [{nome:'Sinal da Dtrip', mes:m1, pct:Math.round(pct*100)}, {nome:'Saldo da Dtrip', mes:m2, pct:Math.round((1-pct)*100)}];
}
// cenários salvos na planilha (DATA.cenarios); planilhas antigas só têm DATA.editais
function cenariosSalvos(){
  if(Array.isArray(DATA.cenarios) && DATA.cenarios.length) return DATA.cenarios;
  return (DATA.editais && DATA.editais.length) ? [{nome:'Cenário 1', autor:'', escolhido:true, atualizado:'', editais:DATA.editais}] : [];
}
function cenarioEscolhido(){ const C = cenariosSalvos(); return C.find(c => c.escolhido) || C[0] || null; }
function lsGet(k){ try{ return localStorage.getItem(k); }catch(_){ return null; } }
function lsSet(k, v){ try{ localStorage.setItem(k, v); }catch(_){} }
function estadoDoCenario(c, incluirOutros){
  if(!c) return {cen:null, nome:'Cenário 1', autor:usuarioAtual(), escolhido:true, atualizado:'', editais:exemplo(), incluirOutros:incluirOutros !== false, parcelas:parcelasPadrao(), fonte:'exemplo'};
  return {cen:c.nome, nome:c.nome, autor:c.autor || '', escolhido:!!c.escolhido, atualizado:c.atualizado || '', editais:clone(c.editais), incluirOutros:incluirOutros !== false, parcelas:parcelasPadrao(), fonte:'planilha'};
}
function estadoDaPlanilha(){
  const C = cenariosSalvos(), q = lsGet(LS_CEN);
  return estadoDoCenario(C.find(c => c.nome === q) || cenarioEscolhido(), P ? P.incluirOutros : true);
}
const sujo = () => P.fonte === 'local' || P.fonte === 'novo';
function normalizar(s){
  const pk = pacotes();
  s.editais = (s.editais || []).slice(0, 12).map(e => ({nome:String(e.nome ?? ''), abre:String(e.abre || ''), fecha:String(e.fecha || ''),
    pk:Object.fromEntries(pk.map(p => { const v = (e.pk || {})[p.nome] || {}; return [p.nome, {lib:Math.max(0, Math.round(num(v.lib))), vende:Math.max(0, Math.round(num(v.vende))), reaj:Math.round(num(v.reaj))}]; }))}));
  delete s.custoModo;
  s.nome = String(s.nome ?? s.cen ?? 'Cenário 1'); s.autor = String(s.autor || ''); s.escolhido = !!s.escolhido;
  s.incluirOutros = s.incluirOutros !== false;
  s.parcelas = parcelasPadrao();
  return s;
}
function salvarLocal(){ try{ localStorage.setItem(LS_KEY, JSON.stringify({sig:SIG, estado:P})); }catch(_){} }

// ---------- cálculo ----------
function calc(S = P){
  const pk = pacotes(), tot = {}, lib = {}, libPed = {}, sob = {};
  let totPl = 0, custoPl = 0, maxBase = 0;
  pk.forEach(p => { tot[p.nome] = p.cotas_totais; totPl += p.cotas_totais; custoPl += p.cotas_totais*p.custo_estande; maxBase += p.cotas_totais*p.preco_tabela; lib[p.nome] = 0; libPed[p.nome] = 0; sob[p.nome] = 0; });
  const gp = DATA.gastos_previstos || {};
  const outros = S.incluirOutros ? num((gp.fixos_dtrip||{}).total) + num((gp.outros||{}).total) : 0;
  let acum = 0, cAcum = 0, vendT = 0, cobre = -1;
  const rows = S.editais.map((L, i) => {
    const r = {L, libEf:{}, libExc:{}, disp:{}, vend:{}, preco:{}, excede:{}, rec:0, libT:0, dispT:0, vendT:0};
    pk.forEach(p => { const k = p.nome, v = L.pk[k];
      // não dá para liberar mais estandes do que as cotas que ainda restam
      const libEf = Math.min(v.lib, Math.max(0, tot[k] - lib[k])); r.libEf[k] = libEf; r.libExc[k] = v.lib - libEf;
      libPed[k] += v.lib; lib[k] += libEf; r.disp[k] = libEf + sob[k]; r.vend[k] = Math.min(r.disp[k], v.vende); r.excede[k] = v.vende > r.disp[k];
      r.preco[k] = Math.max(0, p.preco_tabela + v.reaj); r.rec += r.vend[k]*r.preco[k]; sob[k] = r.disp[k] - r.vend[k];
      r.libT += libEf; r.dispT += r.disp[k]; r.vendT += r.vend[k]; cAcum += r.vend[k]*p.custo_estande; });
    acum += r.rec; vendT += r.vendT; r.acum = acum; r.custo = cAcum + outros; // a Dtrip só cobra pelos estandes vendidos
    if(cobre < 0 && r.acum >= r.custo && r.acum > 0) cobre = i;
    return r;
  });
  const custoEst = cAcum, custo = custoEst + outros;
  return {pk, tot, totPl, maxBase, lib, libPed, sob, rows, rec:acum, custoEst, outros, custo, sobra:acum-custo, vendT, cobre};
}
function mensal(R, S = P){
  const ent = {}, cus = {}, add = (o, m, v) => { if(m && v) o[m] = (o[m]||0) + v; };
  let semData = 0, pctT = 0, semMes = 0;
  R.rows.forEach(r => { const f = mesDe(r.L.fecha) || mesDe(r.L.abre); if(f) add(ent, f, r.rec); else semData += r.rec; });
  S.parcelas.forEach(p => { pctT += p.pct; const v = R.custoEst*p.pct/100; if(p.mes) add(cus, p.mes, v); else semMes += v; });
  if(S.incluirOutros && Array.isArray(DATA.lancamentos) && DATA.lancamentos.length){
    DATA.lancamentos.forEach(x => { const c = String(x.categoria||'').toLowerCase(); if(c.startsWith('estande') || c.startsWith('vari')) return;
      const m = String(x.data||'').slice(0,7); if(m) add(cus, m, num(x.valor)); else semMes += num(x.valor); });
  } else if(S.incluirOutros){
    const y = anoEvento(), gp = DATA.gastos_previstos || {};
    ['fixos_dtrip','outros'].forEach(c => Object.entries((gp[c]||{}).por_mes || {}).forEach(([m, v]) => { const n = MAP_MES_PLANILHA[m]; if(n) add(cus, mk(y, n), num(v)); }));
  }
  const todos = [...Object.keys(ent), ...Object.keys(cus)].sort(); const meses = [];
  if(todos.length){ let [y, m] = todos[0].split('-').map(Number); const fim = todos[todos.length-1];
    while(mk(y, m) <= fim && meses.length < 36){ meses.push(mk(y, m)); m++; if(m > 12){ m = 1; y++; } } }
  let ac = 0;
  return {lin: meses.map(m => { const e = ent[m]||0, c = cus[m]||0; ac += e - c; return {m, e, c, s:e-c, ac}; }), semData, pctT, semMes};
}

// ---------- montagem da tela ----------
function montarEditais(){
  const pk = pacotes();
  el('#prec-editais').innerHTML = P.editais.map((L, i) => `
  <div class="ed-card" data-i="${i}">
    <div class="ed-top">
      <input class="ed-nome" data-f="nome" value="${esc(L.nome)}" maxlength="40" aria-label="Nome do edital" placeholder="Nome do edital">
      <label>Abre <input type="date" data-f="abre" value="${esc(L.abre)}"></label>
      <label>Fecha <input type="date" data-f="fecha" value="${esc(L.fecha)}"></label>
    </div>
    <div class="tbl-wrap ed-tbl"><table>
      <thead><tr class="ed-grp"><th></th><th colspan="5" class="ed-g-est">Estandes</th><th colspan="3" class="ed-g-pr ed-sep">Preço</th></tr>
        <tr><th>Pacote</th><th class="num">Do edital anterior</th><th class="num">+ Libera agora</th><th class="num">= À venda</th><th class="num">Espera vender</th><th class="num">${i === P.editais.length - 1 ? 'Ficam sem vender' : '→ Passam pro próximo'}</th>
        <th class="num ed-sep">Reajuste (R$)</th><th class="num">Preço</th><th class="num">Margem por estande</th></tr></thead>
      <tbody>${pk.map(p => `<tr data-k="${esc(p.nome)}">
        <td><span class="pill ${pacClass(p.nome)}">${esc(p.nome)}</span></td>
        <td class="num mono ed-ant" id="ed-a-${i}-${pacClass(p.nome)}"></td>
        <td class="num"><input type="number" min="0" step="1" inputmode="numeric" data-f="lib" value="${L.pk[p.nome].lib}" aria-label="${esc(p.nome)}: libera"><div class="ed-disp" id="ed-l-${i}-${pacClass(p.nome)}"></div></td>
        <td class="num mono ed-venda" id="ed-v-${i}-${pacClass(p.nome)}"></td>
        <td class="num"><input type="number" min="0" step="1" inputmode="numeric" data-f="vende" value="${L.pk[p.nome].vende}" aria-label="${esc(p.nome)}: espera vender"><div class="ed-disp" id="ed-d-${i}-${pacClass(p.nome)}"></div></td>
        <td class="num mono ed-sobra" id="ed-s-${i}-${pacClass(p.nome)}"></td>
        <td class="num ed-sep"><input type="number" step="100" inputmode="numeric" data-f="reaj" value="${L.pk[p.nome].reaj}" aria-label="${esc(p.nome)}: reajuste em reais"></td>
        <td class="num mono" id="ed-p-${i}-${pacClass(p.nome)}"></td>
        <td class="num mono" id="ed-m-${i}-${pacClass(p.nome)}"></td></tr>`).join('')}</tbody>
    </table></div>
    <div class="ed-foot"><span class="muted" id="ed-r-${i}"></span>
      <span class="ed-pct">Preencher “espera vender” com <input type="number" min="0" max="100" step="5" value="80" id="ed-pc-${i}" aria-label="Porcentagem"> % <button type="button" class="btn-sm" data-act="pct">Aplicar</button></span>
      <button type="button" class="btn-sm danger" data-act="rm">Remover</button></div>
  </div>`).join('') + `<button type="button" class="ed-add" data-act="add">+ Adicionar edital</button>`;
}
function montarParcelas(){
  P.parcelas = parcelasPadrao();
  const mt = m => { const [y, mm] = (m||'').split('-'); return y ? (MESES[+mm-1] || '?') + '/' + y.slice(2) : 'sem mês'; };
  el('#prec-parcelas').innerHTML = P.parcelas.map(x => `<div class="prec-linha"><span>${esc(x.nome)}</span><b>${x.pct}% em ${mt(x.mes)}</b></div>`).join('')
    + `<p class="cover-note" style="margin:4px 0 0">Para mudar, use a aba <a href="#config" onclick="ativar('config');return false;">Pacotes e evento</a>.</p>`;
  el('#prec-outros').checked = P.incluirOutros;
}
function tudo(){ montarEditais(); montarParcelas(); atualizar(); }

// ---------- saídas ----------
function atualizar(){
  const R = calc(), pk = R.pk;
  const nl = P.editais.length;
  el('#prec-fonte').innerHTML = P.fonte === 'planilha'
    ? 'Este cenário está salvo. Mude o que quiser: os números se atualizam na hora, e o botão <b>Salvar cenário</b> grava para todo mundo ver. Para testar outra ideia sem mexer neste, use <b>Duplicar</b>.'
    : P.fonte === 'local' ? '<span class="warn-txt">Você tem alterações neste cenário que ainda não foram salvas.</span> Use <b>Salvar cenário</b> para gravar, <b>Duplicar</b> para guardar as mudanças como um cenário novo, ou <b>Descartar alterações</b> para voltar ao que está salvo.'
    : P.fonte === 'novo' ? '<span class="warn-txt">Cenário novo, ainda não salvo.</span> Dê um nome, preencha os editais e clique em <b>Salvar cenário</b>.'
    : 'Ainda não há cenários salvos. Preencha o 1º edital abaixo (datas, quantos estandes vender e reajuste), adicione os próximos e clique em <b>Salvar cenário</b>.';
  el('#prec-salvar').classList.toggle('primary', P.fonte !== 'planilha');
  el('#prec-reset').style.display = sujo() ? '' : 'none';
  montarBarra();
  el('#kpis-prec').innerHTML = [
    kpi('Receita projetada', BRL(R.rec), `${nl} ${nl === 1 ? 'edital' : 'editais'} · com tudo vendido a preço de tabela: ${BRL(R.maxBase)}`),
    kpi('Custo total', BRL(R.custo), `${R.vendT} estandes vendidos ${BRL(R.custoEst)}${R.outros ? ` + outros gastos ${BRL(R.outros)}` : ''}`),
    kpi('Resultado projetado', BRL(R.sobra), R.rec ? `${pctTxt(R.sobra, R.rec)} do faturamento` : '', R.sobra >= 0 ? 'ok' : 'danger'),
    kpi('Estandes vendidos', `${R.vendT} de ${R.totPl}`, `${pctTxt(R.vendT, R.totPl)} das cotas`, null, R.totPl ? R.vendT/R.totPl : 0),
    kpi('Custo coberto no', R.cobre >= 0 ? esc(R.rows[R.cobre].L.nome || ('Edital ' + (R.cobre+1))) : 'Não cobre', R.cobre >= 0 ? (R.rows[R.cobre].L.fecha ? 'Fecha em ' + diaMes(R.rows[R.cobre].L.fecha) : '') : `Faltam ${BRL(R.custo - R.rec)}`, R.cobre >= 0 ? 'ok' : 'warn'),
    kpi('Margem média por estande', R.vendT ? BRL(R.sobra/R.vendT) : '–', 'Depois de todos os custos'),
  ].join('');

  el('#prec-resumo').innerHTML = `<span>Receita<b>${BRL(R.rec)}</b></span><span>Custo<b>${BRL(R.custo)}</b></span>`
    + `<span>Resultado<b class="${R.sobra >= 0 ? 'ok' : 'neg'}">${BRL(R.sobra)}</b></span><span>Vendidos<b>${R.vendT} de ${R.totPl}</b></span>`
    + `<span>Margem média por estande<b>${R.vendT ? BRL(R.sobra/R.vendT) : '–'}</b></span>`;
  R.rows.forEach((r, i) => {
    pk.forEach(p => { const k = p.nome, c = pacClass(k), v = r.L.pk[k], mg = r.preco[k] - p.custo_estande;
      const ant = r.disp[k] - r.libEf[k], sob = r.disp[k] - r.vend[k];
      const set = (id, h) => { const e = el(id); if(e) e.innerHTML = h; };
      set(`#ed-a-${i}-${c}`, ant ? `<span class="ed-chip">${ant}</span>` : '<span class="muted">–</span>');
      set(`#ed-v-${i}-${c}`, `<b>${r.disp[k]}</b>`);
      set(`#ed-s-${i}-${c}`, sob ? `<span class="ed-chip ${i === R.rows.length - 1 ? 'fim' : ''}">${sob}</span>` : '<span class="muted">0</span>');
      set(`#ed-d-${i}-${c}`, r.excede[k] ? `<span class="neg">Só ${r.disp[k]} à venda: a conta usa ${r.disp[k]}</span>` : '');
      const pe = el(`#ed-p-${i}-${c}`); if(pe) pe.innerHTML = `${BRL(r.preco[k])}${v.reaj ? `<br><small class="muted">${v.reaj > 0 ? '+' : '−'}${BRL(Math.abs(v.reaj))} (${v.reaj > 0 ? '+' : ''}${pctTxt(v.reaj, p.preco_tabela)})</small>` : ''}`;
      const me = el(`#ed-m-${i}-${c}`); if(me) me.innerHTML = `${BRL(mg)}<br><small class="muted">${pctTxt(mg, r.preco[k])}</small>`;
      const inp = document.querySelector(`.ed-card[data-i="${i}"] tr[data-k="${CSS.escape(k)}"] input[data-f="vende"]`); if(inp) inp.classList.toggle('erro', r.excede[k]);
      const inl = document.querySelector(`.ed-card[data-i="${i}"] tr[data-k="${CSS.escape(k)}"] input[data-f="lib"]`); if(inl) inl.classList.toggle('erro', r.libExc[k] > 0);
      set(`#ed-l-${i}-${c}`, r.libExc[k] > 0 ? `<span class="neg">${r.libEf[k] ? `Só restavam ${r.libEf[k]}` : 'Não resta nenhuma'} de ${R.tot[k]} cotas: a conta usa ${r.libEf[k]}</span>` : '');
    });
    const rr = el('#ed-r-' + i); if(rr) rr.textContent = `Vende ${r.vendT} de ${r.dispT} à venda · ${r.dispT - r.vendT} ${i === R.rows.length - 1 ? 'ficam sem vender' : 'passam pro próximo'} · receita de ${BRL(r.rec)}`;
  });

  // tabela de preço e margem
  el('#prec-margem thead').innerHTML = `<tr><th>Pacote</th><th class="num">Custo por estande</th><th class="num">Preço de tabela</th>${R.rows.map((r, i) => `<th class="num">${esc(r.L.nome || 'Edital ' + (i+1))}</th>`).join('')}</tr>`;
  el('#prec-margem tbody').innerHTML = pk.map(p => { const mb = p.preco_tabela - p.custo_estande;
    return `<tr><td><span class="pill ${pacClass(p.nome)}">${esc(p.nome)}</span></td><td class="num mono">${BRL(p.custo_estande)}</td>
    <td class="num mono">${BRL(p.preco_tabela)}<br><small class="muted">margem ${BRL(mb)} · ${pctTxt(mb, p.preco_tabela)}</small></td>
    ${R.rows.map(r => { const m = r.preco[p.nome] - p.custo_estande; return `<td class="num mono">${BRL(r.preco[p.nome])}<br><small class="muted">margem ${BRL(m)} · ${pctTxt(m, r.preco[p.nome])}</small></td>`; }).join('')}</tr>`; }).join('');

  // avisos de liberação
  const vendPk = {}; pk.forEach(p => { vendPk[p.nome] = R.rows.reduce((t, r) => t + r.vend[p.nome], 0); });
  el('#prec-avisos').innerHTML = pk.map(p => { const k = p.nome, tot = R.tot[k], lib = R.lib[k], ven = vendPk[k], falta = tot - lib, sob = R.sob[k], extra = R.libPed[k] - lib;
    const cls = extra > 0 ? 'danger' : (falta > 0 || sob > 0) ? 'warn' : 'ok';
    const ext = (falta > 0 ? ` · faltam liberar ${falta}` : '') + (extra > 0 ? ` · ${extra} liberados a mais do que existe (ignorados)` : '');
    return `<span class="pill ${cls}">${esc(k)}: ${ven} de ${tot} vendidos${sob ? ` · ${sob} sem vender` : ''}${ext}</span>`; }).join('');

  // gráfico: estandes em cada edital (vendidos × passam pro próximo)
  destroyChart('chart-prec-est');
  new Chart(el('#chart-prec-est'), {type:'bar',
    data:{labels:R.rows.map((r, i) => r.L.nome || 'Edital ' + (i+1)), datasets:[
      {label:'Vendidos', data:R.rows.map(r => r.vendT), backgroundColor:'#00d9b5', stack:'e', borderRadius:4},
      {label:'Não vendidos (passam pro próximo)', data:R.rows.map(r => r.dispT - r.vendT), backgroundColor:'rgba(255,184,77,.55)', stack:'e', borderRadius:4},
    ]},
    options:{maintainAspectRatio:false, plugins:{legend:{position:'bottom', labels:{usePointStyle:true, pointStyle:'circle', boxWidth:8}},
      tooltip:{callbacks:{footer:its => { const r = R.rows[its[0].dataIndex]; const ant = r.dispT - r.libT;
        return `À venda: ${r.dispT} = ${r.libT} liberados${ant ? ` + ${ant} do anterior` : ''}`; }}}},
      scales:{x:{stacked:true, grid:{display:false}}, y:{stacked:true, beginAtZero:true, ticks:{precision:0}}}}});

  // gráfico: receita acumulada × custo
  destroyChart('chart-prec-acum');
  new Chart(el('#chart-prec-acum'), {
    data:{labels:R.rows.map((r, i) => r.L.nome || 'Edital ' + (i+1)),
      datasets:[
        {type:'bar', label:'Acumulado até o edital anterior', data:R.rows.map(r => r.acum - r.rec), backgroundColor:'rgba(91,127,255,.35)', stack:'a', borderRadius:4},
        {type:'bar', label:'Receita deste edital', data:R.rows.map(r => r.rec), backgroundColor:'#5b7fff', stack:'a', borderRadius:4},
        {type:'line', label:'Custo total', data:R.rows.map(r => r.custo), borderColor:'#ff6b7a', borderDash:[6,4], pointRadius:3, pointBackgroundColor:'#ff6b7a', tension:0},
      ]},
    options:{maintainAspectRatio:false, plugins:{legend:{position:'bottom'}, tooltip:{callbacks:{label:c => `${c.dataset.label}: ${BRL(c.raw)}`}}},
      scales:{x:{stacked:true}, y:{stacked:true, ticks:{callback:v => BRL(v)}}}}
  });

  // mês a mês
  const M = mensal(R), L = M.lin;
  destroyChart('chart-prec-mes');
  new Chart(el('#chart-prec-mes'), {
    data:{labels:L.map(x => mesNome(x.m)),
      datasets:[
        {type:'bar', label:'Entradas', data:L.map(x => x.e), backgroundColor:'#00d9b5', borderRadius:4},
        {type:'bar', label:'Custos', data:L.map(x => -x.c), backgroundColor:'#ff6b7a', borderRadius:4},
        {type:'line', label:'Saldo acumulado', data:L.map(x => x.ac), borderColor:'#f5c451', backgroundColor:'#f5c451', pointRadius:3, tension:.25},
      ]},
    options:{maintainAspectRatio:false, plugins:{legend:{position:'bottom'}, tooltip:{callbacks:{label:c => `${c.dataset.label}: ${BRL(Math.abs(c.raw))}`}}},
      scales:{y:{ticks:{callback:v => BRL(v)}}}}
  });
  el('#prec-mes tbody').innerHTML = L.map(x => `<tr><td>${mesNome(x.m)}</td><td class="num mono">${x.e ? BRL(x.e) : '–'}</td><td class="num mono">${x.c ? BRL(x.c) : '–'}</td><td class="num mono ${x.s < 0 ? 'neg' : ''}">${BRL(x.s)}</td><td class="num mono ${x.ac < 0 ? 'neg' : ''}"><b>${BRL(x.ac)}</b></td></tr>`).join('')
    || '<tr><td colspan="5" class="muted">Defina as datas dos editais e os meses das parcelas.</td></tr>';
  const pior = L.reduce((a, x) => x.ac < a.ac ? x : a, {ac:0, m:''});
  const av = [];
  av.push(pior.m ? `Pior momento do caixa: <b class="neg">${BRL(pior.ac)}</b> em ${mesNome(pior.m)}.` : 'O saldo projetado não fica negativo em nenhum mês.');
  if(Math.round(M.pctT) !== 100) av.push(`<span class="neg">As parcelas somam ${M.pctT.toLocaleString('pt-BR')}% do custo dos estandes: ajuste para 100%.</span>`);
  if(M.semData) av.push(`<span class="neg">${BRL(M.semData)} de vendas em editais sem data.</span>`);
  if(M.semMes) av.push(`<span class="neg">${BRL(M.semMes)} de custos sem mês.</span>`);
  el('#prec-mes-nota').innerHTML = av.join(' ');
  salvarLocal();
  comparar();
}

// ---------- barra de cenários ----------
function montarBarra(){
  const C = cenariosSalvos(), sel = el('#cen-sel'); if(!sel) return;
  const opts = C.map(c => `<option value="${esc(c.nome)}">${c.escolhido ? '★ ' : ''}${esc(c.nome)}${c.autor ? ' · ' + esc(c.autor.split('@')[0]) : ''}</option>`);
  if(!P.cen) opts.push(`<option value="">${esc(P.nome || 'Cenário novo')} (não salvo)</option>`);
  sel.innerHTML = opts.join(''); sel.value = P.cen || '';
  const nm = el('#cen-nome'); if(document.activeElement !== nm) nm.value = P.nome;
  const info = [];
  if(P.autor) info.push('Criado por ' + esc(P.autor));
  if(P.atualizado) info.push('salvo em ' + esc(P.atualizado));
  el('#cen-info').innerHTML = (P.escolhido && P.cen ? '<span class="cen-star">★ Cenário escolhido</span> ' : '') + info.join(' · ');
  const be = el('#cen-escolher'); be.style.display = P.cen && !P.escolhido ? '' : 'none';
  el('#cen-del').textContent = P.cen ? 'Excluir' : 'Descartar cenário novo';
  el('#cen-del').style.display = P.fonte === 'exemplo' ? 'none' : '';
  el('#prec-salvar').textContent = P.cen ? 'Salvar cenário' : 'Salvar cenário novo';
  const n = C.length + (P.cen ? 0 : 1);
  el('#cen-cmp').textContent = `Comparar cenários (${n}) →`;
}
function msgCen(h){ const m = el('#cen-msg'); if(m){ m.innerHTML = h; clearTimeout(msgCen.t); msgCen.t = setTimeout(() => { m.innerHTML = ''; }, 7000); } }
function nomeLivre(base){ const C = cenariosSalvos().map(c => c.nome); let n = base, i = 2; while(C.includes(n)) n = base + ' ' + i++; return n; }
function abrirCenario(nome){
  if(P.cen === nome){ ativar('precificacao'); return true; }
  if(sujo()){ msgCen('<span class="neg">Este cenário tem alterações não salvas. Salve, use Duplicar ou descarte antes de abrir outro.</span>'); montarBarra(); ativar('precificacao'); return false; }
  const c = cenariosSalvos().find(x => x.nome === nome); if(!c) return false;
  P = normalizar(estadoDoCenario(c, P.incluirOutros)); lsSet(LS_CEN, c.nome); tudo(); ativar('precificacao'); return true;
}

// ---------- comparação de cenários ----------
const CORES = ['#5b7fff','#00d9b5','#f5c451','#ff6b7a','#b085f5','#4dc3ff','#ff9f43','#8bd17c'];
const COR_PAC = {bronze:'#cd8a4b', prata:'#b8c2d1', ouro:'#f5c451'};
function listaComparar(){
  // os cenários salvos; o que está aberto entra com as alterações ainda não salvas
  const L = cenariosSalvos().map(c => ({nome:c.nome, autor:c.autor, escolhido:!!c.escolhido, editais:c.editais, rascunho:false}));
  if(P && P.fonte !== 'exemplo'){
    const i = L.findIndex(x => x.nome === P.cen);
    const d = {nome:P.nome || 'Cenário novo', autor:P.autor, escolhido:P.escolhido && !!P.cen, editais:P.editais, rascunho:sujo(), aberto:true, salvo:P.cen};
    if(i >= 0) L[i] = d; else L.push(d);
  }
  return L;
}
function analisar(L){
  const pk = pacotes();
  return L.map(c => { const S = {editais:normalizar({editais:c.editais}).editais, incluirOutros:P.incluirOutros, parcelas:P.parcelas};
    const R = calc(S), M = mensal(R, S); const pior = M.lin.reduce((a, x) => x.ac < a.ac ? x : a, {ac:0, m:''});
    const vendPk = {}, recPk = {}; pk.forEach(p => { vendPk[p.nome] = R.rows.reduce((t, r) => t + r.vend[p.nome], 0); recPk[p.nome] = R.rows.reduce((t, r) => t + r.vend[p.nome]*r.preco[p.nome], 0); });
    const ult = [...S.editais].reverse().find(e => e.fecha);
    return {c, S, R, M, pior, temMes:M.lin.length > 0 && !M.semData, vendPk, recPk, semVender:R.totPl - R.vendT, ult:ult ? ult.fecha : ''}; });
}
// dados para o relatório em PDF (relatorio.js): os cenários marcados na tela de comparação
window.dadosRelatorioCenarios = function(){
  if(!P) return null;
  const oc = ocultos(), L = listaComparar().map((c, i) => ({...c, idx:i})).filter(c => !oc.has(c.nome));
  return {X:analisar(L), pk:pacotes(), incluirOutros:P.incluirOutros, parcelas:P.parcelas, outros:calc().outros,
    fmt:{BRL, pctTxt, mesNome, diaMes, pacClass, esc}};
};
function ocultos(){ try{ return new Set(JSON.parse(lsGet(LS_OCULTOS) || '[]')); }catch(_){ return new Set(); } }
function comparar(){
  const box = el('#cmp-conteudo'); if(!box) return;
  const todos = listaComparar(), oc = ocultos();
  el('#cmp-outros').checked = P.incluirOutros;
  el('#cmp-chips').innerHTML = todos.map((c, i) => `<label class="cmp-chip"><input type="checkbox" data-n="${esc(c.nome)}" ${oc.has(c.nome) ? '' : 'checked'}><span class="cmp-cor" style="background:${CORES[i % CORES.length]}"></span>${c.escolhido ? '★ ' : ''}${esc(c.nome)}${c.rascunho ? ' <small class="warn-txt">(não salvo)</small>' : ''}</label>`).join('');
  const L = todos.map((c, i) => ({...c, cor:CORES[i % CORES.length]})).filter(c => !oc.has(c.nome));
  if(!todos.length){ box.innerHTML = '<p class="muted">Ainda não há cenários salvos. Monte um em <a href="#precificacao" onclick="ativar(\'precificacao\');return false;">Simular editais</a>.</p>'; return; }
  if(!L.length){ box.innerHTML = '<p class="muted">Marque pelo menos um cenário acima.</p>'; return; }
  const pk = pacotes(), X = analisar(L);
  const esc0 = X.find(x => x.c.escolhido);
  // linhas da tabela: [rótulo, valor numérico p/ destacar, texto, melhor ('max'|'min'|null), nota]
  const linhas = [
    ['Criado por', null, x => x.c.autor ? `<span class="cmp-autor" title="${esc(x.c.autor)}">${esc(x.c.autor.split('@')[0])}</span>` : '<span class="muted">–</span>'],
    ['Editais', null, x => String(x.S.editais.length)],
    ['Receita projetada', x => x.R.rec, x => BRL(x.R.rec), 'max'],
    ['Custo total', null, x => BRL(x.R.custo)],
    ['Resultado', x => x.R.sobra, x => `<b class="${x.R.sobra >= 0 ? 'ok-txt' : 'neg'}">${BRL(x.R.sobra)}</b>` + (esc0 && x !== esc0 ? `<br><small class="muted">${x.R.sobra - esc0.R.sobra >= 0 ? '+' : '−'}${BRL(Math.abs(x.R.sobra - esc0.R.sobra))} vs. escolhido</small>` : ''), 'max', true],
    ['Resultado sobre a receita', x => x.R.rec ? x.R.sobra/x.R.rec : null, x => x.R.rec ? pctTxt(x.R.sobra, x.R.rec) : '–', 'max'],
    ['Estandes vendidos', x => x.R.vendT, x => `${x.R.vendT} de ${x.R.totPl}`, 'max'],
    ['Estandes sem vender', x => x.semVender, x => String(x.semVender), 'min'],
    ['Margem média por estande', x => x.R.vendT ? x.R.sobra/x.R.vendT : null, x => x.R.vendT ? BRL(x.R.sobra/x.R.vendT) : '–', 'max'],
    ...pk.map(p => [`Preço médio ${p.nome}`, null, x => x.vendPk[p.nome] ? `${BRL(x.recPk[p.nome]/x.vendPk[p.nome])}<br><small class="muted">${x.vendPk[p.nome]} vendidos · tabela ${BRL(p.preco_tabela)}</small>` : '–']),
    ['Receita no 1º edital', x => x.R.rec && x.R.rows.length ? x.R.rows[0].rec/x.R.rec : null, x => x.R.rows.length ? `${BRL(x.R.rows[0].rec)}<br><small class="muted">${pctTxt(x.R.rows[0].rec, x.R.rec)} do total</small>` : '–', 'max'],
    ['Custo coberto no', x => x.R.cobre >= 0 ? -x.R.cobre : null, x => x.R.cobre >= 0 ? esc(x.R.rows[x.R.cobre].L.nome || ((x.R.cobre+1) + 'º edital')) : '<span class="neg">Não cobre</span>', 'max'],
    ['Pior momento do caixa', x => x.temMes ? x.pior.ac : null, x => !x.temMes ? '<span class="muted">Falta pôr as datas dos editais</span>' : x.pior.m ? `<span class="neg">${BRL(x.pior.ac)}</span><br><small class="muted">em ${mesNome(x.pior.m)}</small>` : '<span class="ok-txt">Nunca negativo</span>', 'max'],
    ['Último edital fecha em', null, x => x.ult ? diaMes(x.ult) + '/' + x.ult.slice(2, 4) : '–'],
  ];
  const melhor = (f, dir) => { if(!f || !dir || X.length < 2) return null; const v = X.map(f).filter(v => v != null); if(v.length < 2) return null;
    const b = dir === 'max' ? Math.max(...v) : Math.min(...v); return v.every(x => x === b) ? null : b; };
  const cab = X.map(x => `<th class="num cmp-col"><div class="cmp-h">
    <div class="cmp-h-nome"><span class="cmp-cor" style="background:${x.c.cor}"></span>${x.c.escolhido ? '<span class="cen-star">★</span>' : ''}<span>${esc(x.c.nome)}</span></div>
    <div class="cmp-h-sub">${x.c.rascunho ? '<span class="cmp-tag warn">não salvo</span>' : ''}${x.c.aberto ? '<span class="cmp-tag">aberto no simulador</span>' : `<button type="button" class="btn-sm cmp-abrir" data-abrir="${esc(x.c.nome)}">Abrir</button>`}</div></div></th>`).join('');
  const corpo = linhas.map(([rot, f, txt, dir, forte]) => { const b = melhor(f, dir);
    return `<tr class="${forte ? 'cmp-forte' : ''}"><th scope="row">${rot}</th>${X.map(x => { const v = f ? f(x) : null;
      return `<td class="num mono ${b != null && v === b ? 'cmp-melhor' : ''}">${txt(x)}</td>`; }).join('')}</tr>`; }).join('');
  const top = X.length > 1 ? [...X].sort((a, b) => b.R.sobra - a.R.sobra)[0] : null;
  box.innerHTML = `${top ? `<div class="sim-explica" style="margin-bottom:14px">Maior resultado: <b>${esc(top.c.nome)}</b> (${BRL(top.R.sobra)})${esc0 && top !== esc0 ? `, ${BRL(top.R.sobra - esc0.R.sobra)} a mais que o cenário escolhido (${esc(esc0.c.nome)})` : esc0 && top === esc0 ? ', que é o cenário escolhido' : ''}. Em verde, o melhor valor de cada linha.</div>` : ''}
    <div class="panel cmp-panel"><div class="tbl-wrap cmp-wrap"><table class="tbl-auto cmp-tbl"><thead><tr><th></th>${cab}</tr></thead><tbody>${corpo}</tbody></table></div></div>
    <div class="grid two" style="margin-top:16px">
      <div class="panel"><h3>Receita acumulada, edital a edital</h3><div class="chart-wrap"><canvas id="chart-cmp-acum"></canvas></div><p class="cover-note">A linha tracejada é o custo total de cada cenário. Quando a receita passa dela, o custo está coberto.</p></div>
      <div class="panel"><h3>Estandes vendidos por pacote</h3><div class="chart-wrap"><canvas id="chart-cmp-pac"></canvas></div></div>
    </div>`;
  const nMax = Math.max(...X.map(x => x.R.rows.length));
  destroyChart('chart-cmp-acum');
  new Chart(el('#chart-cmp-acum'), {type:'line',
    data:{labels:Array.from({length:nMax}, (_, i) => (i+1) + 'º edital'), datasets:[
      ...X.map(x => ({label:x.c.nome, data:Array.from({length:nMax}, (_, i) => x.R.rows[i] ? x.R.rows[i].acum : null), borderColor:x.c.cor, backgroundColor:x.c.cor, pointRadius:4, tension:.2})),
      ...X.map(x => ({label:'Custo · ' + x.c.nome, data:Array(nMax).fill(x.R.custo), borderColor:x.c.cor, borderDash:[5,5], borderWidth:1.5, pointRadius:0}))]},
    options:{maintainAspectRatio:false, plugins:{legend:{position:'bottom', labels:{usePointStyle:true, boxWidth:8, filter:i => !i.text.startsWith('Custo · ')}},
      tooltip:{callbacks:{label:c => `${c.dataset.label}: ${BRL(c.raw)}`}}}, scales:{y:{ticks:{callback:v => BRL(v)}}}}});
  destroyChart('chart-cmp-pac');
  new Chart(el('#chart-cmp-pac'), {type:'bar',
    data:{labels:X.map(x => x.c.nome), datasets:pk.map(p => ({label:p.nome, data:X.map(x => x.vendPk[p.nome]), backgroundColor:COR_PAC[pacClass(p.nome)] || '#5b7fff', stack:'v', borderRadius:4}))},
    options:{maintainAspectRatio:false, plugins:{legend:{position:'bottom', labels:{usePointStyle:true, boxWidth:8}}}, scales:{x:{stacked:true, grid:{display:false}}, y:{stacked:true, beginAtZero:true, ticks:{precision:0}}}}});
}

// ---------- eventos ----------
function marcarSujo(){ if(P.fonte === 'planilha') P.fonte = 'local'; else if(P.fonte === 'exemplo') P.fonte = 'novo'; }
function ligar(){
  const ed = el('#prec-editais');
  ed.addEventListener('input', e => {
    const t = e.target, c = t.closest('.ed-card'); if(!c || !t.dataset.f) return;
    const L = P.editais[+c.dataset.i], f = t.dataset.f, tr = t.closest('tr');
    if(tr){ const v = L.pk[tr.dataset.k]; v[f] = f === 'reaj' ? Math.round(num(t.value)) : Math.max(0, Math.round(num(t.value))); }
    else L[f] = t.value;
    marcarSujo();
    atualizar();
  });
  ed.addEventListener('click', e => {
    const b = e.target.closest('button'); if(!b) return;
    if(b.dataset.act === 'add'){ const u = P.editais[P.editais.length-1];
      P.editais.push({nome:(P.editais.length+1) + 'º edital', abre:'', fecha:'', pk:Object.fromEntries(pacotes().map(p => [p.nome, {lib:0, vende:0, reaj:u ? u.pk[p.nome].reaj : 0}]))});
      marcarSujo(); tudo(); return; }
    const c = b.closest('.ed-card'); if(!c) return; const i = +c.dataset.i;
    if(b.dataset.act === 'rm'){
      if(!b.dataset.ok){ b.dataset.ok = 1; b.textContent = 'Confirmar remoção'; setTimeout(() => { if(b.isConnected){ delete b.dataset.ok; b.textContent = 'Remover'; } }, 4000); return; }
      P.editais.splice(i, 1); marcarSujo(); tudo(); return; }
    if(b.dataset.act === 'pct'){ const pc = Math.min(100, Math.max(0, num(el('#ed-pc-' + i).value, 80))); const r = calc().rows[i];
      pacotes().forEach(p => { P.editais[i].pk[p.nome].vende = Math.round(r.disp[p.nome]*pc/100); });
      marcarSujo(); tudo(); }
  });
  el('#prec-outros').addEventListener('change', e => { P.incluirOutros = e.target.checked; atualizar(); });
  el('#cmp-outros').addEventListener('change', e => { P.incluirOutros = e.target.checked; atualizar(); });
  const confirmar = (b, txt, ok) => { if(!b.dataset.ok){ b.dataset.ok = 1; b.dataset.txt = b.textContent; b.textContent = txt;
      setTimeout(() => { if(b.dataset.ok){ delete b.dataset.ok; b.textContent = b.dataset.txt; } }, 4000); return; }
    delete b.dataset.ok; b.textContent = b.dataset.txt; ok(); };
  const voltarAoSalvo = () => { const C = cenariosSalvos();
    P = normalizar(estadoDoCenario(C.find(c => c.nome === P.cen) || cenarioEscolhido(), P.incluirOutros)); if(P.cen) lsSet(LS_CEN, P.cen); tudo(); };
  el('#prec-reset').addEventListener('click', e => confirmar(e.currentTarget, 'Confirmar: descartar alterações', voltarAoSalvo));
  const gravar = async (op, ok) => { const m = el('#cen-msg'); m.textContent = 'Salvando…';
    els('#cen-bar button, #prec-salvar').forEach(b => b.disabled = true);
    try{ await salvarDado(op); ativar('precificacao'); msgCen(`<span class="ok-txt">${ok}</span>`); return true; }
    catch(err){ msgCen(`<span class="neg">${esc(err.message)}</span>`); return false; }
    finally { els('#cen-bar button, #prec-salvar').forEach(b => b.disabled = false); } };
  el('#prec-salvar').addEventListener('click', async () => {
    const nome = (P.nome || '').trim();
    if(!nome){ msgCen('<span class="neg">Dê um nome ao cenário antes de salvar.</span>'); el('#cen-nome').focus(); return; }
    if(nome !== P.cen && cenariosSalvos().some(c => c.nome === nome)){ msgCen(`<span class="neg">Já existe um cenário chamado “${esc(nome)}”. Escolha outro nome.</span>`); el('#cen-nome').focus(); return; }
    if(!P.editais.length){ msgCen('<span class="neg">O cenário precisa de pelo menos um edital.</span>'); return; }
    const semNome = P.editais.findIndex(e => !e.nome.trim());
    if(semNome >= 0){ msgCen(`<span class="neg">Dê um nome ao ${semNome + 1}º edital antes de salvar.</span>`); return; }
    const nomes = P.editais.map(e => e.nome.trim()); if(new Set(nomes).size !== nomes.length){ msgCen('<span class="neg">Dois editais estão com o mesmo nome. Use nomes diferentes.</span>'); return; }
    const d = new Date(), z = n => String(n).padStart(2, '0');
    const c = {nome, autor:P.autor || usuarioAtual(), escolhido:P.escolhido || !cenariosSalvos().some(x => x.nome !== P.cen),
      atualizado:`${z(d.getDate())}/${z(d.getMonth()+1)}/${d.getFullYear()} ${z(d.getHours())}:${z(d.getMinutes())}`,
      editais:clone(P.editais.map(e => ({...e, nome:e.nome.trim()})))};
    const antes = lsGet(LS_CEN); lsSet(LS_CEN, nome);
    if(!await gravar({t:'cenario_salvar', cenario:c, nomeAntigo:P.cen}, `Cenário “${esc(nome)}” salvo.`)) lsSet(LS_CEN, antes || '');
  });
  el('#cen-sel').addEventListener('change', e => { if(!abrirCenario(e.target.value)) e.target.value = P.cen || ''; });
  el('#cen-nome').addEventListener('input', e => { P.nome = e.target.value; marcarSujo(); atualizar(); });
  el('#cen-novo').addEventListener('click', () => {
    if(sujo()){ msgCen('<span class="neg">Este cenário tem alterações não salvas. Salve, use Duplicar ou descarte antes de criar outro.</span>'); return; }
    P = normalizar({cen:null, nome:nomeLivre('Cenário ' + (cenariosSalvos().length + 1)), autor:usuarioAtual(), escolhido:false, editais:exemplo(), incluirOutros:P.incluirOutros, fonte:'novo'});
    tudo(); el('#cen-nome').select(); msgCen('Cenário novo criado. Preencha os editais e clique em <b>Salvar cenário novo</b>.'); });
  el('#cen-dup').addEventListener('click', () => {
    const tinha = sujo() && P.cen, orig = P.nome;
    P = normalizar({cen:null, nome:nomeLivre('Cópia de ' + (orig || 'cenário')), autor:usuarioAtual(), escolhido:false, editais:clone(P.editais), incluirOutros:P.incluirOutros, fonte:'novo'});
    tudo(); el('#cen-nome').select();
    msgCen(tinha ? `Cópia criada com as suas alterações. “${esc(orig)}” continua como estava salvo.` : 'Cópia criada. Mude o que quiser e clique em <b>Salvar cenário novo</b>.'); });
  el('#cen-del').addEventListener('click', e => {
    if(!P.cen){ voltarAoSalvo(); msgCen('Cenário novo descartado.'); return; }
    const nome = P.cen;
    confirmar(e.currentTarget, `Confirmar: excluir “${nome}”`, async () => {
      const resto = cenariosSalvos().filter(c => c.nome !== nome); const prox = resto.find(c => c.escolhido) || resto[0];
      lsSet(LS_CEN, prox ? prox.nome : '');
      if(!await gravar({t:'cenario_excluir', nome}, `Cenário “${esc(nome)}” excluído.`)) return;
      if(P.cen === nome){ P = normalizar(estadoDoCenario(prox, P.incluirOutros)); tudo(); }
      if(prox && !resto.some(c => c.escolhido)) await gravar({t:'cenario_escolher', nome:prox.nome}, `Cenário “${esc(nome)}” excluído. “${esc(prox.nome)}” agora é o escolhido.`);
    }); });
  el('#cen-escolher').addEventListener('click', async () => {
    if(sujo()){ msgCen('<span class="neg">Salve as alterações antes de marcar este cenário como escolhido.</span>'); return; }
    await gravar({t:'cenario_escolher', nome:P.cen}, `“${esc(P.cen)}” agora é o cenário escolhido.`); });
  el('#cmp-chips').addEventListener('change', e => { const n = e.target.dataset.n; if(n == null) return;
    const o = ocultos(); if(e.target.checked) o.delete(n); else o.add(n); lsSet(LS_OCULTOS, JSON.stringify([...o])); comparar(); });
  el('#cmp-conteudo').addEventListener('click', e => { const b = e.target.closest('[data-abrir]'); if(b) abrirCenario(b.dataset.abrir); });
}

let ligado = false;
window.initPrecificacao = function(){
  if(!DATA || !DATA.parametros) return;
  SIG = JSON.stringify({c:cenariosSalvos(), p:pacotes().map(p => p.nome)});
  let st = null;
  try{ const raw = JSON.parse(lsGet(LS_KEY) || 'null'); if(raw && raw.sig === SIG && raw.estado && raw.estado.fonte) st = raw.estado; }catch(_){}
  if(st && st.cen && !cenariosSalvos().some(c => c.nome === st.cen)) st = null;
  P = normalizar(st || estadoDaPlanilha());
  // dados de um cenário salvo (escolhido, autor, data) sempre vêm da planilha
  const cs = P.cen && cenariosSalvos().find(c => c.nome === P.cen);
  if(cs){ P.escolhido = !!cs.escolhido; P.autor = cs.autor || P.autor; P.atualizado = cs.atualizado || ''; }
  if(!ligado){ ligar(); ligado = true; }
  tudo();
};
})();

// ===== RELATÓRIO EM PDF (relatorio.js) =====
// ============================================================
// RELATÓRIO EM PDF — comparação dos cenários de editais.
// Monta um documento A4 deitado (fundo branco, pronto para imprimir)
// com os cenários marcados na tela "Comparar cenários" e abre a janela
// de impressão do navegador, onde se escolhe "Salvar como PDF".
// ============================================================
(function(){
const CORES = ['#3d63f0','#00a88c','#e0a400','#e5485a','#8a5cf0','#1aa3d9','#f07f1a','#5aa04a'];
const COR_PAC = {bronze:'#c07a3c', prata:'#8f9bb0', ouro:'#e0b020'};
const TXT = '#1d2433', MUTED = '#6b7489', GRID = '#e8ebf2';

// gráfico Chart.js desenhado fora da tela e devolvido como imagem
function grafico(cfg, w, h){
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  cfg.options = Object.assign({responsive:false, maintainAspectRatio:false, animation:false, devicePixelRatio:2.5}, cfg.options || {});
  const ch = new Chart(cv.getContext('2d'), cfg);
  const url = ch.toBase64Image('image/png'); ch.destroy(); return url;
}
const fonte = {family:"'Inter','Segoe UI',Arial,sans-serif", size:11};
const legenda = {position:'bottom', labels:{color:TXT, usePointStyle:true, pointStyle:'circle', boxWidth:7, boxHeight:7, padding:12, font:fonte}};
const eixo = (extra = {}) => { const e = Object.assign({ticks:{color:MUTED, font:fonte}, grid:{color:GRID}, border:{color:GRID}}, extra);
  e.ticks = Object.assign({maxRotation:0, autoSkipPadding:10}, e.ticks); return e; };

window.gerarHtmlRelatorio = function(){
  const D = window.dadosRelatorioCenarios && window.dadosRelatorioCenarios();
  if(!D || !D.X.length) return null;
  const {X, pk} = D, {BRL, pctTxt, mesNome, diaMes, pacClass, esc} = D.fmt;
  X.forEach(x => { x.cor = CORES[(x.c.idx ?? 0) % CORES.length]; });
  const esc0 = X.find(x => x.c.escolhido);
  const top = [...X].sort((a, b) => b.R.sobra - a.R.sobra)[0];
  const nomeEd = (r, i) => r.L.nome || (i + 1) + 'º edital';
  const agora = new Date(), z = n => String(n).padStart(2, '0');
  const quando = `${z(agora.getDate())}/${z(agora.getMonth()+1)}/${agora.getFullYear()} ${z(agora.getHours())}:${z(agora.getMinutes())}`;
  const quem = (window.usuarioAtual && window.usuarioAtual()) || '';
  const dt = s => s ? diaMes(s) + '/' + s.slice(2, 4) : '';
  Chart.defaults.color = TXT;
  try {

  // ---------- gráficos ----------
  const gResultado = grafico({type:'bar',
    data:{labels:X.map(x => (x.c.escolhido ? '★ ' : '') + x.c.nome), datasets:[{data:X.map(x => x.R.sobra), backgroundColor:X.map(x => x.cor), borderRadius:4, barThickness:Math.min(26, 160 / X.length)}]},
    options:{indexAxis:'y', plugins:{legend:{display:false}, title:{display:false}},
      scales:{x:eixo({beginAtZero:true, ticks:{color:MUTED, font:fonte, maxTicksLimit:6, callback:v => BRL(v)}}), y:eixo({grid:{display:false}, ticks:{color:TXT, font:{...fonte, size:11.5, weight:'600'}}})}}}, 470, 230);
  const nMax = Math.max(...X.map(x => x.R.rows.length));
  const gAcum = grafico({type:'line',
    data:{labels:Array.from({length:nMax}, (_, i) => (i+1) + 'º edital'), datasets:[
      ...X.map(x => ({label:x.c.nome, data:Array.from({length:nMax}, (_, i) => x.R.rows[i] ? x.R.rows[i].acum : null), borderColor:x.cor, backgroundColor:x.cor, pointRadius:3.5, borderWidth:2.2, tension:.2})),
      ...X.map(x => ({label:'custo', data:Array(nMax).fill(x.R.custo), borderColor:x.cor, borderDash:[5,4], borderWidth:1.2, pointRadius:0}))]},
    options:{plugins:{legend:{...legenda, labels:{...legenda.labels, filter:i => i.text !== 'custo'}}},
      scales:{x:eixo({grid:{display:false}}), y:eixo({ticks:{color:MUTED, font:fonte, callback:v => BRL(v)}})}}}, 470, 230);
  const gPacotes = grafico({type:'bar',
    data:{labels:X.map(x => x.c.nome), datasets:pk.map(p => ({label:p.nome, data:X.map(x => x.vendPk[p.nome]), backgroundColor:COR_PAC[pacClass(p.nome)] || '#3d63f0', stack:'v', borderRadius:3, maxBarThickness:46}))},
    options:{plugins:{legend:legenda}, scales:{x:eixo({stacked:true, grid:{display:false}}), y:eixo({stacked:true, beginAtZero:true, ticks:{color:MUTED, font:fonte, precision:0}})}}}, 470, 215);
  const gPreco = grafico({type:'bar',
    data:{labels:pk.map(p => p.nome), datasets:[
      ...X.map(x => ({label:x.c.nome, data:pk.map(p => x.vendPk[p.nome] ? x.recPk[p.nome]/x.vendPk[p.nome] : null), backgroundColor:x.cor, borderRadius:3, maxBarThickness:28})),
      {type:'line', label:'Preço de tabela', data:pk.map(p => p.preco_tabela), borderColor:TXT, backgroundColor:TXT, borderDash:[4,4], borderWidth:1.2, pointStyle:'line', pointRadius:9, showLine:false}]},
    options:{plugins:{legend:legenda}, scales:{x:eixo({grid:{display:false}}), y:eixo({beginAtZero:true, ticks:{color:MUTED, font:fonte, callback:v => BRL(v)}})}}}, 470, 215);

  // ---------- página 1: resumo ----------
  const card = x => `<div class="card ${x.c.escolhido ? 'esc' : ''}" style="--c:${x.cor}">
    <div class="card-nome">${esc(x.c.nome)}</div>
    <div class="card-tags">${x.c.escolhido ? '<span class="tag esc">★ Escolhido</span>' : ''}${x.c.rascunho ? '<span class="tag warn">Não salvo</span>' : ''}${x === top && X.length > 1 ? '<span class="tag top">Maior resultado</span>' : ''}</div>
    <div class="card-rot">Resultado</div><div class="card-val ${x.R.sobra >= 0 ? 'pos' : 'neg'}">${BRL(x.R.sobra)}</div>
    <table class="mini"><tr><td>Receita</td><td>${BRL(x.R.rec)}</td></tr><tr><td>Custo</td><td>${BRL(x.R.custo)}</td></tr>
      <tr><td>Vendidos</td><td>${x.R.vendT} de ${x.R.totPl}</td></tr><tr><td>Margem média</td><td>${x.R.vendT ? BRL(x.R.sobra/x.R.vendT) : '–'}</td></tr>
      <tr><td>Editais</td><td>${x.S.editais.length}</td></tr></table></div>`;
  const destaque = X.length > 1
    ? `Maior resultado: <b>${esc(top.c.nome)}</b>, ${BRL(top.R.sobra)}.` + (esc0 ? (top === esc0 ? ' É o cenário escolhido.' : ` O escolhido (<b>${esc(esc0.c.nome)}</b>) fica ${BRL(top.R.sobra - esc0.R.sobra)} abaixo.`) : ' Nenhum cenário está marcado como escolhido.')
    : `Cenário <b>${esc(X[0].c.nome)}</b>: resultado de ${BRL(X[0].R.sobra)} com ${X[0].R.vendT} de ${X[0].R.totPl} estandes vendidos.`;
  const notas = [];
  if(X.some(x => x.c.rascunho)) notas.push('Inclui alterações ainda não salvas na planilha.');
  notas.push(!D.incluirOutros ? 'O custo considera só o custo dos estandes vendidos (sem os outros gastos do evento).' : D.outros ? `O custo inclui o custo dos estandes vendidos e os outros gastos do evento (${BRL(D.outros)}).` : 'O custo considera o custo dos estandes vendidos. Ainda não há outros gastos do evento lançados.');

  const pags = [];
  pags.push(`<div class="pg">
    <div class="destaque">${destaque}</div>
    <div class="cards c${Math.min(X.length, 4)}">${X.map(card).join('')}</div>
    <div class="row2">
      <div class="box"><h3>Resultado de cada cenário</h3><img src="${gResultado}"></div>
      <div class="box"><h3>Receita acumulada, edital a edital</h3><img src="${gAcum}"><p class="nota">Linha tracejada: custo total do cenário. Quando a receita passa dela, o custo está coberto.</p></div>
    </div>
    <p class="nota">${notas.join(' ')}</p></div>`);

  // ---------- página 2: comparação detalhada ----------
  const linhas = [
    ['Receita projetada', x => x.R.rec, x => BRL(x.R.rec), 'max'],
    ['Custo total', null, x => BRL(x.R.custo)],
    ['Resultado', x => x.R.sobra, x => `<b>${BRL(x.R.sobra)}</b>`, 'max', true],
    ['Resultado sobre a receita', x => x.R.rec ? x.R.sobra/x.R.rec : null, x => x.R.rec ? pctTxt(x.R.sobra, x.R.rec) : '–', 'max'],
    ['Estandes vendidos', x => x.R.vendT, x => `${x.R.vendT} de ${x.R.totPl}`, 'max'],
    ['Margem média por estande', x => x.R.vendT ? x.R.sobra/x.R.vendT : null, x => x.R.vendT ? BRL(x.R.sobra/x.R.vendT) : '–', 'max'],
    ...pk.map(p => [`Preço médio ${p.nome}`, null, x => x.vendPk[p.nome] ? `${BRL(x.recPk[p.nome]/x.vendPk[p.nome])} <span class="m">(${x.vendPk[p.nome]})</span>` : '–']),
    ['Receita no 1º edital', x => x.R.rec && x.R.rows.length ? x.R.rows[0].rec/x.R.rec : null, x => x.R.rows.length ? `${BRL(x.R.rows[0].rec)} <span class="m">${pctTxt(x.R.rows[0].rec, x.R.rec)}</span>` : '–', 'max'],
    ['Custo coberto no', x => x.R.cobre >= 0 ? -x.R.cobre : null, x => x.R.cobre >= 0 ? esc(nomeEd(x.R.rows[x.R.cobre], x.R.cobre)) : 'Não cobre', 'max'],
    ['Pior momento do caixa', x => x.temMes ? x.pior.ac : null, x => !x.temMes ? '<span class="m">sem datas</span>' : x.pior.m ? `${BRL(x.pior.ac)} <span class="m">${mesNome(x.pior.m)}</span>` : 'nunca negativo', 'max'],
  ];
  const melhor = (f, dir) => { if(!f || !dir || X.length < 2) return null; const v = X.map(f).filter(v => v != null); if(v.length < 2) return null;
    const b = dir === 'max' ? Math.max(...v) : Math.min(...v); return v.every(q => q === b) ? null : b; };
  const tab = `<table class="cmp"><thead><tr><th></th>${X.map(x => `<th><span class="dot" style="background:${x.cor}"></span>${x.c.escolhido ? '★ ' : ''}${esc(x.c.nome)}</th>`).join('')}</tr></thead>
    <tbody>${linhas.map(([rot, f, txt, dir, forte]) => { const b = melhor(f, dir);
      return `<tr class="${forte ? 'forte' : ''}"><td class="rot">${rot}</td>${X.map(x => { const v = f ? f(x) : null; return `<td class="${b != null && v === b ? 'best' : ''}">${txt(x)}</td>`; }).join('')}</tr>`; }).join('')}</tbody></table>`;
  pags.push(`<div class="pg"><h2>Comparação detalhada</h2>
    ${tab}<p class="nota" style="margin:4px 0 10px">Em verde, o melhor valor de cada linha. Entre parênteses, quantos estandes de cada pacote são vendidos.</p>
    <div class="row2">
      <div class="box"><h3>Estandes vendidos por pacote</h3><img src="${gPacotes}"></div>
      <div class="box"><h3>Preço médio de venda por pacote</h3><img src="${gPreco}"><p class="nota">O traço marca o preço de tabela.</p></div>
    </div></div>`);

  // ---------- uma página por cenário ----------
  X.forEach(x => {
    const R = x.R, n = R.rows.length;
    const gEst = grafico({type:'bar',
      data:{labels:R.rows.map(nomeEd), datasets:[
        {label:'Vendidos', data:R.rows.map(r => r.vendT), backgroundColor:x.cor, stack:'e', borderRadius:3, maxBarThickness:52},
        {label:'Não vendidos (passam pro próximo)', data:R.rows.map(r => r.dispT - r.vendT), backgroundColor:'#f3c37a', stack:'e', borderRadius:3, maxBarThickness:52}]},
      options:{plugins:{legend:legenda}, scales:{x:eixo({stacked:true, grid:{display:false}}), y:eixo({stacked:true, beginAtZero:true, ticks:{color:MUTED, font:fonte, precision:0}})}}}, x.temMes ? 310 : 470, 255);
    const gRec = grafico({
      data:{labels:R.rows.map(nomeEd), datasets:[
        {type:'bar', label:'Receita do edital', data:R.rows.map(r => r.rec), backgroundColor:x.cor, borderRadius:3, maxBarThickness:52},
        {type:'line', label:'Receita acumulada', data:R.rows.map(r => r.acum), borderColor:TXT, backgroundColor:TXT, pointRadius:3, borderWidth:1.8},
        {type:'line', label:'Custo total', data:R.rows.map(r => r.custo), borderColor:'#e5485a', borderDash:[5,4], pointRadius:0, borderWidth:1.5}]},
      options:{plugins:{legend:legenda}, scales:{x:eixo({grid:{display:false}}), y:eixo({beginAtZero:true, ticks:{color:MUTED, font:fonte, callback:v => BRL(v)}})}}}, x.temMes ? 310 : 470, 255);
    let gMes = '';
    if(x.temMes){ const L = x.M.lin;
      gMes = grafico({data:{labels:L.map(q => mesNome(q.m)), datasets:[
        {type:'bar', label:'Entradas', data:L.map(q => q.e), backgroundColor:'#00a88c', borderRadius:3},
        {type:'bar', label:'Custos', data:L.map(q => -q.c), backgroundColor:'#e5485a', borderRadius:3},
        {type:'line', label:'Saldo acumulado', data:L.map(q => q.ac), borderColor:'#c99400', backgroundColor:'#c99400', pointRadius:2.5, borderWidth:1.8}]},
        options:{plugins:{legend:legenda}, scales:{x:eixo({grid:{display:false}}), y:eixo({ticks:{color:MUTED, font:fonte, callback:v => BRL(v)}})}}}, 310, 255); }
    const kpis = [['Receita', BRL(R.rec)], ['Custo', BRL(R.custo)], ['Resultado', BRL(R.sobra), R.sobra >= 0 ? 'pos' : 'neg'],
      ['Vendidos', `${R.vendT} de ${R.totPl}`], ['Margem média', R.vendT ? BRL(R.sobra/R.vendT) : '–'],
      ['Custo coberto no', R.cobre >= 0 ? esc(nomeEd(R.rows[R.cobre], R.cobre)) : 'Não cobre']];
    const cabPk = pk.map(p => `<th colspan="2" class="pk"><span class="pill ${pacClass(p.nome)}">${esc(p.nome)}</span></th>`).join('');
    const subPk = pk.map(() => '<th>Libera · vende</th><th>Preço</th>').join('');
    const linhasEd = R.rows.map((r, i) => `<tr><td class="rot">${esc(nomeEd(r, i))}${r.L.abre || r.L.fecha ? `<br><span class="m">${dt(r.L.abre) || '?'} a ${dt(r.L.fecha) || '?'}</span>` : ''}</td>
      ${pk.map(p => { const k = p.nome, v = r.L.pk[k] || {reaj:0}; const ant = r.disp[k] - r.libEf[k];
        return `<td>${r.libEf[k]}${ant ? `<span class="m">+${ant}</span>` : ''} · <b>${r.vend[k]}</b></td><td>${BRL(r.preco[k])}${v.reaj ? `<span class="m"> ${v.reaj > 0 ? '+' : '−'}${BRL(Math.abs(v.reaj))}</span>` : ''}</td>`; }).join('')}
      <td>${BRL(r.rec)}</td><td>${BRL(r.acum)}</td></tr>`).join('');
    const av = [];
    const lista = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1] : a[0];
    const sob = [], falt = [], ext = [];
    pk.forEach(p => { const k = p.nome, falta = R.tot[k] - R.lib[k], extra = R.libPed[k] - R.lib[k];
      if(R.sob[k]) sob.push(`${R.sob[k]} ${k}`); if(falta > 0) falt.push(`${falta} ${k}`); if(extra > 0) ext.push(`${extra} ${k}`); });
    if(sob.length) av.push(`Sobram sem vender: ${lista(sob)}.`);
    if(falt.length) av.push(`Faltam liberar: ${lista(falt)}.`);
    if(ext.length) av.push(`Liberados a mais do que existe (ignorados na conta): ${lista(ext)}.`);
    if(!x.temMes) av.push('Os editais não têm data: o caixa mês a mês não aparece.');
    pags.push(`<div class="pg">
      <div class="cen-tit" style="--c:${x.cor}"><span class="dot big" style="background:${x.cor}"></span><h2>${esc(x.c.nome)}</h2>
        ${x.c.escolhido ? '<span class="tag esc">★ Escolhido</span>' : ''}${x.c.rascunho ? '<span class="tag warn">Não salvo</span>' : ''}
        <span class="m">${x.c.autor ? 'Criado por ' + esc(x.c.autor) : ''}</span></div>
      <div class="kpis">${kpis.map(([a, b, c]) => `<div><span>${a}</span><b class="${c || ''}">${b}</b></div>`).join('')}</div>
      <table class="ed"><thead><tr><th rowspan="2">Edital</th>${cabPk}<th rowspan="2">Receita</th><th rowspan="2">Acumulado</th></tr><tr>${subPk}</tr></thead><tbody>${linhasEd}</tbody></table>
      <p class="nota" style="margin:3px 0 8px">“Libera · vende”: estandes abertos no edital (+ os que sobraram do anterior) e quantos devem ser vendidos. O preço já tem o reajuste somado.</p>
      <div class="${x.temMes ? 'row3' : 'row2'}">
        <div class="box"><h3>Estandes em cada edital</h3><img src="${gEst}"></div>
        <div class="box"><h3>Receita × custo</h3><img src="${gRec}"></div>
        ${gMes ? `<div class="box"><h3>Caixa mês a mês</h3><img src="${gMes}"></div>` : ''}
      </div>
      ${av.length ? `<p class="nota">${av.join(' ')}</p>` : ''}</div>`);
  });

  const total = pags.length;
  const corpo = pags.map((h, i) => h.replace(/<\/div>$/, `<div class="rodape"><span>Feira de Mercado 2027 · Comparação de cenários de editais · ${quando}${quem ? ' · ' + esc(quem) : ''}</span><span>${i + 1} de ${total}</span></div></div>`))
    .map((h, i) => i === 0 ? h.replace('<div class="pg">', `<div class="pg"><div class="capa"><img class="logo" src="${window.LOGO_M_DATA || ''}" alt=""><div><h1>Comparação de cenários de editais</h1><div class="m">Feira de Mercado 2027 · ${X.length} ${X.length === 1 ? 'cenário' : 'cenários'} · gerado em ${quando}${quem ? ' por ' + esc(quem) : ''}</div></div></div>`) : h).join('');
  const titulo = `Cenarios-editais-Feira-2027-${z(agora.getDate())}-${z(agora.getMonth()+1)}-${agora.getFullYear()}`;
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${titulo}</title><style>${CSS}</style></head><body>${corpo}</body></html>`;
  } finally { Chart.defaults.color = '#8a97b8'; }
};

const CSS = `
@page{size:A4 landscape;margin:11mm 12mm}
*{box-sizing:border-box}
body{margin:0;font-family:'Inter','Segoe UI',Arial,sans-serif;color:${TXT};font-size:9.5pt;-webkit-print-color-adjust:exact;print-color-adjust:exact;background:#fff}
.pg{height:187mm;position:relative;page-break-after:always;break-after:page;overflow:hidden;padding-bottom:7mm}
.pg:last-child{page-break-after:auto;break-after:auto}
h1{font-size:17pt;margin:0;letter-spacing:-.01em} h2{font-size:13pt;margin:0 0 3mm} h3{font-size:9.5pt;margin:0 0 2mm;color:${TXT}}
.m{color:${MUTED};font-size:8pt;font-weight:400}
.capa{display:flex;align-items:center;gap:4mm;border-bottom:2px solid ${TXT};padding-bottom:3mm;margin-bottom:4mm}
.logo{width:12mm;height:12mm;object-fit:contain;background:#131c3d;border-radius:3mm;padding:1.2mm}
.destaque{background:#eef2ff;border-left:3px solid #3d63f0;padding:2.5mm 4mm;border-radius:1.5mm;margin-bottom:4mm;font-size:10pt}
.cards{display:grid;gap:3mm;margin-bottom:4mm;grid-template-columns:repeat(4,1fr)}
.cards.c1{grid-template-columns:repeat(2,1fr)} .cards.c2{grid-template-columns:repeat(2,1fr)} .cards.c3{grid-template-columns:repeat(3,1fr)}
.card{border:1px solid #dfe3ec;border-top:3px solid var(--c);border-radius:2mm;padding:2.5mm 3.5mm}
.card.esc{background:#fffaf0}
.card-nome{font-weight:700;font-size:10.5pt;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.card-tags{min-height:4.5mm;margin:1mm 0}
.tag{display:inline-block;font-size:7pt;font-weight:700;padding:.4mm 2mm;border-radius:9mm;margin-right:1.5mm;vertical-align:middle}
.tag.esc{background:#fff0c2;color:#8a6200} .tag.warn{background:#ffe5d0;color:#a44c00} .tag.top{background:#d9f7ef;color:#00795f}
.card-rot{font-size:7.5pt;color:${MUTED};text-transform:uppercase;letter-spacing:.05em}
.card-val{font-size:15pt;font-weight:800;margin-bottom:1.5mm} .pos{color:#00866d} .neg{color:#d0313f}
table{border-collapse:collapse;width:100%}
.mini td{padding:.5mm 0;font-size:8.5pt;border-top:1px solid #eef0f5} .mini td:last-child{text-align:right;font-weight:600}
.row2{display:grid;grid-template-columns:1fr 1fr;gap:4mm} .row3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:4mm}
.box{border:1px solid #e3e6ee;border-radius:2mm;padding:2.5mm 3mm}
.box img{width:100%;display:block}
.nota{font-size:7.5pt;color:${MUTED};margin:2mm 0 0;line-height:1.4}
table.cmp th,table.cmp td{padding:1.3mm 2.5mm;text-align:right;border-bottom:1px solid #eceef4;font-size:8.8pt;white-space:nowrap}
table.cmp th{font-size:9pt;border-bottom:1.5px solid ${TXT}} table.cmp th:first-child,table.cmp td.rot{text-align:left;color:${MUTED}}
table.cmp td.best{background:#e3f8f1;color:#00795f;font-weight:600}
table.cmp tr.forte td{font-size:10pt;border-top:1px solid #cfd4de;border-bottom:1px solid #cfd4de}
.dot{display:inline-block;width:2.4mm;height:2.4mm;border-radius:50%;margin-right:1.5mm;vertical-align:middle} .dot.big{width:3.5mm;height:3.5mm}
.cen-tit{display:flex;align-items:center;gap:2.5mm;border-bottom:2px solid var(--c);padding-bottom:2mm;margin-bottom:3mm} .cen-tit h2{margin:0}
.kpis{display:grid;grid-template-columns:repeat(6,1fr);gap:2.5mm;margin-bottom:3mm}
.kpis div{border:1px solid #e3e6ee;border-radius:1.5mm;padding:1.8mm 2.5mm} .kpis span{display:block;font-size:7.3pt;color:${MUTED};text-transform:uppercase;letter-spacing:.04em} .kpis b{font-size:11pt}
table.ed th,table.ed td{padding:1.2mm 2mm;border-bottom:1px solid #eceef4;font-size:8.5pt;text-align:right;white-space:nowrap}
table.ed thead th{font-size:7.5pt;color:${MUTED};font-weight:600;text-align:right} table.ed th.pk{text-align:center;border-bottom:0}
table.ed td.rot,table.ed th:first-child{text-align:left} table.ed td.rot{font-weight:600}
.pill{display:inline-block;padding:.3mm 2.5mm;border-radius:9mm;font-size:7.5pt;font-weight:700;color:#fff}
.pill.bronze{background:${COR_PAC.bronze}} .pill.prata{background:${COR_PAC.prata}} .pill.ouro{background:${COR_PAC.ouro}}
.rodape{position:absolute;left:0;right:0;bottom:0;display:flex;justify-content:space-between;font-size:7pt;color:${MUTED};border-top:1px solid #e3e6ee;padding-top:1.5mm}
@media screen{body{background:#e9ecf2;padding:8mm 0}.pg{width:273mm;margin:0 auto 8mm;background:#fff;padding:8mm 10mm 14mm;height:auto;min-height:187mm;box-shadow:0 2px 12px rgba(0,0,0,.12)} .rodape{left:10mm;right:10mm;bottom:5mm}}
`;

window.exportarPdfCenarios = function(){
  const msg = document.getElementById('cmp-pdf-msg');
  const html = window.gerarHtmlRelatorio();
  if(!html){ if(msg) msg.innerHTML = '<span class="neg">Marque pelo menos um cenário para exportar.</span>'; return; }
  const w = window.open('', '_blank');
  if(!w){ if(msg) msg.innerHTML = '<span class="neg">O navegador bloqueou a janela do PDF. Permita pop-ups para este site e tente de novo.</span>'; return; }
  w.document.open(); w.document.write(html); w.document.close();
  const imprimir = () => setTimeout(() => { w.focus(); w.print(); }, 300);
  if(w.document.readyState === 'complete') imprimir(); else w.addEventListener('load', imprimir);
  if(msg) msg.innerHTML = '<span class="ok-txt">Abrimos o relatório numa aba nova. Na janela de impressão, escolha <b>Salvar como PDF</b>.</span>';
};
})();
