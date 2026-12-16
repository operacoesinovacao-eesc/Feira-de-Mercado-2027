// ============================================================
// CONFIGURAÇÃO DO DASHBOARD - Feira de Mercado 2027
// ------------------------------------------------------------
// Este é o ÚNICO arquivo que você precisa editar. Preencha os
// dois valores abaixo seguindo o LEIA-ME.md, salve e envie
// para o GitHub. O resto do dashboard usa isto automaticamente.
// ============================================================

window.FEIRA_CONFIG = {

  // 1) ID DA PLANILHA GOOGLE SHEETS
  // -----------------------------------------------------------
  // Cole aqui só o pedaço do ID que fica no meio da URL.
  // Exemplo: se sua URL for
  //   https://docs.google.com/spreadsheets/d/1AbCdEfG_xxxxxxxxxxxxxxx-yyy/edit
  // então SHEET_ID = "1AbCdEfG_xxxxxxxxxxxxxxx-yyy"
  //
  // IMPORTANTE: a planilha precisa estar compartilhada como
  // "Qualquer pessoa com o link - Leitor" (Anyone with the link - Viewer).
  //
  SHEET_ID: "1dfHUguARpET072b90cbR1LT6OM_YcHeU2ELnrSDLlZg",


  // 2) CLIENT ID DO GOOGLE OAUTH (para a trava de email)
  // -----------------------------------------------------------
  // Você cria isso uma única vez em console.cloud.google.com
  // (passo a passo no LEIA-ME.md). Formato:
  //   123456789012-abc...xyz.apps.googleusercontent.com
  //
  OAUTH_CLIENT_ID: "18124223273-9mjhsgl13pfagpr5tau5b5kbjb10bn8l.apps.googleusercontent.com",


  // 3) DOMÍNIO PERMITIDO (só emails deste domínio entram)
  // -----------------------------------------------------------
  // Domínio(s) com acesso liberado. Aceita lista:
  // ["eescjr.com.br", "dominio-da-producao.com.br"]
  ALLOWED_DOMAIN: ["eescjr.com.br", "producaojr.com", "gmail.com"],

  // Emails liberados um a um (ex.: pessoal da Produção Jr., que não faz
  // parte da organização Google da EESC jr.). Cada email daqui também
  // precisa estar em "Usuários de teste" no Google Cloud e ter acesso de
  // Editor na planilha. Exemplo: ["fulano@gmail.com", "ciclana@producaojr.com.br"]
  ALLOWED_EMAILS: [],


  // 4) OPÇÕES AVANÇADAS (pode deixar como está)
  // -----------------------------------------------------------
  // Se true, o dashboard funciona sem login e usa data.json
  // (modo offline / para testes locais).
  OFFLINE_MODE: false,

  // Recarregar dados da planilha a cada X minutos (0 = desligado)
  AUTO_REFRESH_MIN: 10,
};
