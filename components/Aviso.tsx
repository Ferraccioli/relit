"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { verAviso } from "@/acoes/lista";
import { Icone } from "./Icone";

export type AvisoNaTela = { id: string; texto: string; link: string };

/** Duas notas curtas. O navegador só deixa tocar depois do primeiro clique na página; antes disso o aviso sai mudo. */
function tocar() {
  const som = new AudioContext();
  for (const [quando, tom] of [[0, 660], [0.14, 880]]) {
    const nota = som.createOscillator();
    const volume = som.createGain();
    nota.frequency.value = tom;
    volume.gain.setValueAtTime(0.0001, som.currentTime + quando);
    volume.gain.exponentialRampToValueAtTime(0.16, som.currentTime + quando + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, som.currentTime + quando + 0.42);
    nota.connect(volume).connect(som.destination);
    nota.start(som.currentTime + quando);
    nota.stop(som.currentTime + quando + 0.45);
  }
  setTimeout(() => void som.close(), 1500);
}

/** Aviso no alto da tela, com som, quando algo pedido termina. */
export function Aviso({ novo }: { novo: AvisoNaTela | null }) {
  const aqui = usePathname();
  const [atual, setAtual] = useState<AvisoNaTela | null>(null);
  const [fechado, setFechado] = useState<string | null>(null);
  if (novo && novo.id !== atual?.id) setAtual(novo);
  const id = atual?.id;
  useEffect(() => {
    if (!id) return;
    tocar();
    void verAviso(id);
    const t = setTimeout(() => setFechado(id), 12_000);
    return () => clearTimeout(t);
  }, [id]);
  // O Início já mostra a faixa de WhatsApp desconectado, com o botão bem onde este aviso ficaria.
  if (!atual || fechado === id || (aqui === "/inicio" && atual.link === "/config/whatsapp")) return null;
  return (
    <div className="aviso" role="status">
      <Icone nome="sinoTraco" tam={16} />
      <Link href={atual.link} onClick={() => setFechado(atual.id)}>{atual.texto}</Link>
      <span style={{ color: "#B9BCC2" }}>agora</span>
      <button type="button" aria-label="Fechar aviso" onClick={() => setFechado(atual.id)}><Icone nome="fechar" tam={16} /></button>
    </div>
  );
}
