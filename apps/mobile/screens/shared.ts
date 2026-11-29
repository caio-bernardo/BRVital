import {
  specialtyLabels,
  type Ticket,
  type TicketStatus,
  type Urgency,
} from "@brvital/contracts";

export interface Origin {
  latitude: number;
  longitude: number;
}
export const ticketLabels: Record<TicketStatus, string> = {
  requested: "Pedido recebido, enviando ao hospital",
  sent: "Enviado, aguardando o hospital confirmar",
  active: "Senha confirmada pelo hospital",
  rejected: "O hospital recusou o pedido",
  failed: "Não foi possível emitir a senha",
  cancelled: "Senha cancelada",
  expired: "Senha expirada",
  attended: "Atendimento concluído",
  no_show: "Comparecimento não registrado",
};
export const urgencyAdvice: Record<Urgency, string> = {
  1: "Vá agora ao hospital. Sua senha entra com prioridade máxima.",
  2: "Procure atendimento o quanto antes.",
  3: "Procure atendimento ainda hoje.",
  4: "Seu caso pode esperar um pouco, mas merece avaliação.",
  5: "Suas respostas não indicam urgência.",
};
export const isPending = (ticket: Ticket) =>
  ticket.status === "requested" || ticket.status === "sent";
export const canPoll = (ticket: Ticket) =>
  isPending(ticket) || ticket.status === "active" || ticket.cancellationPending;
export const dateTime = (value: string | null) =>
  value
    ? new Date(value).toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "não informado";
export const kilometers = (value: number) =>
  `${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} km`;
export const specialtyText = (codes: string[]) =>
  codes.map((code) => specialtyLabels[code] ?? code).join(", ");
export const mapsUrl = (destination: Origin) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${destination.latitude},${destination.longitude}`)}&travelmode=driving&dir_action=navigate`;
