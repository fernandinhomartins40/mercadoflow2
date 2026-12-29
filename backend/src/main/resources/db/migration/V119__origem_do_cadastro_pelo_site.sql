-- Origem do cadastro feito pelo formulário do site (JSON com fbc e campaign, ou {}).
-- Nulo = conta que não veio do site (app, Bipaê, parceiro) ou anterior a esta versão:
-- dela, nada é avisado ao painel de campanhas (SalesPanelService).
alter table markets add column if not exists signup_ad_source text;
