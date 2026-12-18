-- Preço com centavos (R$ 799,90 e R$ 499,90), em 18/12/2026. Só alarga o tipo; os valores antigos ficam iguais.
alter table pagamentos alter column valor type numeric(10,2);
