import "server-only";
import { PDFDocument, type PDFFont, StandardFonts, rgb } from "pdf-lib";
import { contaDaLinha } from "./dinheiro.ts";
import type { LinhaDeValor } from "./motor.ts";

const [LARGURA, ALTURA, MARGEM] = [595, 842, 48];
const UTIL = LARGURA - 2 * MARGEM;
const PRETO = rgb(0.082, 0.09, 0.106);
const CINZA = rgb(0.42, 0.435, 0.467);
const LINHA = rgb(0.925, 0.925, 0.91);

/** A fonte do PDF só conhece o alfabeto latino: emoji e outros sinais saem do texto. */
const limpar = (s: string) => s.replace(/[^\x20-\x7E -ÿ–—‘’“”•…€]/g, "").trim();

/** Folha A4 que desce sozinha e abre página nova quando o conteúdo não cabe. */
export async function novoPdf(titulo: string, clinica: string) {
  const doc = await PDFDocument.create();
  doc.setTitle(titulo);
  const [fonte, forte] = [await doc.embedFont(StandardFonts.Helvetica), await doc.embedFont(StandardFonts.HelveticaBold)];
  let pagina = doc.addPage([LARGURA, ALTURA]);
  let y = ALTURA - MARGEM;
  const caber = (altura: number) => {
    if (y - altura >= MARGEM) return false;
    pagina = doc.addPage([LARGURA, ALTURA]);
    y = ALTURA - MARGEM;
    return true;
  };
  const quebrar = (texto: string, f: PDFFont, tam: number, largura: number) => {
    const linhas: string[] = [];
    let atual = "";
    for (const palavra of limpar(texto).split(/\s+/)) {
      const junto = atual ? `${atual} ${palavra}` : palavra;
      if (f.widthOfTextAtSize(junto, tam) <= largura) atual = junto;
      else {
        if (atual) linhas.push(atual);
        atual = palavra;
        while (f.widthOfTextAtSize(atual, tam) > largura) {
          let n = atual.length - 1;
          while (f.widthOfTextAtSize(atual.slice(0, n), tam) > largura) n--;
          linhas.push(atual.slice(0, n));
          atual = atual.slice(n);
        }
      }
    }
    return [...linhas, atual];
  };

  const folha = {
    texto(t: string, { tam = 11, cor = PRETO, negrito = false, depois = 6 } = {}) {
      const f = negrito ? forte : fonte;
      for (const l of quebrar(t, f, tam, UTIL)) {
        caber(tam * 1.4);
        y -= tam * 1.4;
        pagina.drawText(l, { x: MARGEM, y, size: tam, font: f, color: cor });
      }
      y -= depois;
    },
    secao(t: string) {
      caber(70);
      y -= 20;
      folha.texto(t, { tam: 14, negrito: true, depois: 8 });
    },
    /** `pesos` divide a largura entre as colunas. O cabeçalho se repete em página nova. */
    tabela(cabecalho: string[], linhas: string[][], pesos: number[]) {
      const soma = pesos.reduce((a, b) => a + b, 0);
      const larguras = pesos.map((p) => (p / soma) * UTIL);
      const desenhar = (celulas: string[], f: PDFFont, cor = PRETO) => {
        const quebradas = celulas.map((c, i) => quebrar(c, f, 9.5, larguras[i] - 12));
        const altura = Math.max(...quebradas.map((q) => q.length)) * 13 + 11;
        if (caber(altura) && f === fonte) desenhar(cabecalho, forte, CINZA);
        let x = MARGEM;
        quebradas.forEach((q, i) => {
          q.forEach((l, j) => pagina.drawText(l, { x, y: y - 14 - j * 13, size: 9.5, font: f, color: cor }));
          x += larguras[i];
        });
        y -= altura;
        pagina.drawLine({ start: { x: MARGEM, y }, end: { x: LARGURA - MARGEM, y }, thickness: 0.7, color: LINHA });
      };
      desenhar(cabecalho, forte, CINZA);
      for (const l of linhas) desenhar(l, fonte);
      y -= 8;
    },
    apoio: (t: string) => folha.texto(t, { tam: 9.5, cor: CINZA }),
    async fechar() {
      const paginas = doc.getPages();
      paginas.forEach((p, i) => p.drawText(limpar(`relit · ${clinica} · ${i + 1} de ${paginas.length}`), { x: MARGEM, y: 24, size: 8.5, font: fonte, color: CINZA }));
      return doc.save();
    },
  };
  folha.texto("relit", { tam: 15, negrito: true, depois: 16 });
  folha.texto(titulo, { tam: 22, depois: 4 });
  return folha;
}

type Folha = Awaited<ReturnType<typeof novoPdf>>;

export function tabelaDeValor(f: Folha, linhas: LinhaDeValor[]) {
  if (!linhas.length) return;
  f.tabela(["Serviço", "Pararam", "Costumam marcar", "Pode entrar"], linhas.map(contaDaLinha), [3, 1.2, 2, 2.4]);
  if (linhas.some((l) => !l.taxa.medida)) f.apoio("* estimativa: ainda há poucas conversas para medir");
}
