-- Número real pela API oficial, em 18/12/2026. A Meta entrega os eventos em /api/whatsapp/<rota>. Só acrescenta.

alter table numeros drop constraint numeros_origem_check;
alter table numeros add constraint numeros_origem_check check (origem in ('simulado', 'arquivo', 'oficial'));
alter table numeros
  add column rota_hash text unique,
  add column token_hash text,
  -- Ids da Meta, gravados no primeiro evento. Depois disso, evento de outra conta não entra.
  add column waba_id text,
  add column telefone_id text unique,
  add column verificado_em timestamptz,
  add column ultimo_evento_em timestamptz,
  -- Último pedaço do histórico gravado.
  add column historico_em timestamptz,
  -- Textos que o WhatsApp da clínica manda sozinho, achados no histórico.
  add column automaticos text[] not null default '{}';

alter table conversas add column usuario_wa text;
create index on conversas (numero_id, usuario_wa);
create index on conversas (numero_id, telefone);

alter table mensagens add column wamid text;

-- Fila do que chegou. A Meta manda o histórico uma vez só, então o evento é guardado antes de ser lido e sai depois de gravado.
create table recebidos (
  id bigint generated always as identity primary key,
  numero_id uuid not null references numeros on delete cascade,
  corpo text not null,
  tentativas smallint not null default 0,
  erro text,
  criado_em timestamptz not null default now()
);
create index on recebidos (numero_id, id);

-- Nomes da agenda do celular. Chegam antes do histórico, que vem sem nome, e saem quando ele termina.
create table agenda (
  numero_id uuid not null references numeros on delete cascade,
  chave text not null,
  nome text not null,
  primary key (numero_id, chave)
);

do $$
declare t text;
begin
  foreach t in array array['recebidos', 'agenda'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to relit_servidor', t);
    execute format('create policy servidor on public.%I to relit_servidor using (true) with check (true)', t);
  end loop;
end $$;
