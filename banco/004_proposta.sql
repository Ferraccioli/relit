-- Proposta unificada de 17/12/2026: segunda taxa por serviço, prazo de retorno, lembrete de análise, aviso de uso,
-- responsável por ação do plano e convite da agência. Só acrescenta.

-- De 10 avaliações, quantas viram cirurgia. Vazio quando o serviço não é cirurgia.
alter table servicos add column cirurgia smallint check (cirurgia between 1 and 10);
update servicos set cirurgia = 6 where nome ~* '(cirurg|procedim|implante|laser|aplica[cç][aã]o)';

alter table clinicas
  -- Dias úteis para retomar quem parou.
  add column prazo_dias smallint not null default 2 check (prazo_dias between 1 and 10),
  -- Lembrete quando ninguém pede a análise: dias úteis sem análise, conversas novas no mínimo e quem vê.
  add column lembrete jsonb not null default '{"ligado":true,"dias":2,"conversas":10,"para":"todos"}',
  -- Último aviso de uso do plano dado, como "2026-12:80".
  add column uso_avisado text,
  alter column avisos set default '{"analise":{"email":false,"tela":true},"semana":{"email":true,"tela":false},"mes":{"email":true,"tela":false},"uso":{"email":true,"tela":true}}';
update clinicas set avisos = avisos || '{"uso":{"email":true,"tela":true}}' where not avisos ? 'uso';

-- Quem cuida de cada ação do plano do relatório.
create table responsaveis (
  clinica_id uuid not null references clinicas on delete cascade,
  acao text not null,
  usuario_id uuid not null references usuarios on delete cascade,
  primary key (clinica_id, acao)
);

alter table responsaveis enable row level security;
revoke all on public.responsaveis from anon, authenticated;
grant select, insert, update, delete on public.responsaveis to relit_servidor;
create policy servidor on public.responsaveis to relit_servidor using (true) with check (true);
