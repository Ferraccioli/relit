-- Um CNPJ, uma conta. Clínica de antes desta regra pode seguir sem CNPJ.
create unique index clinicas_cnpj on clinicas (cnpj) where cnpj <> '';
