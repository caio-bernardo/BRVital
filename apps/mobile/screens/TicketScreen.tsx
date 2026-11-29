import { View } from "react-native";
import type { Facility, Recommendation, Ticket } from "@brvital/contracts";
import {
  Button,
  Copy,
  MapView,
  TicketStub,
  Title,
  distanceKm,
  styles,
  type MapPoint,
} from "../ui";
import {
  dateTime,
  isPending,
  kilometers,
  ticketLabels,
  type Origin,
} from "./shared";

export function TicketScreen({
  ticket,
  facility,
  recommendation,
  origin,
  busy,
  cancelConfirm,
  onRefresh,
  onRoute,
  onAttended,
  onToggleCancel,
  onCancel,
  onOtherFacility,
  onNewTriage,
}: {
  ticket: Ticket;
  /** Dados públicos do hospital da senha; ausentes se a rede não carregou. */
  facility: (Facility | Recommendation) | undefined;
  /** Recomendação escolhida nesta sessão: traz distância e tempo pelas ruas. */
  recommendation: Recommendation | null;
  origin: Origin | null;
  busy: boolean;
  cancelConfirm: boolean;
  onRefresh: () => void;
  onRoute: () => void;
  onAttended: () => void;
  onToggleCancel: () => void;
  onCancel: () => void;
  onOtherFacility: () => void;
  onNewTriage: () => void;
}) {
  const open = ticket.status === "active" && !ticket.cancellationPending;
  const distance = recommendation
    ? recommendation.distanceKm
    : origin && facility
      ? distanceKm(origin, facility)
      : null;
  const points: MapPoint[] = facility
    ? [
        {
          id: facility.facilityId,
          latitude: facility.latitude,
          longitude: facility.longitude,
          label: facility.name,
          kind: "hospital",
        },
        ...(origin
          ? [{ id: "user", ...origin, label: "Você", kind: "user" as const }]
          : []),
      ]
    : [];
  return (
    <>
      <TicketStub code={ticket.displayCode} position={ticket.queuePosition}>
        <Copy style={styles.strong}>{ticketLabels[ticket.status]}</Copy>
        {facility && <Copy>{facility.name}</Copy>}
        {ticket.validUntil && ticket.status === "active" && (
          <Copy muted>Apresente-se até {dateTime(ticket.validUntil)}</Copy>
        )}
      </TicketStub>
      {ticket.cancellationPending && (
        <View style={styles.warning}>
          <Copy style={styles.warningText}>
            Cancelamento solicitado, aguardando confirmação do hospital. Sua
            senha ainda não está cancelada.
          </Copy>
        </View>
      )}
      {isPending(ticket) && (
        <View accessibilityLiveRegion="polite" style={styles.warning}>
          <Copy style={styles.warningText}>
            O hospital ainda não confirmou a senha. Esta tela atualiza sozinha;
            o pedido ainda não garante vaga.
          </Copy>
        </View>
      )}
      {(ticket.status === "failed" || ticket.status === "rejected") && (
        <>
          <View accessibilityRole="alert" style={styles.error}>
            <Copy>
              {ticket.failureReason ?? "O hospital não confirmou sua senha."}
            </Copy>
          </View>
          <Button primary disabled={busy} onPress={onOtherFacility}>
            Buscar outro hospital
          </Button>
        </>
      )}
      {ticket.status === "expired" && (
        <Copy>
          O prazo terminou e a senha não vale mais. Procure a recepção do
          hospital ou faça uma nova triagem.
        </Copy>
      )}
      {ticket.status === "attended" && (
        <View accessibilityLiveRegion="polite" style={styles.stack}>
          <Copy>Atendimento concluído. Cuide-se.</Copy>
          <Button primary disabled={busy} onPress={onNewTriage}>
            Fazer nova triagem
          </Button>
        </View>
      )}
      {facility && ticket.status !== "attended" && (
        <>
          <View style={styles.section}>
            <Title question>Caminho até o hospital</Title>
          </View>
          <Copy muted>{facility.address}</Copy>
          <MapView
            label={`Mapa com ${facility.name}`}
            points={points}
            route
            height={240}
          />
          {distance !== null && (
            <Copy>
              {kilometers(distance)}
              {recommendation ? " de você" : " em linha reta"}
              {recommendation?.travelMinutes != null &&
                `, tempo estimado de ${recommendation.travelMinutes} min de carro`}
            </Copy>
          )}
          <Button primary={open} disabled={busy} onPress={onRoute}>
            Abrir rota no Google Maps
          </Button>
        </>
      )}
      {(isPending(ticket) || ticket.status === "active") && (
        <Button quiet disabled={busy} onPress={onRefresh}>
          Atualizar agora
        </Button>
      )}
      {open && (
        <>
          <Button disabled={busy} onPress={onAttended}>
            Marcar como atendido
          </Button>
          <Button danger disabled={busy} onPress={onToggleCancel}>
            {cancelConfirm ? "Manter minha senha" : "Cancelar senha"}
          </Button>
          {cancelConfirm && (
            <>
              <Copy>
                Confirma a desistência? O pedido de cancelamento será enviado ao
                hospital.
              </Copy>
              <Button danger disabled={busy} onPress={onCancel}>
                Confirmar cancelamento
              </Button>
            </>
          )}
        </>
      )}
    </>
  );
}
