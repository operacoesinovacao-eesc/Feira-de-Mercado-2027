// ============================================================
// EDITAR — pacotes, evento e pagamento da Dtrip (aba "Pacotes e evento")
// e vendas (aba "Empresas"). Grava pela função salvarDado (dados.js).
// ============================================================
(function(){
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const MES = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
function msg(sel, html, tipo){ const e = el(sel); if(e){ e.innerHTML = html; e.className = 'lc-msg ' + (tipo || ''); } }
const isoDe = v => { if(!v) return ''; const s = String(v); if(/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0,10); const d = parseDate(v); return d ? `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` : ''; };
function ymDe(v){ // "mar/27", "2027-03", Date → "2027-03"
  if(!v) return ''; const s = String(v).trim().toLowerCase();
  let m = s.match(/^(\d{4})-(\d{2})/); if(m) return m[1] + '-' + m[2];
  m = s.match(/^([a-zç]{3})[a-z]*\/?(\d{2,4})$/); if(m){ const i = MES.indexOf(m[1]); if(i >= 0) return (m[2].length === 2 ? '20' + m[2] : m[2]) + '-' + String(i+1).padStart(2,'0'); }
  const d = parseDate(v); return d ? `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}` : '';
}
const confirmar = (btn, txt, rotulo) => { if(btn.dataset.ok) return true; btn.dataset.ok = 1; const o = btn.textContent; btn.textContent = txt;
  setTimeout(() => { if(btn.isConnected){ delete btn.dataset.ok; btn.textContent = rotulo || o; } }, 4000); return false; };

// ================= PACOTES E EVENTO =================
let sujo = false;
function montarConfig(){
  const P = DATA.parametros, pk = (P.pacotes || []);
  el('#cf-pacotes tbody').innerHTML = pk.map(p => `<tr data-nome="${esc(p.nome)}">
      <td><span class="pill ${pacClass(p.nome)}">${esc(p.nome)}</span></td>
      <td class="num"><input type="number" min="0" step="100" data-f="preco_tabela" value="${p.preco_tabela}" aria-label="${esc(p.nome)}: preço de tabela"></td>
      <td class="num"><input type="number" min="0" step="100" data-f="preco_minimo" value="${p.preco_minimo}" aria-label="${esc(p.nome)}: preço mínimo"></td>
      <td class="num"><input type="number" min="0" step="1" data-f="cotas_totais" value="${p.cotas_totais}" aria-label="${esc(p.nome)}: cotas"></td>
      <td class="num"><input type="number" min="0" step="5" data-f="custo_estande" value="${p.custo_estande}" aria-label="${esc(p.nome)}: custo do estande"></td>
      <td class="num mono cf-calc" data-c="margem"></td><td class="num mono cf-calc" data-c="fat"></td></tr>`).join('');
  const f = el('#cf-form').elements;
  f.ev1.value = isoDe(P.data_evento_1); f.ev2.value = isoDe(P.data_evento_2);
  f.pct.value = Math.round(toNum(P.pct_pago_contratacao, 0.5) * 100);
  f.mes1.value = ymDe(P.mes_parcela_1); f.mes2.value = ymDe(P.mes_parcela_2);
  sujo = false; calcConfig();
}
function lerConfig(){
  const f = el('#cf-form').elements;
  return {
    pacotes:[...el('#cf-pacotes tbody').rows].map(tr => { const g = k => Math.max(0, toNum(tr.querySelector(`[data-f=${k}]`).value, 0));
      return {nome:tr.dataset.nome, preco_tabela:g('preco_tabela'), preco_minimo:g('preco_minimo'), cotas_totais:Math.round(g('cotas_totais')), custo_estande:g('custo_estande')}; }),
    data_evento_1:f.ev1.value, data_evento_2:f.ev2.value,
    pct_pago_contratacao:Math.min(100, Math.max(0, toNum(f.pct.value, 50))) / 100, mes_parcela_1:f.mes1.value, mes_parcela_2:f.mes2.value,
  };
}
function calcConfig(){
  const c = lerConfig(); let tf = 0, tc = 0, tq = 0;
  [...el('#cf-pacotes tbody').rows].forEach((tr, i) => { const p = c.pacotes[i], mg = p.preco_tabela - p.custo_estande;
    tr.querySelector('[data-c=margem]').innerHTML = `${BRL(mg)}<br><small class="muted">${p.preco_tabela ? (Math.round(mg/p.preco_tabela*1000)/10).toLocaleString('pt-BR') + '%' : '–'}</small>`;
    tr.querySelector('[data-c=fat]').textContent = BRL(p.preco_tabela * p.cotas_totais);
    tf += p.preco_tabela * p.cotas_totais; tc += p.custo_estande * p.cotas_totais; tq += p.cotas_totais; });
  el('#cf-pacotes tfoot').innerHTML = `<tr><th>Total</th><th></th><th></th><th class="num">${tq}</th><th class="num">${BRL(tc)}</th><th class="num">${BRL(tf - tc)}</th><th class="num">${BRL(tf)}</th></tr>`;
  el('#cf-saldo').textContent = `${100 - Math.round(c.pct_pago_contratacao * 100)}%`;
  el('#cf-estado').textContent = sujo ? 'Alterações não salvas' : '';
}
async function salvarConfig(e){
  e.preventDefault();
  const c = lerConfig(), bt = el('#cf-salvar');
  if(c.pacotes.some(p => p.preco_minimo > p.preco_tabela)) return msg('#cf-msg', 'O preço mínimo não pode ser maior que o preço de tabela.', 'erro');
  if(c.data_evento_1 && c.data_evento_2 && c.data_evento_2 < c.data_evento_1) return msg('#cf-msg', 'O 2º dia do evento está antes do 1º.', 'erro');
  bt.disabled = true; msg('#cf-msg', 'Salvando…');
  try{ await salvarDado({t:'param', ...c}); ativar('config'); msg('#cf-msg', 'Salvo. Todas as abas já usam os valores novos.', 'ok'); }
  catch(err){ msg('#cf-msg', esc(err.message), 'erro'); }
  finally { bt.disabled = false; }
}

// ================= VENDAS =================
let vEdit = null;
function abrirVenda(v){
  vEdit = v ? v.id : null;
  const f = el('#vd-form').elements, P = DATA.parametros;
  f.ej.innerHTML = (P.ejs || ['Produção Jr','EESC Jr']).filter(Boolean).map(e => `<option>${esc(e)}</option>`).join('');
  f.pacote.innerHTML = (P.pacotes || []).map(p => `<option>${esc(p.nome)}</option>`).join('');
  f.ej.value = v ? v.ej : f.ej.options[0]?.value || ''; f.empresa.value = v ? v.empresa : '';
  f.pacote.value = v ? v.pacote : (f.pacote.options[0]?.value || ''); f.status.value = v ? (['Negociação','Fechado','Cancelado'].includes(v.status) ? v.status : 'Negociação') : 'Fechado';
  f.data_fech.value = v ? isoDe(v.data_fech) : '';
  f.valor.value = v ? v.valor_contratado : (precoPacote(f.pacote.value) || '');
  [1,2,3].forEach(i => { f['p'+i+'d'].value = v ? isoDe(v[`p${i}_data`]) : ''; f['p'+i+'v'].value = v && v[`p${i}_valor`] ? v[`p${i}_valor`] : ''; });
  el('#vd-tit').textContent = v ? `Editar venda · ${v.empresa}` : 'Nova venda';
  el('#vd-excluir').style.display = v ? '' : 'none';
  el('#vd-painel').style.display = '';
  msg('#vd-msg', ''); somaParcelas();
  el('#vd-painel').scrollIntoView({behavior:'smooth', block:'start'}); f.empresa.focus({preventScroll:true});
}
const precoPacote = n => { const p = (DATA.parametros.pacotes || []).find(x => x.nome === n); return p ? p.preco_tabela : 0; };
function somaParcelas(){
  const f = el('#vd-form').elements, s = [1,2,3].reduce((a, i) => a + toNum(f['p'+i+'v'].value, 0), 0), v = toNum(f.valor.value, 0);
  el('#vd-soma').innerHTML = !s ? '<span class="muted">Sem parcelas lançadas.</span>'
    : Math.abs(s - v) < 0.01 ? `<span class="ok-txt">Parcelas somam ${BRLc(s)}, igual ao valor contratado.</span>`
    : `<span class="warn-txt">Parcelas somam ${BRLc(s)}; o valor contratado é ${BRLc(v)}.</span>`;
}
async function salvarVenda(e){
  e.preventDefault();
  const f = e.target.elements, g = n => f[n].value.trim();
  const campos = {ej:g('ej'), empresa:g('empresa'), pacote:g('pacote'), status:g('status'), data_fech:g('data_fech'),
    valor_contratado:Math.round(toNum(g('valor'), NaN) * 100) / 100};
  [1,2,3].forEach(i => { campos[`p${i}_data`] = g('p'+i+'d'); campos[`p${i}_valor`] = g('p'+i+'v') ? Math.round(toNum(g('p'+i+'v'), 0) * 100) / 100 : 0; });
  if(!campos.empresa) return msg('#vd-msg', 'Informe a empresa.', 'erro');
  if(!(campos.valor_contratado >= 0)) return msg('#vd-msg', 'Informe o valor contratado.', 'erro');
  if([1,2,3].some(i => campos[`p${i}_valor`] && !campos[`p${i}_data`])) return msg('#vd-msg', 'Toda parcela com valor precisa de data.', 'erro');
  const bt = el('#vd-salvar'); bt.disabled = true; msg('#vd-msg', 'Salvando…');
  const era = vEdit;
  try{
    if(era) await salvarDado({t:'venda_edit', id:era, campos});
    else await salvarDado({t:'venda_nova', item:{id:novoId('v'), ...campos}});
    ativar('empresas'); fecharVenda(); msg('#vd-ok', `${era ? 'Venda alterada' : 'Venda lançada'}: ${esc(campos.empresa)} · ${esc(campos.pacote)} · ${BRL(campos.valor_contratado)}.`, 'ok');
  } catch(err){ msg('#vd-msg', esc(err.message), 'erro'); }
  finally { bt.disabled = false; }
}
function fecharVenda(){ vEdit = null; el('#vd-painel').style.display = 'none'; }
async function excluirVenda(btn){
  const v = (DATA.vendas || []).find(x => x.id === vEdit); if(!v) return;
  if(!confirmar(btn, 'Confirmar exclusão', 'Excluir venda')) return;
  btn.disabled = true;
  try{ await salvarDado({t:'venda_del', id:v.id}); ativar('empresas'); fecharVenda(); msg('#vd-ok', `Venda excluída: ${esc(v.empresa)}.`, 'ok'); }
  catch(err){ msg('#vd-msg', esc(err.message), 'erro'); }
  finally { btn.disabled = false; delete btn.dataset.ok; btn.textContent = 'Excluir venda'; }
}
window.editarVenda = id => { const v = (DATA.vendas || []).find(x => x.id === id); if(v) abrirVenda(v); };

// ================= ligação =================
let ligado = false;
function ligar(){
  el('#cf-form').addEventListener('input', () => { sujo = true; calcConfig(); });
  el('#cf-form').addEventListener('submit', salvarConfig);
  el('#cf-descartar').addEventListener('click', () => { montarConfig(); msg('#cf-msg', ''); });
  el('#vd-nova').addEventListener('click', () => abrirVenda(null));
  el('#vd-form').addEventListener('submit', salvarVenda);
  el('#vd-form').addEventListener('input', e => { if(e.target.name === 'pacote' && !vEdit) el('#vd-form').elements.valor.value = precoPacote(e.target.value) || ''; somaParcelas(); });
  el('#vd-form').addEventListener('change', e => { if(e.target.name === 'pacote' && !vEdit) el('#vd-form').elements.valor.value = precoPacote(e.target.value) || ''; somaParcelas(); });
  el('#vd-cancelar').addEventListener('click', fecharVenda);
  el('#vd-excluir').addEventListener('click', e => excluirVenda(e.currentTarget));
  el('#vd-2x').addEventListener('click', () => { const f = el('#vd-form').elements, v = toNum(f.valor.value, 0); const a = Math.round(v / 2 * 100) / 100;
    f.p1v.value = a; f.p2v.value = Math.round((v - a) * 100) / 100; f.p3v.value = ''; f.p3d.value = ''; somaParcelas(); });
  el('#tbl-emp').addEventListener('click', e => { const b = e.target.closest('button[data-venda]'); if(b) editarVenda(b.dataset.venda); });
}
window.initEditar = function(){
  if(!ligado){ ligar(); ligado = true; }
  if(!sujo) montarConfig(); else calcConfig();
  const n = qtdEdicoesLocais();
  el('#cf-destino').innerHTML = planilhaOnline()
    ? `Ao salvar, os valores vão para a aba <b>Parâmetros</b> da planilha e todas as abas do dashboard são recalculadas.`
    : `Sem planilha conectada: as alterações ficam guardadas <b>só neste navegador</b>${n ? ` (${n} até agora) · <a href="#" id="cf-limpar-local">descartar todas</a>` : ''}.`;
  const lk = el('#cf-limpar-local'); if(lk) lk.onclick = ev => { ev.preventDefault(); if(confirmar(lk, 'clique de novo para descartar tudo')) descartarEdicoesLocais(); };
};
})();
