-- Relit: esquema inicial. O app fala com o banco só pelo papel `relit_servidor`; a API pública do Supabase fica sem acesso.
-- O papel é criado antes, fora do repositório: create role relit_servidor login password '...';

create table autorizados (
  email text primary key,
  admin boolean not null default false,
  criado_em timestamptz not null default now()
);

create table usuarios (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  nome text not null,
  celular text not null default '',
  foto text,
  senha_hash text,
  senha_em timestamptz,
  google_sub text unique,
  criado_em timestamptz not null default now()
);

create table sessoes (
  token_hash text primary key,
  usuario_id uuid not null references usuarios on delete cascade,
  aparelho text not null,
  criada_em timestamptz not null default now(),
  vista_em timestamptz not null default now()
);
create index on sessoes (usuario_id);

create table clinicas (
  id uuid primary key default gen_random_uuid(),
  nome text not null default '',
  cnpj text not null default '',
  telefone text not null default '',
  especialidade text not null default 'Oftalmologia',
  endereco text not null default '',
  logo text,
  passo smallint not null default 0,
  horario jsonb not null,
  especiais jsonb not null default '{}',
  janela_min integer not null default 15,
  avisos jsonb not null default '{"lista":{"email":false,"whatsapp":true},"semana":{"email":true,"whatsapp":false},"mes":{"email":true,"whatsapp":false}}',
  plano text not null default 'gratis' check (plano in ('gratis', 'diagnostico', 'acompanhamento')),
  assinatura text check (assinatura in ('ativa', 'recusada', 'pausada', 'cancelada')),
  assinada_em timestamptz,
  vale_ate timestamptz,
  recusada_em timestamptz,
  cancelamento jsonb,
  cartao jsonb,
  agencia_nome text,
  agencia_email text,
  agencia_ativa boolean not null default false,
  listas_ate timestamptz,
  trava_em timestamptz,
  sincronizada_em timestamptz,
  criada_em timestamptz not null default now()
);

create table membros (
  clinica_id uuid not null references clinicas on delete cascade,
  usuario_id uuid not null references usuarios on delete cascade,
  papel text not null check (papel in ('gestao', 'recepcao')),
  criado_em timestamptz not null default now(),
  primary key (clinica_id, usuario_id)
);
create index on membros (usuario_id);

create table links (
  token_hash text primary key,
  tipo text not null check (tipo in ('senha', 'convite', 'email')),
  email text not null,
  usuario_id uuid references usuarios on delete cascade,
  clinica_id uuid references clinicas on delete cascade,
  papel text check (papel in ('gestao', 'recepcao')),
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null,
  usado_em timestamptz
);

-- Registro de teste: sem domínio de e-mail, a mensagem fica aqui e só administrador lê.
create table emails (
  id bigint generated always as identity primary key,
  para text not null,
  assunto text not null,
  corpo text not null,
  link text,
  enviado boolean not null default false,
  criado_em timestamptz not null default now()
);

create table servicos (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references clinicas on delete cascade,
  nome text not null,
  preco integer not null,
  ordem smallint not null
);
create index on servicos (clinica_id);

create table numeros (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references clinicas on delete cascade,
  telefone text not null,
  rotulo text not null default 'Anúncios',
  origem text not null check (origem in ('simulado', 'arquivo')),
  semente text not null,
  historico_dias integer not null default 30,
  conectado boolean not null default true,
  conectado_em timestamptz not null default now(),
  desconectado_em timestamptz,
  aberto_em timestamptz not null default now(),
  historico text not null default 'recebendo' check (historico in ('recebendo', 'parado', 'recusado', 'completo')),
  total integer not null default 0,
  recebidas integer not null default 0,
  sem_historico_em timestamptz,
  ate timestamptz
);
create index on numeros (clinica_id);

create table conversas (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references clinicas on delete cascade,
  numero_id uuid not null references numeros on delete cascade,
  chave text not null,
  nome text not null,
  telefone text,
  roteiro jsonb,
  unique (numero_id, chave)
);
create index on conversas (clinica_id);

create table mensagens (
  conversa_id uuid not null references conversas on delete cascade,
  ordem integer not null,
  de text not null check (de in ('contato', 'clinica')),
  em timestamptz not null,
  texto text not null,
  automatica boolean not null default false,
  primary key (conversa_id, ordem)
);

-- Episódio: trecho da conversa aberto por mensagem do contato depois de 7 dias sem troca.
create table episodios (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references clinicas on delete cascade,
  conversa_id uuid not null references conversas on delete cascade,
  inicio timestamptz not null,
  primeira_resposta_em timestamptz,
  ultima_em timestamptz not null,
  ultima_de text not null check (ultima_de in ('contato', 'clinica')),
  mensagens integer not null,
  analise jsonb,
  analisadas integer not null default 0,
  servico_id uuid references servicos on delete set null,
  comercial boolean not null default false,
  agendou boolean not null default false,
  unique (conversa_id, inicio)
);
create index on episodios (clinica_id, inicio desc);

create table diagnosticos (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references clinicas on delete cascade,
  tipo text not null check (tipo in ('gratis', 'completo')),
  de timestamptz not null,
  ate timestamptz not null,
  episodios uuid[] not null default '{}',
  retrato jsonb,
  erro text,
  criado_em timestamptz not null default now(),
  pronto_em timestamptz
);
create index on diagnosticos (clinica_id);

-- Item da lista da recepção. Continua aberto até a recepção mandar a mensagem ou tirar da lista.
create table itens (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references clinicas on delete cascade,
  episodio_id uuid not null references episodios on delete cascade,
  aba text not null check (aba in ('novos', 'parados', 'errados')),
  mensagens integer not null,
  mensagem text not null,
  entrou_em timestamptz not null default now(),
  estado text not null default 'aberto' check (estado in ('aberto', 'mandado', 'fora')),
  feito_em timestamptz,
  feito_por uuid references usuarios on delete set null,
  desfecho text check (desfecho in ('agendou', 'nao', 'andamento')),
  razao text,
  desfecho_em timestamptz,
  unique (episodio_id, mensagens)
);
create index on itens (clinica_id, estado);

create table pagamentos (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references clinicas on delete cascade,
  produto text not null check (produto in ('gratis', 'diagnostico', 'acompanhamento')),
  valor integer not null,
  metodo text check (metodo in ('pix', 'cartao', 'boleto', 'credito')),
  estado text not null default 'pendente' check (estado in ('pendente', 'pago', 'recusado', 'vencido')),
  asaas_id text unique,
  pix jsonb,
  boleto jsonb,
  cartao jsonb,
  criado_em timestamptz not null default now(),
  vence_em timestamptz,
  pago_em timestamptz
);
create index on pagamentos (clinica_id, criado_em desc);

create table horas_especialista (
  inicio timestamptz primary key,
  clinica_id uuid unique references clinicas on delete set null,
  marcada_em timestamptz
);

create table interesses (
  id bigint generated always as identity primary key,
  clinica_id uuid not null references clinicas on delete cascade,
  usuario_id uuid references usuarios on delete set null,
  tipo text not null check (tipo in ('assistente', 'sob-medida', 'numero')),
  criado_em timestamptz not null default now()
);

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to relit_servidor', t);
    execute format('create policy servidor on public.%I to relit_servidor using (true) with check (true)', t);
  end loop;
end $$;
alter default privileges in schema public revoke all on tables from anon, authenticated;
