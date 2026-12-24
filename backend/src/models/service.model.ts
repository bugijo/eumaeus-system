export interface ServiceType {
  id: number;
  name: string;
  description?: string;
  duration: number; // duração em minutos
  price: number;
  category: string; // ex: "Consulta", "Vacina", "Cirurgia", "Exame"
  active: boolean;
  /** Preço "a partir de": price é o mínimo e o valor final vai em cada agendamento. */
  priceVariable: boolean;
}

export interface ServiceCategory {
  name: string;
  services: ServiceType[];
}