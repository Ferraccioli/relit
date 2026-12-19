"use client";
import Image from "next/image";
import { useState } from "react";
import { precoCheio } from "@/lib/dinheiro.ts";
import { PRECO } from "@/lib/tipos.ts";
import { Icone } from "./Icone";

const PASSOS = [
  { titulo: "Conecte o WhatsApp", texto: "Pelo caminho oficial da Meta, com o celular da clínica em mãos. Leva cerca de [30] minutos.", img: "conectar", alt: "Último passo do primeiro acesso: o código para conectar o WhatsApp aparece depois de criar a conta" },
  { titulo: "Veja o diagnóstico grátis", texto: "Lemos as 100 conversas mais recentes e mostramos quem parou perto de marcar e quanto isso vale.", img: "sincronizando", alt: "Relit recebendo o histórico, com a prévia do diagnóstico grátis" },
  { titulo: "Retome quem vale mais", texto: "Quando quiser, a recepção pede uma análise nova, gera a mensagem e envia pelo WhatsApp da clínica.", img: "recepcao-depois", alt: "A tela da recepção no Relit, com quem retomar e a mensagem pronta" },
];

export function ComoFunciona() {
  const [passo, setPasso] = useState(0);
  const p = PASSOS[passo];
  return (
    <div className="how2">
      <div className="steps">
        {PASSOS.map((x, i) => (
          <button key={x.img} type="button" className={i === passo ? "step on" : "step"} aria-pressed={i === passo} onClick={() => setPasso(i)}>
            <span className="n">{i + 1}</span>
            <span>
              <b>{x.titulo}</b>
              {i === passo && <span className="d">{x.texto}</span>}
            </span>
          </button>
        ))}
      </div>
      <div className="view" style={{ flexDirection: "column", gap: 16 }}>
        <Image key={p.img} className="shot" src={`/img/tela-${p.img}.webp`} alt={p.alt} width={1440} height={900} sizes="(max-width: 1280px) 65vw, 800px" />
        {passo === 2 && <span className="mut" style={{ fontSize: 14, alignSelf: "flex-start" }}>A tela da recepção. Dados fictícios. Quem envia a mensagem é sempre a clínica.</span>}
      </div>
    </div>
  );
}

const PERGUNTAS = [
  ["O que é o Relit?", "É uma plataforma de inteligência comercial para clínicas que atendem pelo WhatsApp. Ela lê as conversas, encontra os pacientes que quase marcaram e mostra à recepção quem retomar primeiro, com a mensagem a um clique."],
  ["Como saber quantos pacientes minha clínica deixa de agendar no WhatsApp?", "Contando as conversas em que o paciente pediu preço ou horário e não marcou. O diagnóstico grátis faz essa conta nas 100 conversas mais recentes e estima o potencial de retorno."],
  ["Por que o paciente pede o preço e some?", "Na maioria das vezes, a conversa parou numa pergunta da clínica ou ninguém voltou a falar com ele depois do preço. O diagnóstico mostra o motivo de cada conversa, com o trecho que comprova."],
  ["O Relit responde os pacientes?", "Não. Ele lê as conversas e, quando a recepção pede, sugere a mensagem. Quem envia é sempre a sua recepção, pelo WhatsApp da clínica."],
  ["Preciso trocar de número, de CRM ou de sistema de agenda?", "Não. Você continua com o mesmo número, o mesmo WhatsApp Business e os mesmos sistemas."],
  ["O Relit substitui a minha agência de marketing?", "Não. A agência segue cuidando dos anúncios e a recepção, do atendimento. O Relit mostra o que acontece entre os dois, para clínica e agência ajustarem juntas."],
  ["Muda alguma coisa no meu WhatsApp?", "Cinco pontos, e mostramos todos antes de você conectar: listas de transmissão viram só leitura, mensagens temporárias são desligadas, aparelhos conectados entram de novo, a recepção usa o WhatsApp Web em vez do programa para Windows e o celular precisa abrir o aplicativo a cada 13 dias."],
  ["Quem vê as conversas? É seguro?", "Só as pessoas da clínica que você convidar. Os dados ficam separados por clínica, com criptografia, e a conexão é a oficial da Meta. A agência, se você autorizar, vê apenas números."],
  ["O potencial de retorno é garantido?", "Não. É uma estimativa em faixa, feita com os seus preços e com quantos pacientes costumam marcar. A conta fica aberta no relatório."],
  ["Vocês leem áudio e imagem?", "Por enquanto, só texto. Áudio, imagem e grupos ficam de fora, e o relatório mostra quantas conversas tinham áudio."],
  ["Quanto custa?", `O diagnóstico grátis não tem custo. O diagnóstico completo custa ${precoCheio(PRECO.diagnostico)}, com o 1º mês de acompanhamento grátis. O acompanhamento custa ${precoCheio(PRECO.acompanhamento)} por mês.`],
  ["E se eu não contratar depois do grátis?", "Apagamos as conversas em [14] dias."],
];

export function Perguntas() {
  const [aberta, setAberta] = useState(0);
  return (
    <div>
      {PERGUNTAS.map(([q, a], i) => (
        <div key={q} className={i === aberta ? "qa on" : "qa"}>
          <button type="button" aria-expanded={i === aberta} onClick={() => setAberta(i === aberta ? -1 : i)}>
            <span>{q}</span>
            <span className="plus"><Icone nome="mais" tam={18} /></span>
          </button>
          {i === aberta && <p>{a}</p>}
        </div>
      ))}
    </div>
  );
}
