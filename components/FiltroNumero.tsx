"use client";

/** Escolhe de qual WhatsApp da clínica vêm os números da tela. Só aparece com mais de um. */
export function FiltroNumero({ numeros, valor, mudar, altura = 44 }: { numeros: { id: string; nome: string }[]; valor: string; mudar: (id: string) => void; altura?: number }) {
  if (numeros.length < 2) return null;
  return (
    <label className="filtro" style={{ height: altura }}>
      Número
      <select value={valor} onChange={(e) => mudar(e.target.value)}>
        <option value="">Todos</option>
        {numeros.map((n) => <option key={n.id} value={n.id}>{n.nome}</option>)}
      </select>
    </label>
  );
}
