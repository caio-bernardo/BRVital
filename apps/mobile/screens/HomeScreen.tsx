import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { Facility, Ticket } from "@brvital/contracts";
import { Button, Copy, MapView, SearchField, Title, styles } from "../ui";
import { canPoll, specialtyText } from "./shared";

const normalize = (value: string) =>
  value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function HomeScreen({
  network,
  networkFailed,
  ticket,
  hasResume,
  busy,
  onStart,
  onResume,
  onOpenTicket,
  onRoute,
}: {
  network: Facility[];
  networkFailed: boolean;
  ticket: Ticket | null;
  hasResume: boolean;
  busy: boolean;
  onStart: () => void;
  onResume: () => void;
  onOpenTicket: () => void;
  onRoute: (facility: Facility) => void;
}) {
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const term = normalize(query.trim());
  const visible = term
    ? network.filter((item) =>
        normalize(`${item.name} ${item.address}`).includes(term),
      )
    : network;
  const activeTicket = ticket && canPoll(ticket) ? ticket : null;
  return (
    <>
      <Title>Como você está se sentindo?</Title>
      <Copy>
        Responda algumas perguntas e saiba a qual hospital ir, já com senha na
        fila.
      </Copy>
      {activeTicket ? (
        <Button
          primary
          disabled={busy}
          onPress={onOpenTicket}
          hint={
            activeTicket.displayCode
              ? `Senha ${activeTicket.displayCode}`
              : "Aguardando o hospital confirmar"
          }
        >
          Ver minha senha
        </Button>
      ) : hasResume ? (
        <>
          <Button
            primary
            disabled={busy}
            onPress={onResume}
            hint="Você volta de onde parou"
          >
            Continuar triagem
          </Button>
          <Button quiet disabled={busy} onPress={onStart}>
            Começar uma nova triagem
          </Button>
        </>
      ) : (
        <Button
          primary
          disabled={busy}
          onPress={onStart}
          hint="Leva cerca de 2 minutos"
        >
          Triagem rápida
        </Button>
      )}
      <View style={styles.section}>
        <Title question>Hospitais da rede</Title>
      </View>
      <SearchField
        label="Buscar hospital por nome ou bairro"
        placeholder="Buscar hospital ou bairro"
        value={query}
        onChangeText={setQuery}
      />
      <MapView
        label="Mapa dos hospitais da rede em São Paulo"
        points={visible.map((item) => ({
          id: item.facilityId,
          latitude: item.latitude,
          longitude: item.longitude,
          label: item.name,
          kind: "hospital" as const,
        }))}
        selectedId={selectedId}
        onSelect={setSelectedId}
      />
      {networkFailed && (
        <Copy muted>
          Não foi possível carregar os hospitais. Confira sua conexão.
        </Copy>
      )}
      {!networkFailed && !!network.length && !visible.length && (
        <Copy muted>Nenhum hospital encontrado para “{query.trim()}”.</Copy>
      )}
      <View>
        {visible.map((item) => {
          const selected = item.facilityId === selectedId;
          return (
            <View key={item.facilityId} style={styles.row}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: selected }}
                onPress={() => setSelectedId(selected ? null : item.facilityId)}
              >
                <Text style={styles.rowTitle}>{item.name}</Text>
                <Copy muted>{item.address}</Copy>
              </Pressable>
              {selected && (
                <>
                  <Copy muted>{specialtyText(item.specialties)}</Copy>
                  <Button quiet onPress={() => onRoute(item)}>
                    Ver rota no Google Maps
                  </Button>
                </>
              )}
            </View>
          );
        })}
      </View>
    </>
  );
}
