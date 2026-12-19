-- A mensagem pronta passa a ser escrita quando alguém da clínica pede. Os modelos que já estavam nas listas abertas saem.
update itens set mensagem = '' where estado = 'aberto';
