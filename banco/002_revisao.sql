-- Revisão de 16/12/2026: análise por pedido, chance de marcar, desfecho lido nas conversas e acesso de agência.
-- Só acrescenta, para o app antigo seguir funcionando até o novo subir. O que sobra dele sai em 003.

create table agencias (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  email text not null unique,
  criada_em timestamptz not null default now()
);

alter table clinicas
  add column cidade text not null default '',
  add column agencia_id uuid references agencias on delete set null,
  add column analisada_em timestamptz,
  -- Preenchida enquanto a análise pedida não termina.
  add column analise_pedida_em timestamptz,
  add column analise_pedida_por uuid references usuarios on delete set null,
  alter column avisos set default '{"analise":{"email":false,"tela":true},"semana":{"email":true,"tela":false},"mes":{"email":true,"tela":false}}';
create index on clinicas (agencia_id);

-- Quantos marcam a cada 10 que perguntam.
alter table servicos add column taxa smallint not null default 5 check (taxa between 1 and 10);

alter table conversas add column anuncio boolean not null default false;

alter table itens
  add column chance text not null default 'media' check (chance in ('alta', 'media', 'baixa')),
  add column valor integer not null default 0,
  add column visto_em timestamptz,
  alter column aba drop not null;

alter table membros add column avisos_vistos_em timestamptz not null default now();

alter table links drop constraint links_tipo_check;
alter table links add constraint links_tipo_check check (tipo in ('senha', 'convite', 'email', 'agencia'));

-- O que a recepção achou da mensagem pronta.
create table retornos (
  item_id uuid not null references itens on delete cascade,
  usuario_id uuid not null references usuarios on delete cascade,
  nota text not null check (nota in ('boa', 'ruim')),
  texto text not null default '',
  criado_em timestamptz not null default now(),
  primary key (item_id, usuario_id)
);

-- Aviso na tela. Sem papel, aparece para a equipe inteira.
create table notificacoes (
  id bigint generated always as identity primary key,
  clinica_id uuid not null references clinicas on delete cascade,
  papel text check (papel in ('gestao', 'recepcao')),
  texto text not null,
  link text not null,
  criada_em timestamptz not null default now()
);
create index on notificacoes (clinica_id, criada_em desc);

do $$
declare t text;
begin
  foreach t in array array['agencias', 'retornos', 'notificacoes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to relit_servidor', t);
    execute format('create policy servidor on public.%I to relit_servidor using (true) with check (true)', t);
  end loop;
end $$;
