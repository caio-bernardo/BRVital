import { Text, View } from "react-native";
import {
  urgencyLabels,
  type Recommendation,
  type TriageReport,
} from "@brvital/contracts";
import {
  Button,
  Copy,
  Field,
  MapView,
  Title,
  Urgency,
  styles,
  type MapPoint,
} from "../ui";
import {
  kilometers,
  specialtyText,
  urgencyAdvice,
  type Origin,
} from "./shared";

export function ResultScreen({
  report,
  area,
  onAreaChange,
  facilities,
  searched,
  origin,
  busy,
  onLoadReport,
  onLocate,
  onSearchArea,
  onChoose,
  onCall,
}: {
  report: TriageReport | null;
  area: string;
  onAreaChange: (value: string) => void;
  facilities: Recommendation[];
  searched: boolean;
  origin: Origin | null;
  busy: boolean;
  onLoadReport: () => void;
  onLocate: () => void;
  onSearchArea: () => void;
  onChoose: (item: Recommendation) => void;
  onCall: () => void;
}) {
  if (!report)
    return (
      <>
        <Copy>Não foi possível carregar o resultado.</Copy>
        <Button disabled={busy} onPress={onLoadReport}>
          Carregar resultado
        </Button>
      </>
    );
  const points: MapPoint[] = [
    ...facilities.map((item) => ({
      id: item.facilityId,
      latitude: item.latitude,
      longitude: item.longitude,
      label: item.name,
      kind: "hospital" as const,
    })),
    ...(origin ? [{ id: "user", ...origin, label: "Você", kind: "user" as const }] : []),
  ];
  return (
    <>
      <Urgency level={report.urgencyLevel}>
        <Title question>{urgencyLabels[report.urgencyLevel]}</Title>
        <Copy>
          {urgencyAdvice[report.urgencyLevel]}
        </Copy>
        {report.urgencyLevel === 1 && (
          <Copy>
            Se piorar no caminho,{" "}
            <Text accessibilityRole="link" onPress={onCall} style={styles.link}>
              ligue 192
            </Text>
            .
          </Copy>
        )}
      </Urgency>
      {report.explanation.map((reason, index) => (
        <Copy key={index}>{reason}</Copy>
      ))}
      <Copy muted>
        Atendimento indicado: {specialtyText(report.specialties)}. Isto não é
        diagnóstico; o hospital reavalia na chegada e a classificação dele
        prevalece.
      </Copy>
      <View style={styles.section}>
        <Title question>Onde você está?</Title>
      </View>
      <Button primary={!searched} disabled={busy} onPress={onLocate}>
        Usar minha localização
      </Button>
      <Field
        label="Ou informe bairro ou CEP de São Paulo"
        value={area}
        onChangeText={onAreaChange}
        placeholder="Bela Vista ou 01310-100"
        returnKeyType="search"
        onSubmitEditing={onSearchArea}
      />
      <Button disabled={busy} onPress={onSearchArea}>
        Buscar hospitais
      </Button>
      <Copy muted>
        Só a localização aproximada é usada para calcular a distância. Nenhuma
        resposta de saúde sai do BR Vital nessa busca.
      </Copy>
      {searched && !facilities.length && (
        <Copy>
          Nenhum hospital disponível para o seu caso agora. Tente outro bairro
          ou procure o pronto-socorro mais próximo.
        </Copy>
      )}
      {!!facilities.length && (
        <>
          <View style={styles.section}>
            <Title question>Hospitais para o seu caso</Title>
          </View>
          <MapView label="Mapa dos hospitais recomendados" points={points} />
          {facilities.map((item) => (
            <View key={item.facilityId} style={styles.card}>
              <Text style={styles.rowTitle}>{item.name}</Text>
              <Copy muted>{item.address}</Copy>
              <Copy>
                {kilometers(item.distanceKm)}
                {item.travelMinutes !== null &&
                  `, ${item.travelMinutes} min de carro`}
                {item.waitMinutes !== null &&
                  `, espera de cerca de ${item.waitMinutes} min`}
              </Copy>
              <Button disabled={busy} onPress={() => onChoose(item)}>
                Escolher {item.name}
              </Button>
            </View>
          ))}
        </>
      )}
    </>
  );
}
