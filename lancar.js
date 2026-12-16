// ============================================================
// LANÇAR GASTOS — lançar, editar, excluir e registrar pagamento.
// Grava pela função salvarDado (dados.js).
// ============================================================
(function(){
let ligado = false, editando = null;
const hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const br = iso => iso ? iso.split('-').reverse().join('/') : 'sem data';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function msg(sel, html, tipo){ const e = el(sel); if(e){ e.innerHTML = html; e.className = 'lc-msg ' + (tipo || ''); } }
const ejs = () => ((DATA.parametros && DATA.parametros.ejs) || ['Produção Jr','EESC Jr']).filter(Boolean);

function destino(){
  if(planilhaOnline()) return `As alterações vão direto para a aba <b>Gastos</b> da <a href="https://docs.google.com/spreadsheets/d/${encodeURIComponent(CFG.SHEET_ID)}/edit" target="_blank" rel="noopener">planilha</a>. Na primeira vez o Google pede permissão para editar.`;
  const n = qtdEdicoesLocais();
  return `Sem planilha conectada: as alterações ficam guardadas <b>só neste navegador</b>${n ? ` (${n} até agora)` : ''}.`;
}

function montar(){
  const L = (DATA && DATA.lancamentos) || [];
  const emps = [...new Set(L.map(x => x.empresa).filter(e => e && e !== 'Sem empresa'))].sort((a,b) => a.localeCompare(b,'pt-BR'));
  el('#lc-empresas').innerHTML = emps.map(e => `<option value="${esc(e)}">`).join('');
  el('#lc-pagador').innerHTML = '<option value="">–</option>' + ejs().map(e => `<option>${esc(e)}</option>`).join('');
  el('#lc-destino').innerHTML = destino();
  // a pagar
  const aPagar = L.filter(x => !ehPago(x.status)).sort((a,b) => (a.data||'9').localeCompare(b.data||'9'));
  el('#lc-apagar-tit').textContent = `A pagar · ${aPagar.length} ${aPagar.length===1?'item':'itens'} · ${BRL(aPagar.reduce((s,x) => s + x.valor, 0))}`;
  el('#lc-apagar tbody').innerHTML = aPagar.map(x => `<tr data-id="${esc(x.id)}">
      <td class="mono">${br(x.data)}</td><td>${esc(x.empresa)}</td><td>${esc(x.descricao)}</td>
      <td class="num mono">${BRLc(x.valor)}</td><td class="lc-btns"><button type="button" class="btn-sm" data-act="pagar">Registrar pagamento</button></td></tr>`).join('')
    || '<tr><td colspan="5" class="muted" style="text-align:center;padding:20px">Nada a pagar.</td></tr>';
  el('#lc-apagar').parentElement.scrollLeft = 0;
  // todos os lançamentos
  const T = L.slice().sort((a,b) => (b.data||'').localeCompare(a.data||''));
  el('#lc-todos-tit').textContent = `Todos os lançamentos · ${T.length}`;
  el('#lc-todos tbody').innerHTML = T.map(x => `<tr data-id="${esc(x.id)}">
      <td class="mono">${br(x.data)}</td><td>${esc(x.empresa)}</td><td>${esc(x.descricao)}</td><td class="muted">${esc(x.categoria)}</td>
      <td class="num mono">${BRLc(x.valor)}</td><td><span class="pill ${ehPago(x.status)?'ok':'warn'}">${ehPago(x.status)?'Pago':'A pagar'}</span></td>
      <td class="lc-btns"><button type="button" class="btn-sm" data-act="editar">Editar</button><button type="button" class="btn-sm danger" data-act="excluir">Excluir</button></td></tr>`).join('')
    || '<tr><td colspan="7" class="muted" style="text-align:center;padding:20px">Nenhum gasto lançado ainda.</td></tr>';
}

// ---------- formulário (novo ou edição) ----------
function preencher(x){
  const f = el('#lc-form').elements;
  f.data.value = x ? x.data : hojeISO(); f.empresa.value = x ? x.empresa : ''; f.descricao.value = x ? x.descricao : '';
  f.categoria.value = x ? (['Fixos Dtrip','Estandes','Outros'].includes(x.categoria) ? x.categoria : 'Outros') : 'Outros';
  f.valor.value = x ? x.valor : ''; f.status.value = x ? (ehPago(x.status) ? 'Pago' : 'Previsto') : 'Pago'; f.pagador.value = x ? (x.pagador || '') : '';
}
function modoEdicao(x){
  editando = x ? x.id : null; preencher(x);
  el('#lc-form-tit').textContent = x ? 'Editar gasto' : 'Novo gasto';
  el('#lc-salvar').textContent = x ? 'Salvar alterações' : 'Lançar gasto';
  el('#lc-cancelar').style.display = x ? '' : 'none';
  el('#lc-form').closest('.panel').classList.toggle('lc-editando', !!x);
  msg('#lc-msg', '');
}
window.editarGasto = function(id){ ativar('lancar'); const x = (DATA.lancamentos || []).find(l => l.id === id); if(x){ modoEdicao(x); el('#lc-form').scrollIntoView({behavior:'smooth', block:'start'}); el('#lc-form').elements.valor.focus({preventScroll:true}); } };

async function enviarForm(e){
  e.preventDefault();
  const f = e.target, g = n => f.elements[n].value.trim();
  const campos = {data:g('data'), empresa:g('empresa'), descricao:g('descricao'), categoria:g('categoria'),
    valor:Math.round(toNum(g('valor'), NaN) * 100) / 100, status:g('status'), pagador:g('pagador')};
  if(!campos.data) return msg('#lc-msg', 'Informe a data.', 'erro');
  if(!campos.empresa) return msg('#lc-msg', 'Informe a empresa.', 'erro');
  if(!campos.descricao) return msg('#lc-msg', 'Descreva o gasto.', 'erro');
  if(!(campos.valor > 0)) return msg('#lc-msg', 'Informe um valor maior que zero.', 'erro');
  const bt = el('#lc-salvar'); bt.disabled = true; msg('#lc-msg', 'Salvando…');
  const era = editando;
  try{
    if(era) await salvarDado({t:'gasto_edit', id:era, campos});
    else await salvarDado({t:'gasto_novo', item:{id:novoId('n'), ...campos}});
    ativar('lancar'); modoEdicao(null);
    msg('#lc-msg', `${era ? 'Alterado' : 'Lançado'}: ${esc(campos.empresa)} · ${esc(campos.descricao)} · ${BRLc(campos.valor)}.`, 'ok');
    if(!era) f.elements.descricao.focus();
  } catch(err){ msg('#lc-msg', esc(err.message), 'erro'); }
  finally { bt.disabled = false; }
}

// ---------- registrar pagamento / excluir ----------
function abrirPagamento(tr){
  const old = el('#lc-apagar .lc-pg'); if(old) old.remove();
  const x = DATA.lancamentos.find(l => l.id === tr.dataset.id); if(!x) return;
  const row = document.createElement('tr'); row.className = 'lc-pg';
  row.innerHTML = `<td colspan="5"><div class="lc-pg-box">
    <label>Data do pagamento <input type="date" id="pg-data" value="${hojeISO()}"></label>
    <label>Valor pago (R$) <input type="number" id="pg-valor" min="0" step="0.01" value="${x.valor}"></label>
    <label>Quem pagou <select id="pg-pagador"><option value="">–</option>${ejs().map(e => `<option ${e===x.pagador?'selected':''}>${esc(e)}</option>`).join('')}</select></label>
    <button type="button" class="btn-sm primary" data-act="confirmar">Confirmar pagamento</button>
    <button type="button" class="btn-sm" data-act="cancelar">Cancelar</button>
    <span class="lc-msg" id="pg-msg"></span></div></td>`;
  tr.after(row); el('#pg-valor').focus({preventScroll:true});
}
async function confirmarPagamento(btn){
  const tr = btn.closest('.lc-pg').previousElementSibling, x = DATA.lancamentos.find(l => l.id === tr.dataset.id);
  const data = el('#pg-data').value, valor = Math.round(toNum(el('#pg-valor').value, NaN) * 100) / 100, pagador = el('#pg-pagador').value;
  if(!data) return msg('#pg-msg', 'Informe a data do pagamento.', 'erro');
  if(!(valor > 0)) return msg('#pg-msg', 'Informe o valor pago.', 'erro');
  btn.disabled = true; msg('#pg-msg', 'Salvando…');
  try{
    await salvarDado({t:'gasto_edit', id:x.id, campos:{data, valor, status:'Pago', pagador: pagador || x.pagador || ''}});
    ativar('lancar'); msg('#lc-msg', `Pagamento de “${esc(x.descricao)}” registrado.`, 'ok');
  } catch(e){ btn.disabled = false; msg('#pg-msg', esc(e.message), 'erro'); }
}
async function excluir(btn){
  const tr = btn.closest('tr'), x = DATA.lancamentos.find(l => l.id === tr.dataset.id); if(!x) return;
  if(!btn.dataset.ok){ btn.dataset.ok = 1; btn.textContent = 'Confirmar exclusão'; setTimeout(() => { if(btn.isConnected){ delete btn.dataset.ok; btn.textContent = 'Excluir'; } }, 4000); return; }
  btn.disabled = true;
  try{ await salvarDado({t:'gasto_del', id:x.id}); if(editando === x.id) modoEdicao(null); ativar('lancar'); msg('#lc-msg', `Excluído: ${esc(x.descricao)}.`, 'ok'); }
  catch(e){ btn.disabled = false; msg('#lc-msg', esc(e.message), 'erro'); }
}

function ligar(){
  el('#lc-form').addEventListener('submit', enviarForm);
  el('#lc-cancelar').addEventListener('click', () => modoEdicao(null));
  el('#lc-apagar').addEventListener('click', e => { const b = e.target.closest('button'); if(!b) return;
    if(b.dataset.act === 'pagar') abrirPagamento(b.closest('tr'));
    if(b.dataset.act === 'cancelar') b.closest('.lc-pg').remove();
    if(b.dataset.act === 'confirmar') confirmarPagamento(b); });
  el('#lc-todos').addEventListener('click', e => { const b = e.target.closest('button'); if(!b) return;
    if(b.dataset.act === 'editar') editarGasto(b.closest('tr').dataset.id);
    if(b.dataset.act === 'excluir') excluir(b); });
  modoEdicao(null);
}
window.initLancar = function(){ if(!ligado){ ligar(); ligado = true; } montar(); };
})();
