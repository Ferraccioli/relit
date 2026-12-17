export const ESPECIALIDADES = ["Oftalmologia", "Cirurgia plástica", "Dermatologia", "Estética", "Ginecologia", "Odontologia", "Ortopedia", "Outra"];

/** Serviços com que a clínica começa. Só a oftalmologia tem preço levantado; nas outras a clínica coloca o dela. */
export const servicosIniciais = (especialidade: string) =>
  especialidade === "Oftalmologia"
    ? [{ nome: "Consulta completa", preco: 170 }, { nome: "Cirurgia de pterígio", preco: 2500 }, { nome: "Cirurgia de catarata", preco: 4000 }]
    : [{ nome: "Consulta", preco: 0 }];
