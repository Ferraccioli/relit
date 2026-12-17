"use client";
import Image from "next/image";
import { useState } from "react";
import { Icone } from "./Icone";

const PASSOS = [
  { titulo: "Conecte o WhatsApp", texto: "Crie a conta e leia o código do painel com o WhatsApp Business da recepção.", img: "conectar", alt: "Último passo do primeiro acesso: conectar o WhatsApp da clínica pelo código" },
  { titulo: "O Relit lê o histórico", texto: "A prévia aparece enquanto ele lê. Avisamos na tela, com som, quando fica pronto.", img: "sincronizando", alt: "Relit recebendo o histórico, com a prévia da receita a recuperar" },
  { titulo: "A recepção pede a análise", texto: "Quando quiser: a lista em ordem de potencial e a mensagem pronta.", img: "recepcao-depois", alt: "Recepção no Relit depois de retomar a primeira paciente: faltam 7" },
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
      <div className="view">
        <Image key={p.img} className="shot" src={`/img/tela-${p.img}.webp`} alt={p.alt} width={1440} height={900} sizes="(max-width: 1280px) 65vw, 800px" />
      </div>
    </div>
  );
}

const PERGUNTAS = [
  ["Preciso trocar de número?", "Não. Você conecta o WhatsApp Business que a clínica já usa, pelo código em Aparelhos conectados. O número continua no mesmo celular."],
  ["O Relit responde os pacientes?", "Quem responde é a recepção, do mesmo número de sempre. O Relit lê as conversas e diz quem retomar e o que escrever."],
  ["Muda alguma coisa no meu WhatsApp?", "Listas de transmissão ficam só para leitura, mensagens temporárias desligam e o WhatsApp para Windows para de funcionar (o WhatsApp Web segue). O celular precisa abrir o WhatsApp pelo menos a cada 13 dias."],
  ["Quem vê as conversas?", "A gestão vê tudo. A recepção vê a lista do dia. A agência vê só números, sem conversas, nomes ou telefones."],
  ["Quanto tempo leva o diagnóstico?", "Depende de quantas conversas o número tem. O Relit recebe o histórico dos últimos 30 dias, analisa e avisa na tela quando o relatório fica pronto."],
  ["Posso cancelar quando quiser?", "Pode, em Plano e cobrança, dentro de Mudar plano. O acompanhamento segue até o fim do mês pago."],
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
