import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Linking, Pressable, ScrollView, Switch, Text, View } from "react-native";
import * as Crypto from "expo-crypto";
import logo from "../../logo-brvital.png";
import {
  createApi,
  policyVersion,
  profileSchema,
  urgencyLabels,
  type Answer,
  type Consent,
  type Facility,
  type Profile,
  type Question,
  type Recommendation,
  type Session,
  type Ticket,
  type TriageReport,
} from "@brvital/contracts";
import { createPatient, createTokenSession, sessionScreen } from "./patient";
import { privateStorage } from "./storage";
import { HomeScreen } from "./screens/HomeScreen";
import { ResultScreen } from "./screens/ResultScreen";
import { TicketScreen } from "./screens/TicketScreen";
import { TriageScreen } from "./screens/TriageScreen";
import {
  canPoll,
  dateTime,
  isPending,
  mapsUrl,
  type Origin,
} from "./screens/shared";
import { Button, Copy, Field, Header, Title, colors, styles } from "./ui";

type Screen =
  | "home"
  | "onboarding"
  | "questionnaire"
  | "report"
  | "confirmation"
  | "ticket"
  | "privacy";
const titles: Record<Screen, string | undefined> = {
  home: undefined,
  onboarding: "Antes de começar",
  questionnaire: "Triagem rápida",
  report: "Resultado",
  confirmation: "Confirmar hospital",
  ticket: "Sua senha",
  privacy: "Dados e privacidade",
};
const baseUrl = process.env.EXPO_PUBLIC_API_URL || "http://localhost:3000";
const blankProfile: Profile = { fullName: "" };
// No react-native-web o polegar ligado tem cor própria; mantemos branco.
const switchThumb = { thumbColor: "#FFFFFF", activeThumbColor: "#FFFFFF" };
const has = (consents: Consent[], purpose: Consent["purpose"]) =>
  consents.some(
    (consent) =>
      consent.purpose === purpose &&
      consent.granted &&
      consent.policyVersion === policyVersion,
  );

export function PatientApp() {
  const auth = useMemo(() => createTokenSession(privateStorage), []);
  const api = useMemo(() => createApi(baseUrl, auth.token), [auth]);
  const patient = useMemo(() => createPatient(api, privateStorage), [api]);
  const [screen, setScreen] = useState<Screen>("home");
  const [ready, setReady] = useState(false);
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [profile, setProfile] = useState<Profile>(blankProfile);
  const [registered, setRegistered] = useState(false);
  const [consents, setConsents] = useState<Consent[]>([]);
  const [triageConsent, setTriageConsent] = useState(false);
  const [shareConsent, setShareConsent] = useState(false);
  const [network, setNetwork] = useState<Facility[]>([]);
  const [networkFailed, setNetworkFailed] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [hasResume, setHasResume] = useState(false);
  const [history, setHistory] = useState<Question[]>([]);
  const [editing, setEditing] = useState<Question | null>(null);
  const [report, setReport] = useState<TriageReport | null>(null);
  const [area, setArea] = useState("");
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [facilities, setFacilities] = useState<Recommendation[]>([]);
  const [searched, setSearched] = useState(false);
  const [facility, setFacility] = useState<Recommendation | null>(null);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [eraseConfirm, setEraseConfirm] = useState(false);
  const [cancelConfirm, setCancelConfirm] = useState(false);

  const run = useCallback(async (action: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (err) {
      setError(
        `${err instanceof Error ? err.message : "Não foi possível concluir."} Confira sua conexão e tente novamente.`,
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, []);
  const go = (next: Screen) => {
    setScreen(next);
    setMenu(false);
    setError("");
    setNotice("");
  };
  async function loadAccount() {
    const [savedProfile, savedConsents, savedTicket, savedSessionId] =
      await Promise.all([
        api.profile(),
        api.consents(),
        api.activeTicket(),
        privateStorage.get("sessionId"),
      ]);
    setProfile(savedProfile ?? blankProfile);
    setRegistered(!!savedProfile);
    setConsents(savedConsents);
    setTriageConsent(has(savedConsents, "triage"));
    setShareConsent(has(savedConsents, "share_with_facility"));
    setTicket(savedTicket);
    setHasResume(!!savedSessionId);
    setScreen("home");
  }
  /** Sem login por celular (ADR 0003): cada aparelho recebe uma conta anônima. */
  async function boot() {
    try {
      const restored = await auth.restore();
      if (restored) {
        try {
          await loadAccount();
          return;
        } catch {
          // Credencial expirada ou apagada no servidor: recomeça como novo aparelho.
          await auth.signOut();
        }
      }
      await auth.signIn((await api.guest()).accessToken);
      await loadAccount();
    } finally {
      setReady(true);
    }
  }
  useEffect(() => {
    void run(boot);
    // A rede de hospitais é pública e não depende da conta.
    api.facilities().then(setNetwork, () => setNetworkFailed(true));
    // Executa uma vez por montagem.
  }, []);

  function resetVisit() {
    setHistory([]);
    setReport(null);
    setFacilities([]);
    setSearched(false);
    setFacility(null);
    setIdempotencyKey("");
  }
  async function showSession(value: Session) {
    setSession(value);
    setEditing(null);
    const destination = sessionScreen(value);
    setScreen(destination);
    if (destination === "report") setReport(await api.report(value.sessionId));
  }
  async function startFresh() {
    if (ticket && canPoll(ticket)) {
      go("ticket");
      return;
    }
    if (!registered || !has(consents, "triage")) {
      go("onboarding");
      return;
    }
    const started = await patient.start();
    setHasResume(true);
    resetVisit();
    setTicket(null);
    await showSession(started.session);
  }
  async function resumeTriage() {
    const restored = await patient.resume();
    if (!restored) return startFresh();
    setHistory([]);
    await showSession(restored.session);
  }
  async function finishOnboarding() {
    const result = profileSchema.safeParse(profile);
    if (!result.success) throw new Error("Informe seu nome.");
    if (!triageConsent)
      throw new Error("Autorize o uso das respostas para fazer a triagem.");
    const saved = await api.saveProfile(result.data);
    setProfile(saved);
    setRegistered(true);
    setConsents(await api.setConsent("triage", true));
    const started = await patient.start();
    setHasResume(true);
    resetVisit();
    await showSession(started.session);
  }
  async function saveProfile() {
    const result = profileSchema.safeParse(profile);
    if (!result.success) throw new Error("Informe seu nome.");
    setProfile(await api.saveProfile(result.data));
    setRegistered(true);
    setNotice("Dados atualizados.");
  }
  async function answer(question: Question, value: Answer) {
    if (!session) return;
    const updated = await api.answer(session.sessionId, question.id, value);
    setHistory((previous) => {
      const index = previous.findIndex((item) => item.id === question.id);
      return [...(index < 0 ? previous : previous.slice(0, index)), question];
    });
    await showSession(updated);
  }
  async function findFacilities(location: { lat?: number; lng?: number; area?: string }) {
    if (!session || !report)
      throw new Error("Conclua a triagem antes de buscar hospitais.");
    setFacilities(await api.recommendations(session.sessionId, location));
    setSearched(true);
  }
  async function locate() {
    let position: Origin;
    try {
      const Location = await import("expo-location");
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) throw new Error();
      const result = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      position = {
        latitude: result.coords.latitude,
        longitude: result.coords.longitude,
      };
    } catch {
      throw new Error(
        "Não foi possível obter sua localização. Informe seu bairro ou CEP.",
      );
    }
    setOrigin(position);
    await findFacilities({ lat: position.latitude, lng: position.longitude });
  }
  async function searchArea() {
    if (!area.trim()) throw new Error("Informe um bairro ou CEP de São Paulo.");
    setOrigin(null);
    await findFacilities({ area: area.trim() });
  }
  async function issue() {
    if (!report || !facility) return;
    if (!shareConsent)
      throw new Error("Autorize o compartilhamento antes de pedir a senha.");
    setConsents(await api.setConsent("share_with_facility", true));
    setTicket(await api.issueTicket(report.id, facility.facilityId, idempotencyKey));
    setCancelConfirm(false);
    setScreen("ticket");
  }
  async function otherFacility() {
    const restored = await patient.resume();
    if (!restored || sessionScreen(restored.session) !== "report")
      throw new Error("Faça uma nova triagem para buscar outro hospital.");
    const failed = ticket?.facilityId;
    await showSession(restored.session);
    setFacilities((previous) =>
      previous.filter((item) => item.facilityId !== failed),
    );
  }
  async function reset() {
    await auth.signOut();
    setProfile(blankProfile);
    setRegistered(false);
    setConsents([]);
    setTriageConsent(false);
    setShareConsent(false);
    setSession(null);
    setTicket(null);
    setHasResume(false);
    setEditing(null);
    setArea("");
    setOrigin(null);
    resetVisit();
    await boot();
  }
  useEffect(() => {
    if (screen !== "ticket" || !ticket || !canPoll(ticket)) return;
    let disposed = false;
    let inFlight = false;
    const refresh = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const updated = await api.ticket(ticket.id);
        if (!disposed) {
          setTicket(updated);
          setError("");
        }
      } catch (err) {
        if (!disposed)
          setError(
            `${err instanceof Error ? err.message : "Falha ao atualizar a senha."} Use Atualizar agora ou volte mais tarde.`,
          );
      } finally {
        inFlight = false;
      }
    };
    const interval = setInterval(
      () => void refresh(),
      isPending(ticket) ? 1000 : 5000,
    );
    return () => {
      disposed = true;
      clearInterval(interval);
    };
  }, [screen, ticket?.id, ticket?.status, ticket?.cancellationPending, api]);

  const openUrl = (url: string, failure: string) =>
    void Linking.openURL(url).catch(() => setError(failure));
  const route = (destination: Origin) =>
    openUrl(mapsUrl(destination), "Não foi possível abrir o Google Maps.");
  const question = editing ?? session?.nextQuestion;
  const editingIndex = editing
    ? history.findIndex((item) => item.id === editing.id)
    : history.length;
  const chosen = facility?.facilityId === ticket?.facilityId ? facility : null;
  const ticketFacility =
    network.find((item) => item.facilityId === ticket?.facilityId) ??
    chosen ??
    undefined;
  const profileFields = (
    <>
      <Field
        label="Nome"
        autoCapitalize="words"
        value={profile.fullName}
        onChangeText={(fullName) => setProfile({ ...profile, fullName })}
        textContentType="name"
      />
    </>
  );
  const footer =
    screen === "onboarding" ? (
      <Button primary disabled={busy} onPress={() => void run(finishOnboarding)}>
        Começar triagem
      </Button>
    ) : screen === "confirmation" && facility && report ? (
      <>
        <Button
          primary
          disabled={busy || !shareConsent}
          onPress={() => void run(issue)}
        >
          Pedir senha
        </Button>
        <Button quiet disabled={busy} onPress={() => go("report")}>
          Escolher outro hospital
        </Button>
      </>
    ) : null;

  return (
    <View style={styles.column}>
      <Header
        logo={logo}
        title={titles[screen]}
        busy={busy}
        onBack={
          screen === "home"
            ? undefined
            : () => go(screen === "confirmation" ? "report" : "home")
        }
        onMenu={screen === "home" ? () => setMenu(true) : undefined}
      />
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        {!!error && (
          <View accessibilityRole="alert" style={styles.error}>
            <Copy>{error}</Copy>
            {!ready || screen === "home" ? (
              <Button disabled={busy} onPress={() => void run(boot)}>
                Tentar novamente
              </Button>
            ) : null}
          </View>
        )}
        {!!notice && (
          <View accessibilityLiveRegion="polite" style={styles.notice}>
            <Copy>{notice}</Copy>
          </View>
        )}
        {screen === "home" && (
          <HomeScreen
            network={network}
            networkFailed={networkFailed}
            ticket={ticket}
            hasResume={hasResume}
            busy={busy || !ready}
            onStart={() => void run(startFresh)}
            onResume={() => void run(resumeTriage)}
            onOpenTicket={() => {
              setCancelConfirm(false);
              go("ticket");
            }}
            onRoute={route}
          />
        )}
        {screen === "onboarding" && (
          <>
            <Title>Qual é o seu nome?</Title>
            <Copy>
              O hospital chama você por ele. A triagem atende adultos em São
              Paulo.
            </Copy>
            {profileFields}
            <View style={styles.switchRow}>
              <Copy style={{ flex: 1 }}>
                Tenho 18 anos ou mais e autorizo o uso das minhas respostas
                para fazer a pré-triagem.
              </Copy>
              <Switch
                accessibilityLabel="Autorizar uso das respostas na pré-triagem"
                value={triageConsent}
                onValueChange={setTriageConsent}
                disabled={busy}
                trackColor={{ true: colors.green, false: colors.line }}
                {...switchThumb}
              />
            </View>
            <Copy muted>
              Nada é enviado a um hospital agora. Você escolhe o hospital e
              autoriza o envio depois do resultado.
            </Copy>
          </>
        )}
        {screen === "questionnaire" && session && (
          <TriageScreen
            session={session}
            question={question}
            editing={!!editing}
            canGoBack={editingIndex > 0}
            busy={busy}
            onAnswer={(value) =>
              void run(async () => {
                if (question) await answer(question, value);
              })
            }
            onBack={() => {
              const previous = history[editingIndex - 1];
              if (previous) setEditing(previous);
            }}
            onKeep={() => setEditing(null)}
            onRetry={() =>
              void run(async () => {
                await showSession(await api.session(session.sessionId));
              })
            }
          />
        )}
        {screen === "report" && (
          <ResultScreen
            report={report}
            area={area}
            onAreaChange={setArea}
            facilities={facilities}
            searched={searched}
            origin={origin}
            busy={busy}
            onLoadReport={() =>
              void run(async () => {
                if (session) setReport(await api.report(session.sessionId));
              })
            }
            onLocate={() => void run(locate)}
            onSearchArea={() => void run(searchArea)}
            onChoose={(item) => {
              setFacility(item);
              setIdempotencyKey(Crypto.randomUUID());
              go("confirmation");
            }}
            onCall={() =>
              openUrl("tel:192", "Não foi possível abrir o telefone. Ligue 192.")
            }
          />
        )}
        {screen === "confirmation" && facility && report && (
          <>
            <Title>{facility.name}</Title>
            <Copy>{facility.address}</Copy>
            <Copy>
              Sua senha entra na fila como{" "}
              <Text style={styles.strong}>
                {urgencyLabels[report.urgencyLevel].toLowerCase()}
              </Text>
              . O hospital reavalia você na chegada.
            </Copy>
            <View style={styles.switchRow}>
              <Copy style={{ flex: 1 }}>
                Autorizo enviar a este hospital meu nome e o resultado da
                pré-triagem.
              </Copy>
              <Switch
                accessibilityLabel="Autorizar envio dos dados ao hospital escolhido"
                value={shareConsent}
                onValueChange={setShareConsent}
                disabled={busy}
                trackColor={{ true: colors.green, false: colors.line }}
                {...switchThumb}
              />
            </View>
            <Copy muted>
              Nenhum dado sai do BR Vital antes desta autorização. A senha só
              vale depois que o hospital confirmar.
            </Copy>
          </>
        )}
        {screen === "ticket" &&
          (ticket ? (
            <TicketScreen
              ticket={ticket}
              facility={ticketFacility}
              recommendation={chosen}
              origin={origin}
              busy={busy}
              cancelConfirm={cancelConfirm}
              onRefresh={() =>
                void run(async () => {
                  setTicket(await api.ticket(ticket.id));
                })
              }
              onRoute={() => {
                if (ticketFacility) route(ticketFacility);
              }}
              onAttended={() =>
                void run(async () => {
                  setTicket(await api.simulateAttendance(ticket.id));
                  setCancelConfirm(false);
                })
              }
              onToggleCancel={() => setCancelConfirm((value) => !value)}
              onCancel={() =>
                void run(async () => {
                  setTicket(await api.cancelTicket(ticket.id));
                  setCancelConfirm(false);
                })
              }
              onOtherFacility={() => void run(otherFacility)}
              onNewTriage={() => void run(startFresh)}
            />
          ) : (
            <Copy>Você não tem senha em andamento.</Copy>
          ))}
        {screen === "privacy" && (
          <>
            <Title>Seus dados</Title>
            <Copy>
              Guardamos só sua identificação. Não há perfil de saúde salvo neste
              aparelho.
            </Copy>
            {profileFields}
            <Button disabled={busy} onPress={() => void run(saveProfile)}>
              Salvar dados
            </Button>
            <View style={styles.section}>
              <Title question>Autorizações</Title>
            </View>
            {(["triage", "share_with_facility"] as const).map((purpose) => (
              <View key={purpose} style={styles.row}>
                <Text style={styles.rowTitle}>
                  {purpose === "triage"
                    ? "Respostas na pré-triagem"
                    : "Envio de dados ao hospital"}
                </Text>
                <Copy muted>
                  {has(consents, purpose) ? "Autorizado" : "Não autorizado"}
                </Copy>
                {has(consents, purpose) && (
                  <Button
                    quiet
                    disabled={busy}
                    onPress={() =>
                      void run(async () => {
                        setConsents(await api.setConsent(purpose, false));
                        if (purpose === "triage") setTriageConsent(false);
                        else setShareConsent(false);
                        setNotice(
                          "Autorização revogada. Dados já enviados seguem as obrigações legais do hospital.",
                        );
                      })
                    }
                  >
                    Revogar {purpose === "triage" ? "pré-triagem" : "envio"}
                  </Button>
                )}
              </View>
            ))}
            <View style={styles.section}>
              <Title question>Seus direitos</Title>
            </View>
            <Copy>
              Você pode pedir uma cópia ou a exclusão dos seus dados. A equipe
              responde no prazo informado; a exclusão não é imediata.
            </Copy>
            <Button
              disabled={busy}
              onPress={() =>
                void run(async () => {
                  const receipt = await api.privacyRequest("export");
                  setNotice(
                    `Pedido de cópia recebido. Resposta até ${dateTime(receipt.dueAt)}.`,
                  );
                })
              }
            >
              Pedir cópia dos meus dados
            </Button>
            <Button
              danger
              disabled={busy}
              onPress={() => setEraseConfirm((value) => !value)}
            >
              {eraseConfirm ? "Não pedir exclusão" : "Pedir exclusão dos dados"}
            </Button>
            {eraseConfirm && (
              <>
                <Copy>
                  Confirma o pedido? A equipe analisa a anonimização e o que a
                  lei obriga a guardar.
                </Copy>
                <Button
                  danger
                  disabled={busy}
                  onPress={() =>
                    void run(async () => {
                      const receipt = await api.privacyRequest("erase");
                      setEraseConfirm(false);
                      setNotice(
                        `Pedido de exclusão recebido. Resposta até ${dateTime(receipt.dueAt)}. Os dados ainda não foram excluídos.`,
                      );
                    })
                  }
                >
                  Confirmar pedido de exclusão
                </Button>
              </>
            )}
            <Button quiet disabled={busy} onPress={() => void run(reset)}>
              Sair e limpar este aparelho
            </Button>
            <Copy muted>
              BR Vital é um protótipo: as senhas ainda não estão integradas à
              fila dos hospitais. Política de privacidade {policyVersion}.
            </Copy>
          </>
        )}
      </ScrollView>
      {footer && <View style={styles.footer}>{footer}</View>}
      {menu && (
        <View style={styles.sheetScrim}>
          <Pressable
            accessibilityLabel="Fechar menu"
            accessibilityRole="button"
            onPress={() => setMenu(false)}
            style={{ flex: 1 }}
          />
          <View accessibilityViewIsModal style={styles.sheet}>
            <Button
              onPress={() => {
                setEraseConfirm(false);
                go("privacy");
              }}
            >
              Dados e privacidade
            </Button>
            {ticket && (
              <Button
                onPress={() => {
                  setCancelConfirm(false);
                  go("ticket");
                }}
              >
                Minha senha
              </Button>
            )}
            <Button quiet onPress={() => setMenu(false)}>
              Fechar
            </Button>
          </View>
        </View>
      )}
    </View>
  );
}
